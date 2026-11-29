"""Core-only operator. All timestamps are UTC; archive captures are immutable."""

import argparse
import fcntl
import json
import os
import subprocess
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import NamedTemporaryFile, mkdtemp

REPO = "OpenCoven/coven-threads"
DAY = timedelta(days=1)
UTC = timezone.utc
GH = "gh"
NODE = "node"
COLLECT = Path(__file__).with_name("retain-nextest-evidence.mjs")


def iso(t):
    return t.astimezone(UTC).isoformat()


def command(args):
    p = subprocess.run(args, capture_output=True, timeout=300)
    if p.returncode:
        raise RuntimeError(f"{Path(args[0]).name} exited {p.returncode}")
    return json.loads(p.stdout)


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as tmp:
        json.dump(data, tmp, indent=2)
        tmp.flush()
        os.fsync(tmp.fileno())
    try:
        os.link(tmp.name, path)
    finally:
        os.unlink(tmp.name)


def discover(first, end):
    if not command([GH, "api", "user"]).get("login"):
        raise RuntimeError("authenticated GitHub identity required")

    def part(a, b, event):
        # GitHub's created filter has second precision and inclusive boundaries.
        last = b - timedelta(seconds=1)
        if last < a:
            return []

        def stamp(t):
            return t.strftime("%Y-%m-%dT%H:%M:%SZ")

        args = [
            GH,
            "api",
            "--method",
            "GET",
            "--paginate",
            "--slurp",
            f"repos/{REPO}/actions/workflows/ci.yml/runs",
            "-f",
            f"created={stamp(a)}..{stamp(last)}",
            "-f",
            "event=" + event,
            "-F",
            "per_page=100",
        ]
        pages = command(args)
        total = pages[0]["total_count"]
        if total >= 1000 and b - a > timedelta(seconds=1):
            mid = a + timedelta(seconds=int((b - a).total_seconds()) // 2)
            return part(a, mid, event) + part(mid, b, event)
        rows = [r for page in pages for r in page["workflow_runs"]]
        if (
            len(rows) != total
            or len({r["id"] for r in rows}) != total
            or any(p["total_count"] != total for p in pages)
        ):
            raise RuntimeError("unstable or incomplete workflow inventory")
        for row in rows:
            if (
                type(row["id"]) is not int
                or row["id"] <= 0
                or type(row["run_attempt"]) is not int
                or row["run_attempt"] <= 0
            ):
                raise ValueError("invalid CI run or attempt identity")
            if (
                row["event"] != event
                or row["path"] != ".github/workflows/ci.yml"
                or not a <= datetime.fromisoformat(row["created_at"]) < b
            ):
                raise RuntimeError("workflow identity or interval differs")
        return rows

    return [r for event in ("push", "pull_request") for r in part(first, end, event)]


def verified_record(folder, run, attempt):
    # The reviewed summary verifies file indexes and reconstructs records from original bytes.
    command([NODE, str(COLLECT), "--summary", str(folder)])
    rec = json.loads((folder / str(run) / str(attempt) / "record.json").read_text())
    if (rec["run_id"], rec["attempt"]) != (run, attempt):
        raise ValueError("unexpected identity after replay")
    return rec


def observe(base, run, attempt):
    rounds = base / str(run) / str(attempt)
    rounds.mkdir(parents=True, exist_ok=True)
    for capture in sorted(rounds.glob("capture-*")):
        if not (capture / str(run) / str(attempt) / "record.json").exists():
            # Interrupted collections retain either indexed staging or an empty directory.
            if (capture / "profile.json").exists():
                summary = command([NODE, str(COLLECT), "--summary", str(capture)])
                if summary["observed_runs"]:
                    raise ValueError("expected attempt missing in nonempty archive")
            continue
        rec = verified_record(capture, run, attempt)
        if rec["state"] in ("qualified", "observed_nonpassing", "artifact_expired"):
            return rec
    capture = Path(mkdtemp(prefix="capture-", dir=rounds))
    command([NODE, str(COLLECT), str(run), str(attempt), str(capture)])
    return verified_record(capture, run, attempt)


def scan(base, first, end, preflight=False, inventory=discover, read=observe):
    rows, errors = [], []
    for run in inventory(first, end):
        for attempt in range(1, run["run_attempt"] + 1):
            row = {
                "run": run["id"],
                "attempt": attempt,
                "event": run["event"],
                "created_at": run["created_at"],
            }
            rows.append(row)
            if attempt == run["run_attempt"] and run["status"] != "completed":
                row["state"] = "pending"
                continue
            try:
                rec = read(base, run["id"], attempt)
                if any(
                    rec[key] != run[key] for key in ("head_sha", "event", "created_at")
                ):
                    raise ValueError("replayed attempt differs from live run inventory")
                row.update(
                    head_sha=rec["head_sha"],
                    state=rec["state"],
                    job=(rec.get("job") or {}).get("id"),
                    artifact=(rec.get("artifact") or {}).get("id"),
                    digest=(rec.get("artifact") or {}).get("digest"),
                    checkout=(rec.get("source") or {}).get("commit"),
                    junit=(rec.get("report") or {}).get("counts"),
                )
                if preflight and rec["state"] == "qualified":
                    return rows, errors
            except (
                OSError,
                ValueError,
                KeyError,
                RuntimeError,
                subprocess.TimeoutExpired,
            ) as exc:
                row["state"] = "error"
                errors.append(str(exc))
    return rows, errors


DEFAULT_DAYS = 14


def declared_window(record):
    first, last, end = (
        datetime.fromisoformat(record[key])
        for key in ("first_slot_utc", "last_slot_utc", "end_exclusive")
    )
    if (
        any(
            t.utcoffset() != timedelta(0)
            or (t.hour, t.minute, t.second, t.microsecond) != (12, 0, 0, 0)
            for t in (first, last, end)
        )
        or last + DAY != end
        or end <= first
    ):
        raise ValueError("invalid declared UTC window")
    return first, (end - first).days


def due(first, now, days=DEFAULT_DAYS):
    return [first + i * DAY for i in range(days) if first + i * DAY <= now]


def tick(root, now, first=None, runner=scan, days=DEFAULT_DAYS):
    preflight = first is None
    mode = "preflight" if preflight else "scheduled"
    past = [] if preflight else due(first, now, days)
    end = None if preflight else first + days * DAY
    final = bool(end and now >= end)
    if not preflight:
        if not past:
            return
        marker = root / "slots" / ("final" if final else past[-1].strftime("%Y%m%d"))
        if marker.exists():
            return
    floor = now.replace(microsecond=0)
    lower, upper = (floor - 7 * DAY, floor) if preflight else (first, min(floor, end))
    receipt = {
        "mode": mode,
        "observed_at": iso(now),
        "eligible_from": iso(lower),
        "eligible_until_exclusive": iso(upper),
        "slot": None if preflight else iso(end if final else past[-1]),
        "unobserved_prior_slots": []
        if preflight
        else [
            iso(t)
            for t in (past if final else past[:-1])
            if not (root / "slots" / t.strftime("%Y%m%d")).exists()
        ],
        "rows": [],
        "errors": [],
        "pid": os.getpid(),
    }
    try:
        capture_root = root / (mode + "-captures")
        if preflight:
            capture_root = capture_root / now.strftime("%Y%m%dT%H%M%S%fZ")
        receipt["rows"], receipt["errors"] = runner(
            capture_root, lower, upper, preflight
        )
    except (
        OSError,
        ValueError,
        IndexError,
        KeyError,
        RuntimeError,
        subprocess.TimeoutExpired,
    ) as exc:
        receipt["errors"].append(str(exc))
    rows = receipt["rows"]
    confirmed = any(r["state"] == "qualified" for r in rows)
    retryable = any(
        r["state"] not in ("qualified", "observed_nonpassing", "artifact_expired")
        for r in rows
    )
    # Record an unresolved final disposition after two days of late-arrival reconciliation.
    disposition = "observed"
    if preflight:
        disposition = "qualified" if confirmed else "unqualified"
    elif receipt["errors"] or (final and retryable):
        disposition = "unresolved" if final and now >= end + 2 * DAY else "retry"
    elif final and (
        receipt["unobserved_prior_slots"]
        or any(row["state"] == "artifact_expired" for row in rows)
    ):
        disposition = "unresolved"
    receipt["disposition"] = disposition
    path = root / "receipts" / (now.strftime("%Y%m%dT%H%M%S%fZ") + "-" + mode + ".json")
    save(path, receipt)
    if not preflight and disposition != "retry":
        save(
            marker,
            {"receipt": path.name, "observed_at": iso(now), "disposition": disposition},
        )
    return receipt


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("state", type=Path, help="operator-owned core census directory")
    parser.add_argument(
        "--preflight",
        action="store_true",
        help="qualify a fresh capture outside the window",
    )
    args = parser.parse_args()
    os.umask(0o077)
    root = args.state.resolve()
    root.mkdir(parents=True, exist_ok=True)
    with (root / "operator.lock").open("a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            sys.exit(0)
        first, days = None, DEFAULT_DAYS
        if not args.preflight:
            first, days = declared_window(
                json.loads((root / "activation.json").read_text())
            )
        result = tick(root, datetime.now(UTC), first, days=days)
        if result:
            print(json.dumps(result))
            sys.exit(
                int(result["disposition"] in ("retry", "unqualified", "unresolved"))
            )
