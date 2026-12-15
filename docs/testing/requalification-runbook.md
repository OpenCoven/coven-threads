# Requalification runbook

This runbook rebuilds the eight Phase 5 coherence rows at one chosen source combination for [#91](https://github.com/OpenCoven/coven-threads/issues/91). It covers execution and evidence only. Val owns [coherence acceptance](https://github.com/OpenCoven/coven-threads/issues/13) and the [scoped freeze or reaffirmation](https://github.com/OpenCoven/coven-threads/issues/14); a passing run does not decide either.

The [candidate rehearsal](../reviews/2026-12-10-requalification-rehearsal.md) and the [post-landing addendum](../reviews/2026-12-12-post-landing-tuple-addendum.md) are worked examples. [Phase 5 readiness](../phase-5-readiness.md) lists what each criterion still needs.

## 1. Check the entry conditions

The real requalification starts only when all four hold. Read each from GitHub and keep the output with the time you read it.

| Condition | Command |
| --- | --- |
| (a) Coven issues 1899, 1900 and 1901 delivered on Coven main | Read `gh api repos/OpenCoven/coven/issues/1899`, repeat for 1900, 1901 and 2003, then verify merge ancestry for #1988, #2044, the Windows fix and the integrated Host revision |
| (b) Coven pins a reviewed Threads revision that contains [#144](https://github.com/OpenCoven/coven-threads/issues/144) | `gh api repos/OpenCoven/coven/contents/crates/coven-cli/Cargo.toml --jq .content \| base64 -d \| grep coven-threads` |
| (c) The [#110](https://github.com/OpenCoven/coven-threads/issues/110) and [#111](https://github.com/OpenCoven/coven-threads/issues/111) windows ended, or Val recorded an exception | read the latest comments on both issues |
| (d) Val chose the Coven head | a comment from Val on #91 naming a full Coven commit |

If any condition does not hold, stop. A run before then is a rehearsal and is recorded as one.

## 2. Fix the tuple before anything runs

Record each element as a full SHA, with trees where shown, before the first command. Read them again after the last command. If any moved, the run is void for that element.

| Element | Where to read it |
| --- | --- |
| Coven commit and tree | the commit Val named; `gh api repos/OpenCoven/coven/commits/<sha> --jq .commit.tree.sha` |
| Threads revision Coven builds | Coven's `crates/coven-cli/Cargo.toml` and `Cargo.lock` at that commit |
| `coven-host` | Coven's `Cargo.lock` at that commit |
| Coven `Cargo.lock` SHA-256 | the committed file, LF line endings |
| Toolchain | Coven's `rust-toolchain.toml` at that commit |
| Cave | the Cave commit whose `tests/threads-live-daemon/compatibility.json` selects this Coven and Threads |

## 3. Execute

Run the four real-daemon targets, `threads_e2e`, `threads_identity_invariants`, `threads_protected_intake` and `threads_terminal_recovery`, with `--locked --features threads-test-clock --no-fail-fast`, on all three platforms. Keep every first attempt. A rerun is a second observation, never a replacement.

| Platform | Source of a run at an arbitrary Coven commit |
| --- | --- |
| Linux | No hosted source runs all four targets at an arbitrary Coven commit and keeps the evidence. Coven's "Threads tests (Linux)" runs all four but uploads nothing. [Daemon observation (advisory)](../../.github/workflows/daemon-observation.yml), dispatched with `coven_ref` set to the full Coven SHA, uploads `threads-daemon-observation-<run>-<attempt>`, but it runs only `threads_e2e` without `--no-fail-fast` and builds Coven against this repository's checkout instead of the Threads revision from step 2, so record it as a partial observation. A full run needs a Linux machine. A dispatch needs Val or a session Val authorized. |
| Windows | Coven's own CI on that commit, "Threads daemon tests (Windows)". At current Coven main it runs in the merge queue and on pushes, not on pull requests; check the job's `if:` at the chosen commit. It uploads `threads-daemon-windows-feature-<sha>-<run>-<attempt>`. |
| macOS | A local run on a machine whose 1-minute load is under 40. Coven's "Threads daemon tests (macOS)" runs only on pushes and keeps no evidence. |

The [scheduled reliability matrix](native-daemon-reliability.md) covers all three platforms but only at the reviewed compatibility pin in `e2e/compatibility.toml`. Moving that pin is a protected change.

## 4. Replay the daemon evidence

For each platform's retained journeys, run the [evidence replay tool](daemon-evidence-replay.md):

```bash
node scripts/replay-daemon-evidence.mjs --archive <artifact.zip> <sha256>
node scripts/replay-daemon-evidence.mjs <journeys-folder> --json > replay-<platform>.json
```

The tool refuses evidence it cannot read unambiguously, and says so. Use the [known result](daemon-evidence-replay.md#a-known-result) and [later recovery assessment](../reviews/2026-12-15-owner-restoration.md) as historical comparisons. Derive expected coverage from the selected source and platform. Investigate every `open_window_without_rows` and `multi_opening` entry against the raw rows, census and fixture endpoint. For every journey in `zero_terminal`, find its test and decide whether it ends on purpose with the window open (a refusal journey, or one that stops before the deadline) or is a missing close. For every entry in `multi_terminal`, `close_contract_failures`, `hash_binding_failures`, `applied_without_intent`, `terminal_before_opening` and `unattributed_rows`, stop and report it as an integrity finding. Never add a close to improve a count.

## 5. Rebuild each criterion

| Criterion | What to run or read |
| --- | --- |
| 1. RFC round-trip | `cargo test --locked -p coven-threads-core --test rfc0001_s5_conformance --test owner_attested_close`; trace the eight decisions in [the approval semantics](../../specs/PHASE-5-APPROVAL-SEMANTICS.md) |
| 2. Final Gate 4 | the final-commit journeys for every reachable approval path, matching and stale; the replay's `applied_without_intent` must be empty |
| 3. Descriptor and writer authority | repeat the writer census from the post-landing addendum; Castle and Windows folder identity results |
| 4. Exactly one terminal | the replay's `terminals_per_window`, with each zero-terminal journey classified |
| 5. Replay hash | the replay's `hash_binding_failures` and close-contract checks, plus the divergent-evidence journeys |
| 6. Minimum visibility | Cave's "Threads live acceptance" workflow on all three browsers at the Cave commit from step 2, with visibility and veto receipts |
| 7. Label and variant mapping | the replay's `tier_load` results give each of the 17 load cases' status and error code; the wire labels are in each journey's retained `state/load-ward.toml`; the compiled variant is not in the evidence, so read it from the Threads mapping in [`approval.rs`](../../crates/coven-threads-core/src/approval.rs) and its tests |
| 8. Advisory probes | the advisory-isolation, regression-gate and floor journeys, and their emitted evidence |

## 6. Record

Write a dated record under `docs/reviews/` with the tuple, every run with its link and attempt, the replay summaries and their SHA-256, the per-criterion table, the gaps with owner and next command, and the limits. Have it reviewed independently before merge. Dated records are not edited after merge; corrections go in a later addendum.
