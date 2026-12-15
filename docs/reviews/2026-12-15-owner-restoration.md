# Owner restoration and retained audit evidence

**December 15, 2026 · Engineering assessment for [#91](https://github.com/OpenCoven/coven-threads/issues/91).** Criterion 4 remains open. The daemon can now settle some damaged windows on main. [Draft #2044](https://github.com/OpenCoven/coven/pull/2044) adds a path back to pending for a matching replay and captures four previously missing audit histories. A successful refusal can leave a real obligation open. None of the four captures supplies a close.

## What can close a window

[Val’s decision](https://github.com/OpenCoven/coven-threads/issues/13#issuecomment-7276211955), [RFC-0001 §5](https://github.com/OpenCoven/familiar-contract/blob/bcaa5df8636d25ea334bf0c376ca890194c3cb2f/rfcs/RFC-0001-familiar-contract.md) and [Phase 5 approval semantics](../../specs/PHASE-5-APPROVAL-SEMANTICS.md) govern this review. Threads defines typed close records. Coven owns authenticated intake, scheduling, pending files and the single SQLite audit store.

| Observation | Permitted next step |
| --- | --- |
| Eligible damaged window past deadline | [#1988](https://github.com/OpenCoven/coven/pull/1988) landed at `09073fac8bd2c9f31289c18293cf124ebdf9fcab`. Proven divergence permits `evidence_diverged`. Proven inability to produce evidence can support `revalidation_failed`. Retry a transient read. |
| Quarantined or untrusted artifacts with matching replay | The [draft route](https://github.com/OpenCoven/coven/blob/e67b93526d27e2bcb8fe867100784d5a9557d47f/crates/coven-cli/src/api/window_recovery/owner_restore.rs) requires authenticated owner IPC, a rationale, a unique post-marker receipt pair, a complete census, bound envelope and fresh validation. Restore preserves the original deadline and quarantine. |
| Publication interrupted | The transaction commits a `proposal-restore` verdict and interrupted visibility before no-clobber publication under the store lock. Inspect the census and pending state. A retry must revalidate and match the prior receipt. An existing publication blocks another. |
| Visibility interrupted | The owner can veto in time. Matching replay after expiry stays held. Fresh intake after the deadline and explicit owner supersession close only the original. The replacement retains a distinct submission, opening, full veto period and final Gate 4. |
| Uncertain effects | Preserve intent and observed bytes. Only an eligible authenticated owner attestation can supply `recovery_unresolved`. The target may have been written. Contradictory receipts require investigation. |

## Audit comparison

The [release record](../phase-5-readiness.md) remains tied to its Linux archive. The macOS runs use the local Cargo override of Threads `5a4f2321419b079ce97f822b7ed3bf97d7b25017`, tree `13f8a98c16d2b47874b4abc966ab01067bb21747`. Compare histories by scenario and opening order within each run. The last column counts journeys with an opening visible but no retained audit rows, outside the other counts.

| Coven source | Platform | Journeys | One typed close | Open | Gaps |
| --- | --- | ---: | ---: | ---: | ---: |
| [Release pin f2cba788](https://github.com/OpenCoven/coven-threads/actions/runs/48971748278) | Linux | 159 | 65 | 14 | 4 |
| [Earlier test merge a090955d](https://github.com/OpenCoven/coven/actions/runs/49064441968) | Windows | 157 | 76 | 29 | 4 |
| Draft 916d2be5 | macOS | 191 | 77 | 30 | 4 |
| Capture correction 32d5fd45 | macOS | 191 | 77 | 34 | 0 |
| Signed head e67b9352, serial retry | macOS | 191 | 77 | 34 | 0 |
| Local merge 4474b4db | macOS | 191 | 77 | 34 | 0 |

The correction retained 18 additional rows. Three failed release controls retained apply intents and unchanged target digests. The lost-reply retry retained the original visibility hold and one distinct replacement submission before its opening. The [capture helper](https://github.com/OpenCoven/coven/blob/e67b93526d27e2bcb8fe867100784d5a9557d47f/crates/coven-cli/tests/threads_e2e.rs) exports after the refusal or retry, before fixture shutdown. No extra tick advances a deadline.

The signed integration `e67b93526d27e2bcb8fe867100784d5a9557d47f`, tree `ea39b857494a4129d0428ec5b34b61c5ab4b4c92`, joins the capture correction to Coven `5395c14bd916d0158fd56b9af6e3ae2f007fe215`. Its first macOS run passed 164 of 167 end-to-end tests. Three daemon health timeouts interrupted live policy, identity bytes and roster metadata tests. The four capture checks and 15 owner cases matched their expected outcomes in the partial evidence. The remaining suites did not run on this attempt.

The clean committed head passed `bash scripts/dev-verify.sh --full --range 5395c14bd916d0158fd56b9af6e3ae2f007fe215...HEAD`. The separate override retry and local merge each passed 167 end-to-end, 45 identity, 39 protected intake and 34 terminal recovery tests. All 191 manifests matched JUnit in each run. The 158 released macOS journeys gained 11 settlement, 15 owner and seven final-commit cases. This comparison leaves the required inventory and compatibility pin unchanged.

Both [offline replays](../testing/daemon-evidence-replay.md) showed 17 applied, 27 evidence-diverged, 18 revalidation-failed, seven vetoed, five superseded and three owner-attested unresolved closes. No history had multiple closes, a broken hash binding or an apply without intent. Six restored originals and one replacement each reached one typed close. Nine restore refusals preserved the absence of a restore verdict. In the inventory overflow test, the unrelated proposal still applied.

The [hosted gate](https://github.com/OpenCoven/coven/actions/runs/49610190429/job/152790186363) passed. The [Linux job](https://github.com/OpenCoven/coven/actions/runs/49610190429/job/152777174414) checked out `bd30918821f3b3d44bb6d6654d2f942609dfa5bb`, combining main `288375361f6b971e6690cb2d4ff9f992db6ffb1f` with the signed head. Its tree `1145c1865759ae6700c2b8c444d487d9d0baaa35` matches local merge `4474b4db00e2ed6536a1b8eae3e5476b75f847b8`. Linux passed 250 selected feature tests and 168, 45, 39 and 34 daemon tests. The additional end-to-end case covers a non-UTF-8 destination. Linux supplied no retained audit archive. Hosted macOS and Windows daemon jobs were skipped. The older Windows row cannot qualify the integrated draft.

## Open histories

Each row below assigns one primary disposition. The two deliberate duplicate-opening fixtures each count as one affected proposal. Counting a fixture endpoint describes where the test stopped and grants no exemption from the terminal rule.

| Count | Disposition | Evidence and follow-up |
| ---: | --- | --- |
| 14 | Integrity investigation | Six ambiguous claim or reservation cases, three injected intents, two duplicate openings and three broken or absent replay bindings. Preserve the contradictions. |
| 8 | Owner recovery | One pre-marker orphan needs eligibility review. Three damaged proposals need verified restoration. Four visibility holds need fresh intake or reconciliation of an existing replacement. |
| 5 | Intentional fixture endpoint | Three release refusals and two restore refusals for divergence or missing evidence. Preserve the intent in the release cases. Recheck settlement eligibility at the actual deadline in the refusal cases. |
| 4 | Evidence limitation | Two incomplete inventories, one transient read and one removed durability marker. Establish the missing evidence before deciding. |
| 2 | Unknown write outcome | Lost claim with a partial target and interrupted apply with missing Ward. Check owner-attestation eligibility. |
| 1 | Pending eligible work | The second opening in `restored-replacement-predates-deadline` has its own clock. It cannot justify closing the first. |

## Remaining dependencies

1. Review the [daemon recovery design](https://github.com/OpenCoven/coven/blob/e67b93526d27e2bcb8fe867100784d5a9557d47f/docs/design/threads-terminal-recovery.md), publication interruption cases and [replay](../testing/daemon-evidence-replay.md). Val retains draft readiness and protected delivery. Recheck the exact merge group on Windows.
2. In parallel, qualify [Windows folder identity](https://github.com/OpenCoven/coven/pull/2038) and [Host exclusions](https://github.com/OpenCoven/coven-host/pull/42). Verify [Castle](https://github.com/OpenCoven/coven/issues/1901) after integration on Linux, macOS and Windows. Include a workspace added after binding and peer attempts to write each protected name.
3. The [Cave run](https://github.com/OpenCoven/coven-cave/actions/runs/49438741554) at `174a5986` uses [older pins](https://github.com/OpenCoven/coven-cave/blob/174a59865616831e5b6688a7a3f89f8b42068463/tests/threads-live-daemon/compatibility.json). Its [helper](https://github.com/OpenCoven/coven-cave/blob/174a59865616831e5b6688a7a3f89f8b42068463/tests/threads-live-daemon/authority.journey.ts#L28) counts three terminal events. Include the fourth event and verify [unknown-outcome wording](https://github.com/OpenCoven/coven-cave/issues/6723) before relying on a new live observation.
4. Follow the [requalification runbook](../testing/requalification-runbook.md) for source windows, selection, platform evidence and live Cave veto receipts. Rebuild all eight criteria. Val alone decides [coherence](https://github.com/OpenCoven/coven-threads/issues/13) and then [scoped freeze or reaffirmation](https://github.com/OpenCoven/coven-threads/issues/14).
