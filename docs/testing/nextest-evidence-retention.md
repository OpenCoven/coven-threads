# Retaining core Nextest telemetry

Use this guide for test timing and flake evidence from the Rust workspace. For real daemon journeys, follow [native evidence retention](daemon-evidence-retention.md).

Issue [#110](https://github.com/OpenCoven/coven-threads/issues/110) owns this additive core CI evidence profile. It is separate from [native daemon retention](daemon-evidence-retention.md) and the declared #111 window. A Nextest pass cannot qualify a daemon journey. These commands only consume existing completed GitHub Actions evidence; they never dispatch, retry, change a workflow or modify a runtime audit store.

Use Node 24.22.0, Python 3.11+ and an existing authenticated GitHub CLI. Supply an explicit run and attempt and a new dedicated core archive outside tracked source:

```bash
node scripts/retain-nextest-evidence.mjs RUN_ID ATTEMPT DEDICATED_CORE_ARCHIVE
node scripts/retain-nextest-evidence.mjs --summary DEDICATED_CORE_ARCHIVE
```

The archive has a core-only profile marker and refuses an unmarked nonempty directory, including a native archive. Its immutable identity is run/attempt. It retains complete paginated before/after REST snapshots, original available ZIP/log bytes, source commit/tree/configuration responses, extracted JUnit, derived record/packet and a SHA-256 index. Conflicting bytes never replace the original identity. Identical re-ingestion is idempotent. Metadata/transport failures preserve indexed staging snapshots; unavailable optional artifact evidence remains a canonical negative observation with a replayable transport-failure receipt.

Collection accepts only completed `.github/workflows/ci.yml` attempts in OpenCoven/coven-threads and the uniquely named Nextest job. The existing producer's generic `nextest-junit` artifact name does not identify an attempt. The consumer binds a unique artifact to its run/source and the actual upload step's timestamp interval. Duplicate jobs/artifacts, foreign source, incomplete pagination and metadata changes refuse collection. Missing, expired, cancelled, skipped, failed or unbound evidence never supplies a first-attempt pass.

Original ZIPs must match GitHub's digest and size, pass the existing bounded CRC/path/regular-file checks, and contain exactly `junit.xml`. The bounded Python parser rejects XML declarations with entities/DTDs, unsupported structure, duplicate testcase identities, zero tests, invalid timestamps and contradictory root/suite counts. It derives counters from unique cases while preserving terminal failure/error/skipped outcomes and each flaky/rerun marker. Original XML retains messages, outputs and timestamps. [Nextest's JUnit contract](https://nexte.st/docs/machine-readable/junit/) distinguishes flaky recovery from unsuccessful reruns; a flaky-fail case may have both a terminal failure and flaky markers and still represents one test.

Positive core execution requires a clean, nonzero report with every test passing on its first execution, successful job/test-step metadata, the exact supported command/profile, matching report UUID in the hosted invocation, report time inside that execution step and reconciled hosted summary counts. Executed tests exclude skipped testcases; both remain explicit. Additional selection arguments and unreported retry/outcome markers refuse. Actual checkout SHA comes from the checkout action's log and binds GitHub commit/tree metadata; a PR test merge must name the run head as a parent. Tracked Rust blob identities and configuration/lock bytes are retained from that exact tree, with configuration Git blob and SHA-256 checks. Hosted Rust/Nextest versions, host and image identify comparison scope. Rust blob identities, source paths, configuration hashes and test identity sets also bind the scope; every summary scope lists the actual commit/tree revisions it contains.

The legacy producer does not emit actual Cargo version, resolved feature inventory or test executable hashes. These fields remain unknown rather than fabricated. Hosted checkout/tool logs are provenance observations, not proof against a compromised runner or transient source mutation. A valid report with an unproven source binding remains a negative observation: reported counts are retained but cannot qualify execution. Offline hashes detect changed bytes; authenticated collection/live provenance checks remain necessary to establish that API/log responses are genuine.

Summary generation verifies the complete artifact index and deterministically rebuilds every saved record from original snapshot/ZIP/log/configuration bytes, including negatives. Coherently editing a record and its file index cannot manufacture a pass. Summaries keep events and comparison scopes separate, report observed original attempts and missing originals, retain report-level retry counts, and distinguish later workflow recovery. Later success never replaces the original failure and never proves a causal flaky-test diagnosis. Unknown/unbound report scopes and incomplete collection snapshots stay explicit.

## Daily core census

Use a pinned checkout and a private state directory dedicated to core CI. From the service account, run `python3 scripts/nextest_census.py --preflight STATE` to download and replay a fresh completed attempt. The preflight searches the preceding seven days. Preflight attempts have their own archive and contribute zero scheduled observations. The collector needs an authenticated GitHub CLI with raw job-log support and the same Node and Python prerequisites as the per-attempt tool.

After successful service preflight, record the approved UTC noon boundaries in `STATE/activation.json`. For #110 the amended core window has 14 slots. The previous 30-slot declaration and the first observed slot stay in the operator archive. The separate #111 native declarations retain their own acceptance criteria. [Window decision](https://github.com/OpenCoven/coven-threads/issues/110#issuecomment-7250443616)

```json
{
  "first_slot_utc": "2026-11-28T12:00:00+00:00",
  "last_slot_utc": "2026-12-11T12:00:00+00:00",
  "end_exclusive": "2026-12-12T12:00:00+00:00"
}
```

Invoke `python3 scripts/nextest_census.py STATE` from the operator's scheduler at noon UTC and on subsequent wake or retry. The collector reads the duration from the declaration. It reuses the existing lock and receipt layout, inventories push and pull-request CI attempts created in the half-open interval, and replays immutable captures before using their verdicts. Pending runs and incomplete downloads are reconsidered on later censuses. An empty observation, a missed slot and a failed attempt have distinct records. The final reconciliation covers the interval after the last daily slot and records unresolved gaps after two days of late-arrival recovery.

Use the scheduled receipts, expected run inventory and replayed attempt summaries to reconcile elapsed coverage. Uploaded JUnit artifacts expire after 14 days; the operator retains their original bytes and authentication evidence locally beyond expiry. Record missing slots and attempts even when a later collection recovers their evidence. Retain the effective declaration, first failures and archive on rollback.

Rollback is a reviewed revert of this additive consumer/parser/tests/docs while preserving original archive bytes, failures, metadata and source receipts. Existing native validation, required checks, producer workflow, daemon pin and human gates remain unchanged.
