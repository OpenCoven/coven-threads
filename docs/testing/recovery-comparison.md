# Comparing daemon recovery revisions offline

Use this comparison to review a proposed daemon change under [#91](https://github.com/OpenCoven/coven-threads/issues/91) and [#31](https://github.com/OpenCoven/coven-threads/issues/31). The [manual rehearsal verifier](daemon-evidence-replay.md) still verifies the original dispatch at the required pin. These comparisons use the committed Threads dependency. Neither procedure declares a reliability window, selects a producer or grants approval.

## Run a comparison

Use Node, Python 3.11+ and Git from a Threads checkout. Use two clean, detached, LF source checkouts at the revisions being compared. Only use locally trusted sources and immutable evidence. Set the variables below to the checkout directories, evidence paths and lowercase SHA-256 values retained at acquisition. Use one platform per comparison.

```sh
node scripts/compare-daemon-recovery.mjs macos \
  "$BASE" "$BEFORE" "$BEFORE_SHA256" "$HEAD_TREE" "$AFTER" "$AFTER_SHA256" > comparison.json
jq '{status, changes, unexpected, before:.left.summary, after:.right.summary}' comparison.json
jq -r '.matrix[] | .right | select(. and (.findings|length)==0) | [.scenario,.evidence,([.routes[].next]|join(",")),(.findings|join(","))] | @tsv' comparison.json
```

Exit 0 means both captures match the reviewed behavior, including any open windows and absent audit evidence. Exit 1 identifies behavior requiring review. Exit 2 means the evidence could not be classified. Read the diagnostic on stderr. Preserve first failures. A green comparison cannot demonstrate a terminal for a rowless journey.

The matrix aligns only the reviewed rename and joins windows by opening order within a scenario. Each side retains the original name, proposal IDs, observed events with proposal positions, evidence source, findings, expected counts and proposed next steps. A missing side represents an inventory change. Review both `changes` and `unexpected`. An unexpected close can violate a deliberate hold. Equal damage on both sides still fails each side's independent expectations. Ignore any proposed route when findings are present.

## Collect the inputs

For macOS or Linux, isolate a fresh Cargo target directory per source and dependency mode. Different checkouts can reuse stale binaries under a shared target directory even when locked metadata is correct. Keep the checkout clean, use a new private absolute output directory and honor the [E2E contract](e2e-contract.md). Run the following in each daemon checkout after bootstrap, with the repository clock feature and synthetic fixtures. Keep stderr and stdout together. Reject a nonzero exit.

```sh
set -eu
mkdir "$OUT" "$OUT/bin"
export CARGO_TARGET_DIR="$OUT-build" COVEN_THREADS_E2E_ARTIFACT_ROOT="$OUT/journeys"
test ! -e "$CARGO_TARGET_DIR"
cargo metadata --locked --offline --features threads-test-clock --format-version 1 > "$OUT/pre"
cargo test --locked --offline --no-fail-fast -p coven-cli --features threads-test-clock \
  --test threads_e2e --test threads_identity_invariants --test threads_protected_intake \
  --test threads_terminal_recovery -- --nocapture > "$OUT/cargo.log" 2>&1
cargo metadata --locked --offline --features threads-test-clock --format-version 1 > "$OUT/post"
cmp "$OUT/pre" "$OUT/post"
cp "$CARGO_TARGET_DIR/debug/coven" "$OUT/bin/"
for target in threads_e2e threads_identity_invariants threads_protected_intake threads_terminal_recovery
do
  for binary in "$CARGO_TARGET_DIR/debug/deps/$target"-*
  do
    if test -f "$binary" && test -x "$binary"; then cp "$binary" "$OUT/bin/"; fi
  done
done
(cd "$OUT" && shasum -a 256 bin/* > binaries.sha256)
python3 - "$OUT" <<'PYTHON'
import hashlib, json, os, pathlib, subprocess, sys
out = pathlib.Path(sys.argv[1])
sha, tree = subprocess.check_output(["git", "rev-parse", "HEAD", "HEAD^{tree}"], text=True).splitlines()
receipt = dict(sha=sha, tree=tree, exit=0, workspace=os.getcwd(), target=os.environ["CARGO_TARGET_DIR"])
receipt["binaries_sha256"] = hashlib.sha256((out / "binaries.sha256").read_bytes()).hexdigest()
(out / "execution.json").write_text(json.dumps(receipt))
PYTHON
```

Confirm the five executable digests against the actual launch paths at collection. Record the tree, lock, toolchain, process and command separately. Check the Git dependency for tracked changes and confirm its only untracked file is Cargo's `.cargo-ok`. From Threads, seal each new evidence directory once and keep the index digest in a separate trusted record.

```sh
node --input-type=module -e 'import {writeArtifactIndex} from "./scripts/lib/daemon-reliability-evidence.mjs"; writeArtifactIndex(process.argv[1])' "$OUT"
shasum -a 256 "$OUT/artifact-index.json"
```

For `windows`, supply an original committed-source journey ZIP and its independently verified GitHub digest instead of a directory and index digest. Check the Actions run, exact SHA, attempt, job status, artifact ID and digest through REST before use. The source comparison accounts for CRLF in the producer manifest and lock. These ZIPs lack executable and target receipts. A cancelled job remains cancelled even when its archived journeys are complete. Never extrapolate candidate behavior across platforms.

The index detects modification after sealing. It cannot establish the truth of a fabricated receipt or prove the executable that produced a capture. A common process ID detects mixed journeys with different process IDs, but IDs can recur across hosts and runs. Preserve authenticated acquisition metadata independently. Never commit binary archives, local metadata, paths or captured profiles.

## Review another source

1. Verify the base and proposed commits and trees, Host and Threads pins, lock, clock feature, manifest and all fixture bytes. Inspect the actual production and test diff, issue decisions, platform exclusions, interruptions and retained assertions. Record an independent expected delta before running the candidate.
2. Add failing tests under `scripts/tests` for drift in source, inventory, transitions and missing proof. Include a reverse comparison. Explicitly register the full commit and tree in [the profiles](../../scripts/lib/daemon-transitions.mjs). Supply reviewed fixture digest changes, distinct scenario entries, explicit renames and removals, expected window positions and target counts. Update [source checks](../../scripts/lib/daemon-comparison-source.mjs) if the producer's evidence format or committed dependencies change. Keep old profiles reproducible.
3. For any new exit, run the same assertion against the pre-fix daemon and the candidate. Preserve any test-only patch. Require a failing baseline, an observed no-write control and a passing candidate across restart. Include a separate checkout override proof before claiming checkout E2E coverage. A library predicate or a hypothetical next step cannot establish settlement.
4. Re-run the original archives, forward and reverse comparisons, missing-evidence controls, script tests and repository gates. Record unavailable platforms and differences in a new indexed review. Never learn expected outcomes from candidate output or modify the required pin as part of review.

## Lifecycle matrix

Use this table with the JSON matrix and [original per-fixture trace](../reviews/2026-12-28-recovery-evidence.md). These are evidence requirements for a reviewer. Runtime decisions belong to Coven under [approval semantics](../../specs/PHASE-5-APPROVAL-SEMANTICS.md). A precondition below describes what must be shown before advancing. Its presence in documentation does not assert that the fixture exercised the next operation.

| Stage | Required observation | Limit |
| --- | --- | --- |
| Intake and classification | Supported daemon request, durable submission, staged envelope digest, proposal ID, classified surfaces and approval path | A descriptor or a bare successful response grants no write. |
| Opening and visibility | Matching opening hash and scope, original timing, visibility and veto opportunity | A lost file interrupts visibility. Clock advancement cannot substitute for visibility or browser proof. |
| Damage and discovery | Before-image, complete inventory, marker provenance, claims, reservations, ordered rows and retained copy | An unattributed file or partial census cannot prove absence. |
| Replay and owner action | Compare the bound document and live evidence. Check authenticated requests, refusals and receipt associations when retained. | A restore republishes for review. Its receipt never closes the window or restarts the original clock. |
| Final decision | Revalidate the live authority and bytes. Require the appropriate typed event, replay verdict and ordering. | Only a proven apply may change protected bytes. No rejection, restore, veto or owner attestation permits a write. |
| Cleanup and restart | Reconcile census and rows, copy cleanup, retained damage, repeat calls and scheduler passes where captured. | A single final export cannot establish restart behavior. |

| Route or observed terminal | Next evidence or outstanding question |
| --- | --- |
| `applied` | Verify intent, final binding, approved event and target, then check cleanup and no second apply. |
| `vetoed` | Verify timely owner veto, unchanged target and no later apply. |
| `superseded` | Bind both proposals and review the replacement independently. |
| `revalidation_failed` | Verify typed rejection, failed proof and no write. |
| `evidence_diverged` | Verify typed rejection and negative replay verdict. Check retained damage, released copy and stable history on restart. |
| `recovery_unresolved` | Verify eligible history, owner attestation, single outcome-unknown close and idempotent retry. The historical write outcome remains unknown. |
| `investigate-claim` | Coven must establish claim ownership and state. A malformed or expired-looking filename is insufficient. |
| `owner-review` | Prove interrupted apply eligibility, exclude live decisions and require explicit owner review. |
| `owner-restore` | Reprove the bound copy, inventory and live match before owner restore. Separately prove veto or replacement. |
| `pre-marker-review` | Check the submission against the marker and exclude replay and files before considering owner attestation. |
| `invalid-intent` | Preserve contradictory history for integrity review. Do not infer an apply. |
| `release-refused` | Prove a valid final release or reconcile the pending decision. Malformed markers cannot authorize cleanup. |
| `fresh-intake` | Reestablish visibility through fresh intake and explicit supersession. |
| `duplicate-opening` | Report the duplicate. Do not synthesize a second close. |
| `retry-inventory` | Resolve attribution or capacity, then repeat complete discovery. |
| `sidecar-review` | Verify the quarantined applying sidecar and all owner-close prerequisites. |
| `missing-binding` | Investigate lost authority. Intact bytes alone cannot establish the durable association. |
| `deadline-diverged` | Recheck due history and divergence. A refusal before the deadline cannot prove later rejection. |
| `deadline-unavailable` | Distinguish no producible evidence from an indeterminate read before any due rejection. |
| `marker-review` | Resolve durability provenance. A missing marker cannot be treated as proven old history. |
| `resolve-reservation` | Trace the approval reservation to a supported completion or release. A stale token alone grants nothing. |
| `coven-2169` | The older implementation lacks the decided exit. Exercise the diverged control through the candidate scheduler. |
| `finish-supersession` | Retry using the same intake identity and verify the original close and replacement separately. |
| `independent-window` | Respect the replacement's own deadline and veto opportunity. |
| `wrong-replay-bytes` | Val must decide whether a readable mismatch with no artifacts permits the existing failure path. Preserve the mismatch and refuse unsafe restoration. |
| `veto-or-supersede` | A restored pending proposal remains open for the original veto opportunity or an explicitly authorized replacement; restoration itself is not terminal. |
| `retry-read` | Retry the unavailable read after recovery. Require a determinate replay verdict before classifying divergence. |
