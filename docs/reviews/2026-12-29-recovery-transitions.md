# Comparing the two #2169 recovery exits

2026-12-29 · [Threads #91](https://github.com/OpenCoven/coven-threads/issues/91) · [#31](https://github.com/OpenCoven/coven-threads/issues/31) · [Coven #2169](https://github.com/OpenCoven/coven/issues/2169) · [PR #2307](https://github.com/OpenCoven/coven/pull/2307)

**The candidate closes two demonstrated gaps. Criterion 4 remains open.** One existing scenario changes from held to rejected. A new scenario demonstrates the second exit after an interrupted restore. The original before-deadline refusal remains a refusal. It contributes no terminal.

## Sources and evidence

The [December 20 decision](https://github.com/OpenCoven/coven/issues/2169#issuecomment-7893962164) covers a valid bound replay copy and definitive divergence after the deadline. The experiment used the committed Threads dependency `5a4f2321419b079ce97f822b7ed3bf97d7b25017`, Host `ce25a672f825099050985a05f815333c55c93cdf` and LF Cargo.lock SHA-256 `ea5152c3e4363b280a37f09600e3dfbbd5a9f1c831403a5960719147cb9b83b1`. The [reviewed profiles](../../scripts/lib/daemon-transitions.mjs) include the trees, all pinned scenario source digests and the one lifecycle fixture change.

| Role | Coven commit | Tree |
| --- | --- | --- |
| Required pin | `36ca01e9d428585f371782d4c00d48aebb5c6624` | `9cb775080f770235bdd5f96d1922aadcb2b8aa40` |
| PR base | `31af0f7105395466d2b50821bc0da99794f8e43a` | `20fbda457f71911e41bb9e7d509f442fa72665e8` |
| PR candidate | `3b86e014b447ed615bc728d3bced9889d7682ad7` | `b82ef794713f28f53e00ef3d9531f07ca3323558` |
| Protected main at inspection | `33fbded518c544c35ec2679432f5ed7a2c7a946b` | `fd2430204bcf304f728d4e0e68357c5deb11c3e3` |

Replaying the [original dispatch](2026-12-28-recovery-evidence.md) reproduced all three raw and reviewed reports byte for byte. Across 565 journeys, 352 observed windows yielded 245 single terminals, 107 without a terminal, six repeated openings and 30 restore receipts. Of those journeys, 261 lacked audit rows and 33 exercised restoration refusal. No window had multiple terminals. Those archives exercise a checkout override. Keep their results separate from the committed-source comparisons below.

| Committed macOS evidence | Journeys | Without rows | Windows | Single terminal | Open | Restore receipts | Refusals |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Required pin | 197 | 95 | 118 | 82 | 36 | 10 | 11 |
| Candidate | 198 | 95 | 119 | 84 | 35 | 11 | 11 |

The [candidate fixtures](https://github.com/OpenCoven/coven/blob/3b86e014b447ed615bc728d3bced9889d7682ad7/crates/coven-cli/tests/support/threads_audit_lifecycle_cases.rs) passed both targeted assertions in a fresh build. Four targets passed 168, 45, 39 and 34 tests. Nine separately filtered recovery library tests passed. The full local run began below the macOS load threshold and host load rose during execution. Treat these as engineering observations.

Windows committed-source archives [17501216478](https://github.com/OpenCoven/coven/actions/runs/50943892559/artifacts/17501216478) and [17503434756](https://github.com/OpenCoven/coven/actions/runs/50949687018/artifacts/17503434756) cover the base. [18108768340](https://github.com/OpenCoven/coven/actions/runs/52432570234/artifacts/18108768340) and [18106298772](https://github.com/OpenCoven/coven/actions/runs/52429275749/artifacts/18106298772) cover the inspected main. Each retained 170 journeys, 70 without rows, 116 windows, 81 single terminals, 35 open windows, two repeated openings, ten receipts and eleven refusals. The job producing 17503434756 was cancelled. No four-target executable receipts were retained there. The [candidate run](https://github.com/OpenCoven/coven/actions/runs/51036059153) passed its Linux Threads job and skipped Windows and macOS. It retained no Threads journey archive. There is no candidate Windows or Linux journey proof here.

## How to challenge the result

Use the [collection and comparison procedure](../testing/recovery-comparison.md) on clean committed-source checkouts. For the red control, export the diff from base to head for only `crates/coven-cli/tests/support/threads_audit_lifecycle_cases.rs` and apply it to a disposable base copy. Use separate fresh target directories and synthetic evidence roots. Run the following on that copy and on the untouched candidate.

```sh
cargo test --locked --offline --no-fail-fast -p coven-cli --features threads-test-clock \
  --test threads_e2e -- --nocapture untrusted_window_with_diverged_replay interrupted_restore_of_an_untrusted_window
```

The base failed both assertions with one opening and no terminal. A second test-only probe on the base required holds instead and verified both across restart. The first candidate attempt reused the base executable from a shared target directory and was excluded. A distinct clean rebuild demonstrated the change. Test-only copies never qualify as clean producer profiles.

- The old `untrusted-with-copy-held` becomes `untrusted-diverged`. After genuine intake, the fixture damages the pending item while stopped, retains the valid copy and appends a space to the protected target. The deadline and both restarts show one `evidence_diverged` rejection with negative replay verdict, the same damaged bytes, no retained copy, no intent and no proposal write.
- The added `restore-untrusted-interrupt-diverged` kills the daemon after receipt commit before publication. The restore retry sees divergence at 3,599 seconds. Receipt 3 survives. Ticks at 7,200 seconds and after restart show terminal 4 once, with the same no-write outcome. The test asserts the refusal. Later ticks overwrite the final HTTP capture.
- The retained `restore-refuse-untrusted-diverged` still stops before settlement. Its reviewed next step changes to deadline revalidation. A matching replay remains held for the owner. Unit coverage of matching and indeterminate evidence does not itself prove a daemon restart.

## Supplemental test-only probes

Six additional macOS probes used the head's real daemon with temporary test-only changes. Their source and results are separate from the accepted scenario inventory. They ran under elevated load. With a simulated pre-marker upgrade and separately with an applying sidecar in quarantine without an audit intent, owner IPC produced exactly one `recovery_unresolved`. A repeat after restart returned the same ID with no target change. The archived holds still count as open.

After a successful restore, losing all remaining artifacts and replay left one receipt and two refusals across restart. Losing only the published file allowed a second publication under the original receipt. A synthetic unrelated temporary file kept an otherwise diverged damaged window open. Removal of the injected fixture file allowed settlement. This experiment did not interrupt an actual filesystem operation.

A full ledger produced HTTP 500 `internal_error` on owner restore. The [API reference](https://github.com/OpenCoven/coven/blob/3b86e014b447ed615bc728d3bced9889d7682ad7/docs/reference/api.md#L424-L431) specifies 507 `ward_audit_capacity_exceeded`. The probe used the capacity contraction from Coven's own tests after genuine intake and synthetic damage. The response differed from the contract, while audit rows stayed unchanged, visibility remained uninterrupted and no pending file was published. Coven owns the response mapping and retry regression.

## Remaining limits

[Discovery and settlement](https://github.com/OpenCoven/coven/blob/3b86e014b447ed615bc728d3bced9889d7682ad7/crates/coven-cli/src/api/window_recovery.rs) repeat the decision inside the durable transaction. The experiment does not isolate a race between those passes. [Owner restore](https://github.com/OpenCoven/coven/blob/3b86e014b447ed615bc728d3bced9889d7682ad7/crates/coven-cli/src/api/window_recovery/owner_restore.rs) checks the receipt and rationale. A subsequent publication after renewed damage can reuse that receipt. Val should specify whether it attests one authorization or each publication.

The [wrong-replay-bytes question](2026-12-28-recovery-evidence.md) remains. With no files, one readable mismatched replay blob blocks the absence path but cannot restore. Total loss of both files and replay after a receipt also falls outside the ordinary absence path. Ask Val separately whether either can ever use the existing failure-only close and how forensic evidence must survive. Keep contradictory histories, uncertain inventory, live claims and interrupted applies distinct. The [route matrix](../testing/recovery-comparison.md#lifecycle-matrix) gives the next evidence required.

No runtime change, new authority, schema migration, compatibility pin change or policy decision follows from this analysis. Roll back the comparison by reverting the Threads tooling and guide change while preserving the evidence. [Formal requalification](../testing/requalification-runbook.md) still requires a common selected producer, writer-boundary evidence, reliability clearance and Val's review.
