import tempfile
import unittest
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import patch
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import nextest_census as c

START = datetime(2026, 11, 28, 12, tzinfo=c.UTC)


def event(n, status="completed"):
    return dict(
        id=n,
        run_attempt=1,
        event="push",
        created_at=c.iso(START),
        head_sha="a" * 40,
        status=status,
    )


def record(state):
    return dict(state=state, head_sha="a" * 40, created_at=c.iso(START), event="push")


def empty(*args):
    return [], []


class Census(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.root = Path(t.name)

    def test_failed_candidate_then_valid(self):
        rows, errors = c.scan(
            self.root,
            START,
            START + c.DAY,
            True,
            lambda *_: [event(1), event(2)],
            lambda _, n, a: record(
                "artifact_validation_failed" if n == 1 else "qualified"
            ),
        )
        self.assertEqual(
            [r["state"] for r in rows], ["artifact_validation_failed", "qualified"]
        )

    def test_inventory_disagreement_refuses_replayed_pass(self):
        for key, value in (
            ("head_sha", "b" * 40),
            ("event", "pull_request"),
            ("created_at", c.iso(START - c.DAY)),
        ):
            with self.subTest(field=key):
                saved = {**record("qualified"), key: value}
                rows, errors = c.scan(
                    self.root,
                    START,
                    START + c.DAY,
                    True,
                    lambda *_: [event(1)],
                    lambda *_: saved,
                )
                self.assertEqual(rows[0]["state"], "error")
                self.assertTrue(errors)

    def test_existing_record_requires_replay(self):
        folder = self.root / "42/1/capture-old/42/1"
        folder.mkdir(parents=True)
        (folder / "record.json").write_text(
            '{"state":"qualified","run_id":42,"attempt":1}'
        )
        with self.assertRaises(RuntimeError):
            c.observe(self.root, 42, 1)

    def test_read_amended_and_original_declarations(self):
        for days in (14, 30):
            declaration = dict(
                first_slot_utc=c.iso(START),
                last_slot_utc=c.iso(START + (days - 1) * c.DAY),
                end_exclusive=c.iso(START + days * c.DAY),
            )
            self.assertEqual(c.declared_window(declaration), (START, days))
            declaration["last_slot_utc"] = c.iso(START)
            with self.assertRaises(ValueError):
                c.declared_window(declaration)

    def test_pending_at_last_slot_then_settled_after_end(self):
        end = START + 14 * c.DAY
        for i in range(14):
            c.tick(self.root, START + i * c.DAY, START, empty)

        def run(status):
            return lambda base, a, b, p: c.scan(
                base,
                a,
                b,
                p,
                lambda *_: [event(1, status)],
                lambda *_: record("qualified"),
            )

        first = c.tick(self.root, end, START, run("in_progress"))
        self.assertEqual(first["disposition"], "retry")
        later = c.tick(self.root, end + timedelta(hours=1), START, run("completed"))
        self.assertEqual(later["disposition"], "observed")
        self.assertEqual(later["eligible_until_exclusive"], c.iso(end))

    def test_incomplete_download_retry_preserves_first_capture(self):
        calls = []

        def collect(cmd):
            folder = Path(cmd[-1])
            calls.append(folder)
            if len(calls) == 1:
                (folder / "failure").write_text("first failure")
                raise RuntimeError("download failed")
            return {}

        with (
            patch.object(c, "command", side_effect=collect),
            patch.object(c, "verified_record", return_value=record("qualified")),
        ):
            with self.assertRaises(RuntimeError):
                c.observe(self.root, 11, 1)
            self.assertEqual(c.observe(self.root, 11, 1)["state"], "qualified")
        self.assertNotEqual(*calls)
        self.assertTrue((calls[0] / "failure").exists())

    def test_duplicate_invocation_one_observation(self):
        c.tick(self.root, START, START, empty)
        self.assertIsNone(c.tick(self.root, START + timedelta(minutes=8), START, empty))
        self.assertEqual(len(list((self.root / "receipts").glob("*"))), 1)

    def test_wake_after_missed_noon(self):
        now = START + c.DAY + timedelta(hours=7)
        r = c.tick(self.root, now, START, empty)
        self.assertEqual(r["slot"], c.iso(START + c.DAY))
        self.assertEqual(r["observed_at"], c.iso(now))
        self.assertEqual(r["unobserved_prior_slots"], [c.iso(START)])

    def test_empty_day(self):
        r = c.tick(self.root, START + c.DAY, START, empty)
        self.assertEqual(r["rows"], [])
        self.assertEqual(r["errors"], [])
        self.assertEqual(r["eligible_from"], c.iso(START))

    def test_final_interval_and_no_15th_slot(self):
        end = START + 14 * c.DAY
        self.assertIsNone(c.tick(self.root, START - timedelta(seconds=1), START, empty))
        r = c.tick(self.root, end + timedelta(minutes=7), START, empty)
        self.assertEqual(r["disposition"], "unresolved")
        self.assertEqual(len(c.due(START, end)), 14)
        self.assertEqual(r["eligible_until_exclusive"], c.iso(end))
        self.assertIsNone(c.tick(self.root, end + c.DAY, START, empty))

    def test_unresolved_final_persists(self):
        def fail(*args):
            raise RuntimeError("transport")

        r = c.tick(self.root, START + 16 * c.DAY, START, fail)
        self.assertEqual(r["disposition"], "unresolved")


if __name__ == "__main__":
    unittest.main()
