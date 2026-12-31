# Recovery and terminal evidence at Coven 36ca01e9

2026-12-28 · [#91](https://github.com/OpenCoven/coven-threads/issues/91) · [#31](https://github.com/OpenCoven/coven-threads/issues/31) · [Coven #1716](https://github.com/OpenCoven/coven/issues/1716)

**Criterion 4 remains open.** Across three manual-dispatch artifacts, 245 of 352 observed proposal windows record one typed terminal. The other 107 include deliberate stops, damaged histories, a known implementation gap and one distinct policy question about a corrupt retained copy. None has several terminals. Another 261 journeys supply no audit rows. A passing no-write test proves only the refusal or hold exercised. The pinned daemon does not demonstrate eventual settlement for every history.

## Reproduction boundary

This is an offline rehearsal of [run 50521526871](https://github.com/OpenCoven/coven-threads/actions/runs/50521526871/attempts/1) from `.github/workflows/daemon-reliability.yml`, event `workflow_dispatch`, successful attempt 1. It is separate from the scheduled series and supplies no [#111](https://github.com/OpenCoven/coven-threads/issues/111) measurement, declaration or checkpoint. The [runbook](../testing/requalification-runbook.md) still requires the delivered Castle boundary, window dispositions and Val's common producer choice. No acceptance, freeze or compatibility change follows from this record.

| Source | Commit | Tree |
| --- | --- | --- |
| Threads dispatch with active local override | `7b6b03117d285306e4008baf8ed503ac7a01f9b6` | `d594825dea55879ecf70bc9442ca87cf04417f9b` |
| Threads protected main at review start | `e5ac062f6a53b59b229bc9e47a4b1a20c97c417d` | `d594825dea55879ecf70bc9442ca87cf04417f9b` |
| Coven | `36ca01e9d428585f371782d4c00d48aebb5c6624` | `9cb775080f770235bdd5f96d1922aadcb2b8aa40` |
| Threads committed in Coven | `5a4f2321419b079ce97f822b7ed3bf97d7b25017` | `13f8a98c16d2b47874b4abc966ab01067bb21747` |

The dispatch and squash share a tree. Keep the actual recorded commits distinct. The [inventory](../../e2e/native-daemon-scenarios.json) SHA-256 is `7a94c837ff01b6c26459d991d691c9545956542293eaaa0c852bd361aab46719`. Its 12 test-source digests matched the pinned checkout. The committed LF lock digest is `ea5152c3e4363b280a37f09600e3dfbbd5a9f1c831403a5960719147cb9b83b1`. Cargo's override changed it to `0ba41ad0a6526dd7828721d1353a893f95ae7d5d0833ab72de5960dd647582fe`. The harness reports modified Coven and clean Threads, with the local override active. Node 24.22.0 and Rust/Cargo 1.99.1 ran the dispatch.

Follow the [replay commands](../testing/daemon-evidence-replay.md#review-recovery-evidence-at-the-36ca01e9-pin) once per artifact. Check `gh api repos/OpenCoven/coven-threads/actions/runs/50521526871/attempts/1` and `gh api repos/OpenCoven/coven-threads/actions/artifacts/ID` against the table. For a retained archive use the original ZIP bytes. For a fresh download use `gh api repos/OpenCoven/coven-threads/actions/artifacts/ID/zip > "$ZIP"` in a new private directory. Digests below are SHA-256 of the downloaded bytes and the full JSON output with its trailing newline.

| Runner / artifact | GitHub ZIP | Raw replay | Recovery review |
| --- | --- | --- | --- |
| ubuntu-24.04 / 17323650908 | `0025755ddf5483c0115a553a4724fa85cfe943a7e822bcf5c1a7fef74cbd1a6d` | `bd5d1cc03fa51dd42948cb6bb762a47fac0b0d1d4f4dc56660a83862c1d1f876` | `e7b8c1a69db19de532fe0f5099146ed5c2fa7abc1c2cfff779bfb4908a6e778b` |
| macos-15 / 17323542763 | `874eefb1deff9a7d7a6229b8d93eb0e0ce64f67a9aed25a7dbdf7e9d83d9b356` | `c1c6e88e99b1056cf7e3747c19f2c44aa791e96647b9b8c2ac2671f8fa93af3c` | `640f5c1aa7a92d2298c3279ad521687c40355acdf6c10108dd94b1e07f479104` |
| windows-2022 / 17323567879 | `933a5c5ffbf9658d12948c7f1482db82a5c5765d39655a0609be264b99ffbf4d` | `5ff1e0e9eea23a17ba3ce36b1921a1ed762666df4b485f59e075580ad01fa333` | `89e71990a9b15a2184727b21aafb657ec09cd98d2a449bfad62b52659a22451d` |

## Independent reconciliation

GitHub digests, file indexes, source and target receipts, manifests, JUnit cases and platform inventories agreed. The four test counts below are for `threads_e2e`, `threads_identity_invariants`, `threads_protected_intake` and `threads_terminal_recovery` in order. A test may emit multiple journeys. A journey may open multiple proposals.

| Platform | Tests passed | Journeys = JUnit = names | With rows | Without rows | Windows | One terminal | Zero | Repeated opening |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Linux | 168 / 45 / 39 / 34 | 198 | 102 | 96 | 118 | 82 | 36 | 2 |
| macOS | 167 / 45 / 39 / 34 | 197 | 102 | 95 | 118 | 82 | 36 | 2 |
| Windows | 143 / 44 / 35 / 33 | 170 | 100 | 70 | 116 | 81 | 35 | 2 |
| Total | | 565 | 304 | 261 | 352 | 245 | 107 | 6 |

These reproduce [#169](https://github.com/OpenCoven/coven-threads/pull/169). Count one window per proposal within a journey. There are 358 opening rows. The two deliberately duplicated openings per platform each count as one contradictory history. There are no unavailable-store markers, apparent open windows without rows, unknown events, unattributed or orphan closes, out-of-order closes, missing submission bindings, contract failures or applied closes lacking prior intent. No rowless journey counts as a successful terminal.

| Platform | applied | vetoed | superseded | evidence_diverged | revalidation_failed | recovery_unresolved |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Linux and macOS, each | 17 | 8 | 6 | 30 | 18 | 3 |
| Windows | 17 | 8 | 6 | 29 | 18 | 3 |

Windows has 170 common journeys. Unix adds 25 output-chain or review journeys without audit rows, `restored-transient-read` held and `quarantined-transient-read` closed after divergence. Linux alone adds `output-auto-chain-non-utf8-destination` without rows. Windows omits the two simple restore and two live owner-close TCP denial captures. Its supersession veto control records a refused TCP connection and matching owner pipe revision. Unix records HTTP 403. These observations do not prove equivalent transport coverage.

Separately, [Coven run 50342091553](https://github.com/OpenCoven/coven/actions/runs/50342091553/attempts/1) Windows artifact `17248687870` has ZIP SHA-256 `63db8102d490c457e9600a85c9c65e8f9df2053e1d97a446c6b15b2d2a7e8bb5`. Its 170 manifests and JUnit names, CRLF manifest and lock, clean Coven, committed Threads revision and inactive override agree. The harness flags Threads dirty. Raw replay again gives 116 / 81 / 35. Its histories and retained captures also match the reviewed cases when examined separately. It supplies no Linux or macOS committed-pin proof.

## What changed since f2cba788

The retained comparator is [49039870196, attempt 1](https://github.com/OpenCoven/coven-threads/actions/runs/49039870196/attempts/1), examined offline only. Threads `38e74427c7497ed1024af9bb2721ddc104ff201e` (tree `0520c3fc4b97cdc342b5383dc026060769787512`) overrode Coven `f2cba7883c60269a986da37e01cbe8a2b6dda577` (tree `6c871ccea7b4145f623f28017edb5b126ee097c4`, committed Threads `9484d5b65e1fbac695c293858e10635521fe819f`). Its inventory digest was `e55cdf7305f83e70f5b071eeda90d36319b7be26519ff3c850722987d9c6fce4`. Use the raw CLI and that revision's inventory for comparison.

| Platform / artifact | GitHub ZIP SHA-256 | Journeys / with rows | Windows / one / zero |
| --- | --- | --- | --- |
| Linux / 16644852465 | `a4a86f7ab29e7d0b8eb153745554fef8823785a3b88694807db5ad7b7557b188` | 159 / 66 | 79 / 65 / 14 |
| macOS / 16645060979 | `c6de7982823512867c80e5089684e8410b5d237df9f91724047c0dec0a1a5c9b` | 158 / 66 | 79 / 65 / 14 |
| Windows / 16645121463 | `1420ec0791854b66b6f5bf57fe238b97822744101fbb7d3ce57066f42d2fc26a` | 132 / 65 | 78 / 65 / 13 |

No name disappeared. Four old journeys per platform showed an opening without retained rows. `restored-fresh-intake-lost-reply` asserted a hold. `final-commit-release-control`, `-empty` and `-mismatch` had intake evidence only. Their old eventual outcomes remain unknown. All four now have an audited open window. Other shared names kept their opening counts, approval paths and terminal reasons. Both series had zero unavailable captures.

There are 38 new common names plus `quarantined-transient-read` on Unix. Seven new common names have no rows, covering four human final-commit matching/stale fixtures, missing human rationale and two no-veto final policy/surface checks. New names add 35 windows on Unix and 34 on Windows, of which 17 and 16 respectively close once and 18 remain open. Thus 14 + 4 + 18 = 36 on Unix and 13 + 4 + 18 = 35 on Windows. This explains the increase without assuming all intentional holds have an exit.

## Open histories and legal next steps

Use [approval semantics §4](../../specs/PHASE-5-APPROVAL-SEMANTICS.md#4-veto-windows-vs-synchronous-gates), the [Rust audit predicates](../../crates/coven-threads-core/src/audit.rs) and the [owner evidence rules](2026-12-06-owner-attested-close.md) for every row. Each valid terminal needs a single ordered submission and opening for the same proposal and scope, the bound replay hash and exactly one compatible event, decision and replay result. Preserve the original deadline and visibility. Only the daemon can authenticate, revalidate, write or settle. Investigations below confer no repair authority.

The [case table](../../scripts/lib/daemon-recovery-cases.mjs) maps each exact name and window position. Line references L refer to [Coven lifecycle cases at the pin](https://github.com/OpenCoven/coven/blob/36ca01e9d428585f371782d4c00d48aebb5c6624/crates/coven-cli/tests/support/threads_audit_lifecycle_cases.rs). F refers to [final commit cases](https://github.com/OpenCoven/coven/blob/36ca01e9d428585f371782d4c00d48aebb5c6624/crates/coven-cli/tests/support/threads_final_commit_cases.rs#L124). Braces expand suffixes. Each row applies on all three platforms unless marked Unix. Counts are per Unix platform.

Coven owns recovery implementation, fixture coverage and all operations in the table. Production references are [window recovery](https://github.com/OpenCoven/coven/blob/36ca01e9d428585f371782d4c00d48aebb5c6624/crates/coven-cli/src/api/window_recovery.rs), [owner restore](https://github.com/OpenCoven/coven/blob/36ca01e9d428585f371782d4c00d48aebb5c6624/crates/coven-cli/src/api/window_recovery/owner_restore.rs#L70), [owner close](https://github.com/OpenCoven/coven/blob/36ca01e9d428585f371782d4c00d48aebb5c6624/crates/coven-cli/src/api/owner_outcome_unknown.rs#L283), [claim recovery](https://github.com/OpenCoven/coven/blob/36ca01e9d428585f371782d4c00d48aebb5c6624/crates/coven-cli/src/api.rs#L12868) and [replacement validation](https://github.com/OpenCoven/coven/blob/36ca01e9d428585f371782d4c00d48aebb5c6624/crates/coven-cli/src/api.rs#L15967). Threads owns the contract checks. Val decides any new treatment of ambiguous evidence. A sibling test demonstrates a route on a separate proposal only.

| Route and number | Scenario and observed stop | Next operation and terminal proof |
| --- | --- | --- |
| `fresh-intake` · 3 | `restored-without-veto` and `lost-after-deadline` (L1043), original in `restored-replacement-predates-deadline` (L1297). Matching bytes, interrupted visibility. A replacement staged at +3500 seconds cannot replace a window due at +3600. | Authenticated owner submits fresh intake after the deadline and explicitly supersedes with the distinct bound replacement. Require one `superseded` rejection and a separate full window. L1139 exercises veto, apply and divergence on replacements. |
| `independent-window` · 1 | Second window in `restored-replacement-predates-deadline` (L1297). HTTP 409 names both proposals. | This proposal is still within its own period. Owner veto or the normal scheduler with its own final replay can produce a typed close. Neither is observed here. |
| `finish-supersession` · 1 | `restored-fresh-intake-lost-reply` (L1322). Idempotent 202 identifies a second submission. Only the original is open. | Confirm the new opening and use explicit supersession as at L1139. A retry proves no replacement decision. |
| `retry-read` · 1 Unix | `restored-transient-read` (L1369). A read fails and the restored window remains held after restart. | Retry deadline replay when readable. Proven divergence can close as `evidence_diverged` (L1118). A match still requires fresh intake. No close here. |
| `owner-restore` · 2 | `audit-lifecycle-malformed-pending` (L282,399) and `quarantined-replays-held` (L1516,1710). Quarantined body and bound copy. | Owner restore must reprove the copy, authority, inventory and live match. Require one restore receipt, then a separate timely veto (L1831) or overdue supersession (L2111). These two holds stop before that request. |
| `deadline-diverged` · 1 | `restore-refuse-diverged` (L1923). Changed target, quarantine, rejected restore. | Due scheduler must prove divergence again under lock. `quarantined-diverged` (L1715) shows a single `evidence_diverged` rejection. The refusal alone does not. |
| `deadline-unavailable` · 3 | `restore-refuse-{missing,untrusted-missing,untrusted-mismatch}` (L1923). No usable copy and damaged artifacts. | Due `quarantine_close` can reject as `revalidation_failed` only after proving no evidence is producible. L1720 and L1741 exercise absence. These stops do not show deadline settlement of the mismatched copy. |
| `coven-2169` · 2 | `untrusted-with-copy-held` (L1746) stays held after deadline and two restarts. `restore-refuse-untrusted-diverged` (L1923) stops at 409. Only untrusted names remain, a valid copy exists and the target changed. | The pin's `quarantine_close` holds this shape. [Val's decision](https://github.com/OpenCoven/coven/issues/2169#issuecomment-7893962164) requires one due `evidence_diverged` rejection. Verify [Coven #2307](https://github.com/OpenCoven/coven/pull/2307) on the selected producer, including drift after receipt but before publication. No such proof here. |
| `wrong-replay-bytes` · 1 | `wrong-replay-bytes` (L1043). Mismatched copy, no artifact or apply evidence. | No supported exit identified at the pin. See the decision below. |
| `owner-review` · 2 | `audit-lifecycle-lost-claim-partial-target` and `audit-lifecycle-real-claim-missing-ward-true` (L427). Real scheduler intent, terminated fixture process and unprovable apply. | Recover an ordinary claim only with proof, as in the intact `-false` control. For eligible interrupted applies the authenticated owner's `recovery_unresolved` close requires the full attestation and an unknown write outcome. L689 exercises both shapes separately. |
| `sidecar-review` · 1 | `quarantined-applying-claim` (L1730). Synthetic quarantined applying state. | `applying_sidecar_retained` may support interrupted-apply review if the full history passes. Need owner attestation and one `recovery_unresolved`. Sidecar-only close is unexercised here. |
| `pre-marker-review` · 1 | `audit-lifecycle-orphaned-opening` (L417). Simulated old history without replay or pending artifacts. | Establish submission ID at or below the store marker and all other eligibility facts. Only an authenticated owner can then attest `recovery_unresolved`. The upgraded-store case proves an interrupted apply, leaving this distinct path untested here. |
| `release-refused` · 3 | `final-commit-release-{control,empty,mismatch}` (F124–221). Malformed fixture release, pending, intent and `unprovable_apply`. Test asserts no approval or apply. | Pending excludes owner close. Coven must demonstrate ordinary recovery with proof of the outcome, or identify a supported transition to a held interrupted apply before attestation. A later terminal is unobserved. |
| `duplicate-opening` · 2 | `post-marker-duplicate-opening` (L1446) and `restore-refuse-duplicate` (L1923). Two opening rows per proposal. | Integrity incident. Neither automatic settlement nor owner attestation can cure conflicting history. Preserve evidence for Coven investigation. No supported terminal on this history. |
| `invalid-intent` · 3 | `audit-lifecycle-unprovable-intent` (L422), `quarantined-apply-intent` (L1725) and `restore-refuse-intent` (L1923). Injected intent lacks valid detail. | The malformed row blocks automatic and owner close. Investigate under the audit history rules. No valid terminal or supported correction demonstrated. |
| `investigate-claim` · 4 | `audit-lifecycle-{expired-claim-name,malformed-claim}` (L404–409), `quarantined-malformed-claim` (L1751) and `restore-refuse-applying` (L1923). Expired-looking name, unreadable claim or literal applying text. | Claim recovery must establish state. A name or text fragment proves no live decision or applying sidecar. Ambiguity blocks restore and settlement. No supported resolution on the retained facts. |
| `retry-inventory` · 2 | `quarantine-inventory-overflow-liveness` (L1764) and `restore-refuse-inventory` (L1923). Bounded inventory overflow or unknown entry. The separate live proposal settles in the former. | Obtain a complete unambiguous inventory before retrying recovery or owner restore. Require the resulting proposal's own typed close. No retry to settlement shown. |
| `resolve-reservation` · 1 | `restore-refuse-reservation` (L1923). Injected approval reservation. | Coven must reconcile the reservation through its decision lifecycle before revalidation. No supported release or terminal established by this fixture. |
| `marker-review` · 1 | `restore-refuse-pre-marker` (L1923). Marker removed before restart, damaged artifact and replay retained. | Investigate durability provenance. Post-marker recovery lacks proof and pre-marker owner close requires clean absence. Neither can be inferred here. |
| `missing-binding` · 1 | `quarantined-intact-unbound` (L1756). Intact quarantined bytes without the bound record. | `bound_replay_document` cannot reprove authority. Investigate the missing binding. No tested recovery or permission to rebuild it from the body. |

## Decision requested from Val

Should a **proven mismatched copy in a post-marker, audit-only history** qualify as unproducible evidence after the original deadline, or remain held for integrity investigation? If held, which supported process resolves it? [Coven #1899](https://github.com/OpenCoven/coven/issues/1899) and [#2169](https://github.com/OpenCoven/coven/issues/2169) address adjacent shapes. The latter concerns a valid copy and changed live evidence.

At L1043, `lost_window_never_uses_elapsed_time_as_write_authority` opens by owner IPC, stops its daemon, removes pending, proves the saved envelope matches the submission and appends one ASCII space. The JSON remains parseable. Review must return 404. At +7200 seconds the fixture restarts twice and ticks twice per restart. Each retained census shows `orphaned_opening`, no artifacts, the same mismatched replay digest, an unchanged target and no intent, apply or terminal. The injected byte, intermediate responses and exact tick sequence are source assertions. The last tick, restart snapshots, process lifecycle and row bindings are retained evidence.

`missing_windows` can select the proposal but `restore_one` needs a usable bound document. `audit_only_candidates` needs an absent copy. `damaged_artifacts_locked` needs damaged filesystem evidence. Owner restore cannot publish mismatched bytes. Owner close has neither interrupted apply nor eligible pre-marker history. Ordinary supersession lacks a visible pending revision. More elapsed time supplies none of these facts.

My recommendation for review is to consider the existing `revalidation_failed` outcome only if Val explicitly treats a provable mismatch as no producible copy in this narrow case. Require one proven, due post-marker pair, a uniquely associated readable mismatched copy, complete empty inventory and no competing reservation, claim, restore, intent, apply or terminal. Recheck under the daemon lock and transaction. Decide forensic retention before terminal cleanup. Keep indeterminate reads, ambiguous associations and contradictory histories held. No rule changes here.

Coven should first add a failing eventual-outcome assertion to that supported-daemon test, retain the no-write controls and prove the chosen resolution exactly once through repeated recovery after the production change. Keep absent, matching, damaged, transient and contradictory controls. Threads should then review the new source and rerun the evidence comparison. No database edit, new reason or widened owner authority is proposed.

## Before and after verification

Raw replay finds openings, terminal reasons, ordering, submission hash binding and basic intent and close contracts. It cannot explain whether a zero is expected or substantiate the steps around a restoration. It produced byte-identical JSON before and after the change for all six Threads archives. Two independent passes of the companion on the three current ZIPs produced identical JSON.

The [history checks](../../scripts/lib/daemon-recovery-history.mjs) and [capture checks](../../scripts/lib/daemon-recovery-captures.mjs) compare the reviewed outcomes, including the following per platform.

- Ten single `proposal-restore` receipts bind the owner, rationale, opening evidence and submitted envelope. L1831 restores two windows, vetoes them and refuses a later restore. L2002 exercises both artifact types before and after receipt commit and during a race. Recovery publishes, holds and only later closes all six on deliberate divergence. L2111 supersedes two overdue restorations and vetoes the replacements. Restoration contributes zero terminals.
- L1923 supplies eleven blocked 409s with the expected reasons and no write, receipt or terminal. These are separate from retries after veto. The test asserts audit equality across refusal. Only the refused state is independently retained there.
- The six supersessions bind distinct proposals, owner, revision shape, order and separate outcomes. A retained revision digest cannot by itself reconstruct the original request bytes. Three interrupted-apply closes bind the owner request digest, intent, evidence, marker and repeat replies. The live requests race, so either arrival order is valid if exactly one is idempotent. The upgrade retry is ordered. All three outcomes mean the write may have happened.

The [history and capture tests](../../scripts/tests/daemon-recovery.test.mjs) and [source tests](../../scripts/tests/daemon-recovery-source.test.mjs) use synthetic rows. In a separate synthetic comparison of reindexed Linux copies, the CLI detected a dropped receipt, changed refusal, broken interrupted restore, missing owner-close corroboration, broken supersession and stale restart census. A renamed case with divergent source was unclassified. Invalid JUnit, attempt and index controls were refused. Original ZIPs were retained separately.

The tool cannot establish live authentication, reconstruct omitted Ward or target bytes, prove a physical power loss, or infer a future terminal. It writes no runtime or audit state. No real declarations, profiles, logs or archives are committed. Roll back by reverting the tooling, tests and documentation together. Runtime contracts, schema, pins and frozen semantics are unchanged.
