# Phases

**January 2, 2027 · Threads 0.4.0.** [PR #176](https://github.com/OpenCoven/coven-threads/pull/176) landed as [`8107232e`](https://github.com/OpenCoven/coven-threads/commit/8107232e1970860007523671663f456f4fd41daa), tagged `v0.4.0`. The pinned daemon at Coven `91777baf` uses the same library source via `78318f9c`. Three automation-authority results are stricter: a rejected or degraded decision grants nothing, a revocation that has no run or a completed one accepts a single disposition, and a rejection or expiry before approval must name its request's run. The audit schema stays `current_v030`. **Phase 5 remains active**, and this release closes none of its criteria. The [eight-criterion assessment](phase-5-readiness.md) was made at 0.3.0. It separates release evidence from the [earlier pin replay](reviews/2026-12-11-t-main-pin-addendum.md) and [candidate rehearsal](reviews/2026-12-10-requalification-rehearsal.md). Writer coverage, recovery and live Cave evidence remain open before Val’s coherence and freeze decisions.

**December 12, 2026 · Threads 0.3.0.** [PR #148](https://github.com/OpenCoven/coven-threads/pull/148) landed as [`5a4f2321`](https://github.com/OpenCoven/coven-threads/commit/5a4f2321419b079ce97f822b7ed3bf97d7b25017), tagged `v0.3.0`. The pinned daemon at Coven `f2cba788` uses the same core via `9484d5b6`. An authenticated owner can now close an eligible window with an unknown outcome when the target may have been written. **Phase 5 remains active.** The [eight-criterion assessment](phase-5-readiness.md) separates release evidence from the [earlier pin replay](reviews/2026-12-11-t-main-pin-addendum.md) and [candidate rehearsal](reviews/2026-12-10-requalification-rehearsal.md). Writer coverage, recovery and live Cave evidence remain open before Val’s coherence and freeze decisions.

**December 11 checkpoint.** Phases 0–4 remain frozen. Phase 5 remains active, with Val's coherence and freeze decisions deferred. The [current decision](#current-decision) records the outstanding evidence, and [the delivery strategy](strategy.md#work-remaining-for-phase-5) lists the work needed to return it to Val.

**November 28, 2026.** Phases 0–4 remain frozen. Val deferred Phase 5 on November 26–27. Seven coherence criteria have acceptances limited to specific revisions. Audit completeness remains unresolved, and all eight criteria need evidence on one common set of revisions before Val can reconsider coherence and then freeze. [Coherence decision](https://github.com/OpenCoven/coven-threads/issues/13#issuecomment-7207324591) · [Freeze decision](https://github.com/OpenCoven/coven-threads/issues/14#issuecomment-7214040820) · [Delivery plan](strategy.md#work-remaining-for-phase-5)

**Additive observation, 2027-01-02, 0.4.0 repin:** the required `Pinned daemon compatibility` gate moves from Coven `36ca01e9` (core `5a4f2321`, v0.3.0) to protected-main Coven `91777baf` ([coven#2362](https://github.com/OpenCoven/coven/pull/2362), core `78318f9c`, the 0.4.0 commit of [#176](https://github.com/OpenCoven/coven-threads/pull/176)). The native journey inventory grows to 201 / 228 / 229 for Windows / macOS / Linux: 32 new common journeys from [coven#2348](https://github.com/OpenCoven/coven/pull/2348) and [coven#2358](https://github.com/OpenCoven/coven/pull/2358), with `untrusted-with-copy-held` replaced by `untrusted-diverged`. The [reviewed recovery comparison](testing/daemon-evidence-replay.md#review-recovery-evidence-at-the-36ca01e9-pin) stays bound to the `36ca01e9` inventory; the new journeys have no recovery review yet. This is evidence plumbing, not a decision: no criterion, acceptance or freeze changes, and the #111 collector must declare a fresh window at the new source.

**Additive observation, 2026-12-18, settlement and restore repin:** the required `Pinned daemon compatibility` gate moves from Coven `f2cba788` (core `9484d5b6`) to protected-main Coven `36ca01e9` (core `5a4f2321`, the released Threads v0.3.0), which contains deadline settlement ([coven#1988](https://github.com/OpenCoven/coven/pull/1988)) and owner restore ([coven#2044](https://github.com/OpenCoven/coven/pull/2044)). The native journey inventory grows to 170 / 197 / 198 for Windows / macOS / Linux: 38 new common final-commit human-review, quarantined-window and owner-restore journeys, and one Unix-only transient-read journey. This is evidence plumbing, not a decision: no criterion, acceptance or freeze changes, and the #111 collector must declare a fresh window at the new source.

**Additive observation, 2026-12-11, 0.3.0 repin:** step A2 of the #144 decision moves the required `Pinned daemon compatibility` gate from Coven `a88b603d` (core `7b5a9e68`) to protected-main Coven `f2cba788` (OpenCoven/coven#1951, core `9484d5b6`), and the native journey inventory grows to 132 / 158 / 159 for Windows / macOS / Linux (sixteen new common audit-lifecycle and restored-window journeys and one Unix-only transient-read journey). This is evidence plumbing, not a decision: no criterion, acceptance or freeze changes, and the #111 collector must declare a fresh window at the new source.

**Additive observation, 2026-12-10, repin:** the required `Pinned daemon compatibility` gate moves from Coven `226bfcc8` (core `0021fd26`) to protected-main Coven `a88b603d` (core `7b5a9e68`), after the Rust 1.99.1 consumer-toolchain move, and the native journey inventory grows to 116 / 141 / 142 for Windows / macOS / Linux. This is evidence plumbing, not a decision: no criterion, acceptance or freeze changes, criterion 4 remains unmet at this tuple, and the #111 collector must declare a fresh window at the new source. Historical statements at `226bfcc8` below are unchanged.

**Additive observation, 2026-11-16:** the [source addendum](reviews/2026-11-16-coherence-addendum.md) records the #123 batch delivery on Threads main, Coven #1652's single-transaction direct Ward evidence, #1665's behavior-preserving decision-origin move and #1674's launch-folder reaper, with Coven v0.5.0 excluding all three. The required daemon pin, all eight human criteria, four accepted dossiers and the native source hold are unchanged, and Cave was not refreshed. Val's coherence and subsequent freeze decisions remain outstanding.

**Additive observation, 2026-11-08, after delivery:** the [approval-tier load supplement](reviews/2026-11-08-approval-tier-load-supplement.md) records authorized #120 delivery, the subsequent native-source handoff, 17 supplemental macOS probes and the proposed permanent daemon regressions in Coven #1695. The initial allocation blocker was resolved; local workspace and current-pair daemon proof now exist, with original failures and source limits retained. Hosted verification, review and delivery remain separate, criterion-4/6 qualifications persist, and no fully qualified coherence prerequisite is transferred to the later freeze gate.

**Additive observation, 2026-11-08:** the [source and release addendum](reviews/2026-11-08-coherence-addendum.md) records Cave v0.5.20, later lifecycle/probe source changes with unchanged producer pins, and Coven's macOS CI routing change. Earlier execution and acceptance limits, all eight human criteria, four accepted dossiers and the approved native source hold remain explicit. Val's coherence and subsequent freeze decisions remain outstanding.

**Additive observation, 2026-11-06:** the [coherence evidence addendum](reviews/2026-11-06-coherence-addendum.md) records the later Coven #1643/#1622 durability repairs, current source/release limits, older-pin native pilot and prospective reliability window. It preserves the immutable October handoff and all eight unselected human criterion dispositions. Val's coherence and subsequent freeze/reaffirmation decisions remain outstanding.

**October 28 checkpoint.** Phases 0–4 remain frozen and Phase 5 remains active. The four accepted September root dossiers retain their recorded scope. Coven #1305 repaired the Set B durability defect on main; the latest published Coven v0.4.10 predates that repair. Cave #5256/#6187 delivered the qualified 30-day window at its older producer pin. Current-head execution, inspected deployment and Val’s #13 → #14 decisions remain separate. The [October eight-item packet](reviews/2026-10-28-current-coherence.md) records full source tuples, receipts, unknowns and residuals. Earlier dated checkpoints below are historical evidence.

> This page separates design approval, merged implementation, release provenance, and end-to-end proof. `[FROZEN]` means design complete and change-controlled; `[MERGED]` means present on downstream `main`; `[IN RELEASE TAG]` means included in a published release's source revision, not a claim about any running installation; `[ENGINEERING FROZEN]` means implementation complete at the recorded checkpoint. `[ACTIVE]`, `[BLOCKED]`, and `[NOT STARTED]` describe remaining work.
>
> **As of 2026-10-01 (UTC): phases 0–4 remain frozen, and Phase 5 remains active.** All four root engineering blockers are closed at accepted daemon `226bfcc8`; Val closed OpenCoven/coven#886 on 2026-09-17 after the 2026-09-15 read-only census of the maintainer workstation profile, the only inspected deployed profile, found zero opened windows ([maintainer decisions](reviews/2026-09-17-maintainer-decisions.md)). The native follow-ups OpenCoven/coven#1047, #1050, and #1051 closed by 2026-09-20: #1050 on a merged fix, #1051 on a measured bounded repair (OpenCoven/coven#1132) followed by three green `main` runs, and #1047 on no-recurrence evidence with no measured repair. Live Cave acceptance (OpenCoven/coven-cave#5256) has nine verified scheduled days of its 30-day window ([status reconciliation](reviews/2026-10-01-status-reconciliation.md)). The four-target current-Threads compatibility lane is required. Neither engineering acceptance nor policy adoption supplies either human coherence/freeze decision.

Read the [engineering acceptance handoff](reviews/2026-09-13-engineering-acceptance.md)
for current sources, results, and operator work, the [delivery strategy](strategy.md)
for the order of work, and the
[boundary remediation packet](reviews/2026-09-12-boundary-proof-remediation.md)
for the September 12 source-specific evidence matrix. The earlier
[2026-09-12 handoff integration review](reviews/2026-09-12-handoff-integration-review.md) and
[2026-09-11 readiness review](reviews/2026-09-11-landscape-and-readiness.md)
retain the original findings. This page preserves historical evidence with its
original dates; a later observation does not transfer acceptance between heads.

## Current decision

Prepare evidence for all eight coherence criteria at one reviewed Coven, Threads, and Cave tuple. Val's November 30 design decision scopes criterion 3 to include Castle sync, retains exactly one typed close for every opened veto window under criterion 4, and calls for a Cave dispatch at the chosen producer for criterion 6. Prior acceptances remain bound to the revisions recorded on #13. The four September engineering dossiers retain their original scope. [Coherence decisions](https://github.com/OpenCoven/coven-threads/issues/13#issuecomment-7276211955) · [Freeze deferral](https://github.com/OpenCoven/coven-threads/issues/14#issuecomment-7214040820) · [Evidence work](https://github.com/OpenCoven/coven-threads/issues/91)

| Evidence surface | December 12 source and scope |
| --- | --- |
| Required pinned compatibility | [Manifest](../e2e/compatibility.toml) selects Coven `91777baf244f41028c58e661c1ebe1eee71d156d`, whose committed Threads dependency is the 0.4.0 commit `78318f9c32ce401535d634879363831db088ea10`. The required check builds the tested Threads checkout through a Cargo override. It passed on Linux in its first push run on Threads `main` at the 0.4.0 merge, `8107232e1970860007523671663f456f4fd41daa` ([run 53346708991](https://github.com/OpenCoven/coven-threads/actions/runs/53346708991)). The previous pin, Coven `36ca01e9d428585f371782d4c00d48aebb5c6624` with the released v0.3.0 commit `5a4f2321419b079ce97f822b7ed3bf97d7b25017`, passed on Linux in its first push run on Threads `main`, `e5ac062f6a53b59b229bc9e47a4b1a20c97c417d` ([run 52374709473](https://github.com/OpenCoven/coven-threads/actions/runs/52374709473)). The pin before that, Coven `f2cba7883c60269a986da37e01cbe8a2b6dda577` with core `9484d5b65e1fbac695c293858e10635521fe819f`, passed on Linux in its first push run on Threads `main` at the 0.3.0 merge, `5a4f2321419b079ce97f822b7ed3bf97d7b25017` ([run 48971748278](https://github.com/OpenCoven/coven-threads/actions/runs/48971748278)). The pin before that one, Coven `a88b603d94439877b3c6df14ac46b17c2a6ac90e` with core `7b5a9e688bff46bf9093e6065820921d119c4747`, passed its first push run on Threads `256fa62f786b95001f6fbfa3fa6bd5ebb5191063` ([run 48534360162](https://github.com/OpenCoven/coven-threads/actions/runs/48534360162)). |
| Advisory latest-main canary | [Run 48669273919](https://github.com/OpenCoven/coven-threads/actions/runs/48669273919) selected Coven `f2cba788` with Threads `256fa62f`. Cargo failed to activate the 0.2.0 checkout override against the consumer’s 0.3.0 dependency, so the run stopped before launching daemon tests. This failure predates the 0.3.0 merge. The required pin has its own result above. |
| Scheduled native run | Through December 16, five consecutive scheduled runs at an earlier pin, Coven `f2cba788`, each passed on Linux, macOS and Windows on the first attempt: [49039870196](https://github.com/OpenCoven/coven-threads/actions/runs/49039870196) (Threads `38e74427`), [49177252420](https://github.com/OpenCoven/coven-threads/actions/runs/49177252420) (Threads `f4e96506`), and [49460243202](https://github.com/OpenCoven/coven-threads/actions/runs/49460243202), [49708288812](https://github.com/OpenCoven/coven-threads/actions/runs/49708288812) and [49871661789](https://github.com/OpenCoven/coven-threads/actions/runs/49871661789) (Threads `bc4260af`). The [evidence replay guide](testing/daemon-evidence-replay.md#a-known-result) records replay of run 49039870196. Two earlier runs, [48684225707](https://github.com/OpenCoven/coven-threads/actions/runs/48684225707) (Threads `256fa62f`) and [48908727872](https://github.com/OpenCoven/coven-threads/actions/runs/48908727872) (Threads `07b5aaba`), passed the same way at the pin before that, Coven `a88b603d`, and provide no evidence for `f2cba788`. At Coven `36ca01e9`, the previous pin, the scheduled runs from December 29 to January 2 each passed on the first attempt: [52558254589](https://github.com/OpenCoven/coven-threads/actions/runs/52558254589), [52782198978](https://github.com/OpenCoven/coven-threads/actions/runs/52782198978) and [52993525612](https://github.com/OpenCoven/coven-threads/actions/runs/52993525612) (Threads `e5ac062f`), [53163419597](https://github.com/OpenCoven/coven-threads/actions/runs/53163419597) (Threads `0d0e7dcf`) and [53313234589](https://github.com/OpenCoven/coven-threads/actions/runs/53313234589) (Threads `4a3186ed`). No scheduled run has used the current pin, Coven `91777baf`, yet. Each run is one scheduled opportunity per OS; these passes are not a reliability measurement. The [T-MAIN pin addendum](reviews/2026-12-11-t-main-pin-addendum.md) records replay of run 48684225707. The designated [#111 collector](https://github.com/OpenCoven/coven-threads/issues/111) owns the separate prospective reliability ledger. |
| Coven main and Threads 0.4.0 | [Coven #2362](https://github.com/OpenCoven/coven/pull/2362) merged as `91777baf244f41028c58e661c1ebe1eee71d156d`, pinning Threads `78318f9c32ce401535d634879363831db088ea10`. Tag `v0.4.0` carries the same library source. `ward_audit` stays `current_v030`, with no migration. [Coven #2361](https://github.com/OpenCoven/coven/issues/2361) tracks moving that pin to the tagged commit. The 32 scenarios added at this Coven commit have no recovery review yet ([#180](https://github.com/OpenCoven/coven-threads/issues/180)). |
| Coven main and Threads 0.3.0 | [Coven #1951](https://github.com/OpenCoven/coven/pull/1951) merged as `f2cba7883c60269a986da37e01cbe8a2b6dda577`, pinning Threads `9484d5b65e1fbac695c293858e10635521fe819f`. This adds an owner-only outcome-unknown close using `current_v030` with a `current_v020` migration contract. Threads `main` and tag `v0.3.0` carry the same core, and the required pin above exercises `current_v030` and the migration from `current_v020`. The [requalification rehearsal](reviews/2026-12-10-requalification-rehearsal.md) records a replay at the earlier Coven candidate head. |
| Published release source | [Coven v0.5.2](https://github.com/OpenCoven/coven/releases/tag/v0.5.2) resolves to `dd644030eb428f1664b9bf1dd8715d6a36667fb0` and pins `7b5a9e68` at 0.2.0. [Cave v0.5.24](https://github.com/OpenCoven/coven-cave/releases/tag/v0.5.24) resolves to `a8d97c27e4874ed4fa33c1d426add9f7c67a88e2`. These tags establish release source. Any claim about installed behavior needs its own receipt. |
| Live Cave and human acceptance | The earlier [Cave #5256 window](https://github.com/OpenCoven/coven-cave/issues/5256) applies to its reviewed producer. The selected current producer still needs a qualified Cave dispatch. Val owns coherence on #13 and, after coherence acceptance, scoped freeze or reaffirmation on #14. |

Criterion 3 remains open. The [December 16 Castle assessment](reviews/2026-12-16-castle-writers.md) reproduces a peer write on Coven main after the [root overlap fix](https://github.com/OpenCoven/coven/pull/1929). [Host exclusions](https://github.com/OpenCoven/coven-host/pull/42), [Windows identity](https://github.com/OpenCoven/coven/pull/2038) and [Coven integration](https://github.com/OpenCoven/coven/issues/1901) require delivered evidence at a common revision.

For criterion 4, [deadline settlement](https://github.com/OpenCoven/coven/pull/1988) and [owner restoration](https://github.com/OpenCoven/coven/pull/2044) have merged. Replay both at the producer Val selects. A restoration does not itself close a window. The owner-attested outcome-unknown close records uncertainty without an apply claim. Preserve unresolved and contradictory histories in the [delivery strategy](strategy.md#work-remaining-for-phase-5).

The [September 14 reliability handoff](reviews/2026-09-14-native-reliability.md)
records subsequent fixture corrections and accepted Unix/Windows diagnostics.
At that checkpoint the native causes remained open; that continuation changed
neither the required pin nor the root or human acceptance decisions recorded
below. Coven's later closures of those issues are recorded in the 2026-10-01
status reconciliation.

Val [adopted the solo-maintainer review policy](https://github.com/OpenCoven/coven-threads/issues/59#issuecomment-5653889552)
under #59 for policy revision `ae12e3ccf656cdce493cb748b7692fb8172a8ecd`.
The [active policy](../specs/PHASE-5-SOLO-MAINTAINER-REVIEW.md) permits Val's
self-review, with agent work supplying evidence rather than independent human
approval. It does not accept implementation coherence, close a root issue, or
reaffirm the historical #14 freeze for current revisions.

| Contribution | Landed disposition |
| --- | --- |
| Bounded output-format region and registry mixed-batch refusal | #57 merged as `1fe26a12609ec11744808af3f4209df475ecf8d8`, preserving corrected core `0021fd2662d0b82328371ee3a6957d645f776fda` |
| Publication foundation and closeout | OpenCoven/coven#1022 merged at `2de5aaa8`; OpenCoven/coven#972 at `8bab50f6`; historical integration OpenCoven/coven#931 at `0061709ee6759d9b4fc9d9336b8760cbc6153f24` |
| Composed daemon authority, recovery, startup, and corrected core pin | OpenCoven/coven#1029 merged as `abcf926500d5dcf2dbec2f8d3bfd15a7b393c619`, preserving accepted head `8305ce44` |
| Advisory Cargo configuration provenance | #56 merged as `1a3a88e4b26ba069c5d498f1c260125ba03428ae`, with the same tree as tested candidate `500cf0022` |
| Complete identity, protected-route, and retired-corpus engineering | OpenCoven/coven#1045, OpenCoven/coven#1044, and OpenCoven/coven#1046 normally merged; roots OpenCoven/coven#885, OpenCoven/coven#887, and OpenCoven/coven#888 closed after exact-source acceptance |
| Read-only opened-history census | OpenCoven/coven#1049 merged as `226bfcc89ff6cad4bc9cc9618dad6fea970ecf58`; classification is not repair; OpenCoven/coven#886 was closed by Val on 2026-09-17 on the 2026-09-15 census of the maintainer workstation profile, with no repair warranted |
| Source guard and required four-target compatibility | #62 merged as `2a7c1779`; #65 as `7f98ae83eb556fd5f11b34474947fc27a4b36566`; sixth strict required context activated under #64 |

The reviewed compatibility pin is Coven
`226bfcc89ff6cad4bc9cc9618dad6fea970ecf58`, with committed core
`0021fd2662d0b82328371ee3a6957d645f776fda`. It contains all four required
targets, not just `threads_e2e`. The older
`2c7a305e` primitive and `d01136f7` daemon receipts remain in the
[boundary remediation packet](reviews/2026-09-12-boundary-proof-remediation.md);
they are not substituted for the later composed source or current main.
The paired pull requests retain their final native/current-core acceptance.

The merged output-format route still requires explicit tier 2, the closed
replacement schema, fresh deterministic regressions, staged intake, and
submission-bound replay. Registry materialization now rejects mixed batches
at blocking tier even when the output-format member is valid. No protected
memory floor or retired-Ward migration tier was lowered.

The provenance guard checks the selected regular Cargo config and its recorded
bytes after every Cargo command, plus the resolved lock after final metadata.
Its fresh current-base regression suite passed 73 tests, with
[CI 34744101182](https://github.com/OpenCoven/coven-threads/actions/runs/34744101182)
passing before the normal merge. Fresh
[post-merge observation 34744330180](https://github.com/OpenCoven/coven-threads/actions/runs/34744330180)
passed for Threads main `1a3a88e4` / Coven `08ebe853`. All 110 unique complete
manifests, matching JUnit records, and eight identity audit packets were
inspected with the actual current-checkout override active. Artifact
`10313780294` has SHA-256
`3ef887b8ca7b1305a16880200cb9188318ed24d58ee27916ab7c8449ebb8103d`.
This is Linux advisory evidence, not a native-platform or long-run reliability
claim. The guard does not attest to transient changes restored between commands.

Fresh required Linux [run 34786471550](https://github.com/OpenCoven/coven-threads/actions/runs/34786471550)
passed on attempt 1 at actual Threads PR merge `56cd22ba` / daemon `226bfcc8`.
That Threads tree equals reviewed `a1545cf`. The actual four-target results
are 104 / 44 / 38 / 33, with 112 complete E2E manifest/JUnit pairs, eight
identity packets, and 13 required single ordered typed closes. Companion
execution is proved by the wrapper and logs, not by the E2E manifest count.
The [handoff](reviews/2026-09-13-engineering-acceptance.md) retains the
authenticated artifact, native committed-core evidence, and original failures.

OpenCoven/coven#885, OpenCoven/coven#887, and OpenCoven/coven#888 are closed for
their enumerated engineering criteria. OpenCoven/coven#886 closed on 2026-09-17
on Val's disposition of the 2026-09-15 census of the maintainer workstation
profile, the only inspected deployed profile. Full #13 acceptance and both
human decisions remain separate. Live Cave acceptance, physical startup/IPC
attribution, and the 30-day reliability target are not inferred from these runs.

Vocabulary (bound in [concepts.md](concepts.md)): **Thread** = authority relationship *surface → writer*; **Weave** = enforced pattern of threads; **Strand** = fiber inside a thread; **Channel** = axis of load.

## Release and verification evidence

[Coven `v0.4.3`](https://github.com/OpenCoven/coven/releases/tag/v0.4.3),
published 2026-09-02, resolves to
`8baa9c9b722a3a9553c6ed39b7e1ba2296ced95a`. Its
[`coven-cli` manifest](https://github.com/OpenCoven/coven/blob/8baa9c9b722a3a9553c6ed39b7e1ba2296ced95a/crates/coven-cli/Cargo.toml)
pins `coven-threads-core` to `c102844`. Its ancestry includes the scheduler
merge from OpenCoven/coven#430 and schema adoption from OpenCoven/coven#675.
[Cave `v0.4.1`](https://github.com/OpenCoven/coven-cave/releases/tag/v0.4.1),
published 2026-09-09, resolves to
`9366009e028ff10e7130c3d7824fe8d55e15323f`. Its ancestry includes the Phase-5 corrections from
OpenCoven/coven-cave#3628.

These are source-provenance facts, not certification of installed binaries,
deployment configuration, or all Phase-5 invariants. The historical claim that
no release contains Threads is obsolete, as is the `v0.1.2` dependency reference.

The readiness foundation merged in #34 (`db0049b`). The
[E2E contract](testing/e2e-contract.md) and
[compatibility manifest](../e2e/compatibility.toml) still distinguish core tests
from a required pinned daemon gate. OpenCoven/coven#931 is a **landed historical
integration checkpoint**, not full J1–J8 acceptance. Deterministic scheduler
control landed through OpenCoven/coven#968 at `066727f1`; supported scheduled
publication landed through OpenCoven/coven#1022 and OpenCoven/coven#972.
Their earlier combined real-daemon evidence is scoped to its recorded revisions.
The stable pin was unchanged at that checkpoint; #65 subsequently selected
reviewed daemon `226bfcc8`. Local integration alone does not make an unreviewed
downstream revision a required gate.

**Bounded remediation landings, refreshed 2026-09-13:** protected intake
OpenCoven/coven#933 merged at `b7b3b4e17cfe21fd440e0f0429f3e38eae1785aa`;
typed-terminal recovery OpenCoven/coven#932 merged at
`aa527d2dbcd1edcda470483c1a91a519f24e8406`. Main now contains
`threads_protected_intake.rs`, `threads_terminal_recovery.rs`, and the
full `threads_e2e.rs` target. The standalone terminal target explicitly seeds legacy
opened-window history after public coherence intake; it does not establish
supported scheduled publication. The refreshed review records exact-head
receipts and the then-remaining route/recovery coverage. Neither root issue
was closed by those bounded component landings. The later accepted matrix
closed OpenCoven/coven#887; OpenCoven/coven#886 closed on 2026-09-17 on
Val's disposition of the workstation-profile census.

## Phase 0 — Design `[FROZEN]`

**Deliverable:** the design doc `specs/PHASE-0-DESIGN.md`, plus the repo scaffold and beads plan. No enforcement code was in scope, deliberately: *"If this doc is wrong, we would rather find out reading it than debugging it."*

**Status:** FROZEN v0.2, 2026-07-14, tag `v0.2-phase0-design`. The freeze gate was real: Sage's v0.1 draft, Echo's substrate-authority pass (which rebound the metaphor to correct referents and introduced the `Channel` enum), Nova's non-negotiables folded in, and a formal Nova sign-off including a verified round-trip against RFC-0001 §5.1 / §5.4 / §5.6. A post-freeze citation amendment (2026-07-15, bead `threads-986.12`) pointed C7's canonical home at the `coven-grimoire` Ward Layer Spec Brief §9 — a citation fix, not a design change.

The frozen doc is change-controlled. These docs describe it; they do not amend it.

## Phase 1 — Core crate `[FROZEN; IN RELEASE TAG]`

**Scope (beads `threads-986.6`–`.11`, Cody's Rust lane):** the `coven-threads-core` crate — `Strand`, `Thread`, `Weave`, `Channel`, `TensionState` types; the `PatternPredicate` trait with its derived `describe()` introspection; the hash-manifest layer (Merkle over strand hashes in canonical `(surface_path, writer_id)` order); and the RFC-0001 §5 conformance test suite mirrored into Rust.

**Status:** landed on `main` at `86550d8`; beads `986.6`–`.11` and the Phase 1 freeze (`threads-986.18`) are closed. The 2026-07-21 checkpoint recorded 205 tests (174 unit, 17 C7 round-trip, and 14 §5 conformance, plus one ignored doc-test). That historical count is not the current suite size. `unsafe_code = "forbid"` at the workspace level.

**What "implemented" does not mean:** the crate is a library. It has no side effects by design — no filesystem verification, no audit writes, no staging I/O. Until a daemon calls it (Phase 2), it enforces nothing.

## Phase 2 — Daemon integration `[FROZEN; IN RELEASE TAG]`

**Scope:** the validator call site inside the `coven` daemon's existing socket handling; the `DegradeToProposal` staging path at `~/.coven/pending/`; the `ward.audit` table live in `coven.sqlite3`; the notification protocol to the principal.

**Status, in two halves:**

- **Crate side — landed** (commit `5e68957`): `audit.rs` defines the `ward.audit` record shape and DDL (append-only via triggers, RFC-0001 §5.6 event vocabulary); `staging.rs` defines the pending-proposal record shape. The crate owns the *contracts*; the daemon owns the connection, the writes, and the directory.
- **Daemon side** `[IN RELEASE TAG]`: the validator call site, staging path, and audit table landed via OpenCoven/coven#382 and are present in the release ancestry above. The Phase 2 epic `threads-986.14`, freeze `threads-986.20`, and merge gate `threads-986.19` are closed. The merge gate was resolved by making this repository public so downstream CI could fetch the pinned dependency. That release integration did not close the later protected-proposal route defect; `threads-dgg` was separately accepted at daemon `226bfcc8`.

At the reviewed Coven pin, both proposal routes refuse a change to a
protected surface or Ward control file before any validator call, as Phase 5
requires. The daemon calls the validator when an authority-review proposal is
approved, on the targets its Ward still gates (see row P2-009 of the
[2026-12-13 conformance review](reviews/2026-12-13-phase-requirements-conformance.md)).
That integration does not establish that every proposal, replay, or recovery
route satisfies Phase 5.

## Phase 3 — Portability format `[ENGINEERING FROZEN; ENVELOPE DECIDED]`

**Scope:** the Coven Familiar Portability Format — the artifact a familiar exports to and imports from, with C7 enforced across the round-trip.

**Status:** the Phase 3 freeze (`threads-986.21`) and envelope decision (`threads-986.16`) are closed. `PortableWeave`, `SerializationContract`, and `export_weave`/`import_weave` implement the C7 round-trip and fail-visible behavior in `portability.rs` and `c7_roundtrip.rs`. The canonical format is `.weave`. The explicitly lossy, one-way `.af` exporter also landed: `threads-jq4` closed with merged #2 (`5b4a51a`). There is no `.af` import path. See `specs/PHASE-3-PORTABILITY.md` §6.

**Not `.af`-compatible: documented divergence.** The decided `.weave` format and lossy `.af` exporter do not provide a compatible `.af` round-trip surface. The reason is factual, source-verified 2026-07-14 against `letta-ai/letta/main/letta/serialize_schemas/pydantic_agent_schema.py`: Letta's `CoreMemoryBlockSchema` has no protection field, and the runtime `read_only` flag is stripped at export. An artifact format that cannot represent the protection contract cannot satisfy C7. Silent downgrade on import is precisely the failure mode C7 exists to refuse. This is a neutral engineering constraint, not a judgment of `.af` for its own goals; see the [FAQ](faq.md#why-isnt-it-af-compatible).

## Phase 4 — Coven Cave UX `[COMPLETE; FROZEN 2026-07-17]`

**Scope (epic `threads-986.17`, closed):** cockpit surfaces in Coven Cave — the weave rail view, a thread detail pane with tension state, strand inspection, and the proposal approval flow for staged writes from `~/.coven/pending/`. Charm owned the voice/copy pass on all four surfaces.

**Status:** **complete and frozen, 2026-07-17.** The surface contract is `specs/PHASE-4-CAVE-SURFACES.md` (#1). The weave rail, thread pane, strand inspector, and proposal approval flow merged in OpenCoven/coven-cave#3223. The recorded freeze gates were Charm's voice pass (`threads-986.17.7`), Nova's coherence sign-off (`.17.8`), and Val's UX acceptance (`.17.10`) and freeze (`.17.9`). The adapter follow-up `threads-v3g` is also closed, through OpenCoven/coven#408, OpenCoven/coven#409, and OpenCoven/coven-cave#3362. The earlier fixtures-first description is no longer current.

**Post-freeze addition:** degraded-familiar surfacing (`threads-k9s`, closed) — spec §2.7 `DegradedFamiliarView` + rendering rule §4.R12; daemon half merged as OpenCoven/coven#422, Cave half as OpenCoven/coven-cave#3415.

## Phase 5 — Approval semantics `[ACTIVE]`

**Scope (epic `threads-uqx`; spec `specs/PHASE-5-APPROVAL-SEMANTICS.md`):** the approval-ceremony layer over Gate 4 — typed approval paths, veto windows with delayed apply, semantic surface regions, and evidence replay at the deadline. Opened 2026-07-18 by Val+Nova decision.

**Design commitments** (stated here because they are easy to get subtly wrong):

- **`ApprovalPath` is orthogonal to `Channel`.** The typed `ApprovalPath` (auto / familiar-review / human / human-with-rationale) is the approval-ceremony axis. It is never derived from `Channel`, and `Channel` remains a first-class enforcement axis in its own right — neither is a descriptor of the other.
- **Delayed-apply only — no provisional apply.** A classified proposal is pending-visible for the whole veto window and is applied only after the deadline passes with no veto **and** the committed evidence replays to a match. Every window close carries an explicit reason.
- **Classification and scheduling are daemon-owned.** The crate defines the types and predicates; the daemon classifies, schedules, and applies.
- **Identity invariants are predicate-authoritative** (the descriptor-vs-predicate rule from [concepts.md](concepts.md) applies here too).

**Initial implementation ledger, reconciled 2026-09-11:**

- **Closed:** `.3` core approval types — `ApprovalPath`, `ApprovalPathKind`, `VetoWindow`, `ProposalClassification` (`approval.rs`); `.4` identity invariant predicates + advisory probes (`identity_invariants.rs`); `.5` `SurfaceRegionPredicate` + Gate-4 replay (`surface_regions.rs`); `.6` delayed-apply scheduler + audit — implemented **daemon-side in OpenCoven/coven#430** (daemon-owned classification and scheduler, deadline/minimum-visible revalidation, fail-closed committed-evidence replay, cross-platform conditional atomic writes, startup recovery); `.11` authority review findings resolved; `.2` RFC closure/provenance amendments; `.7` Cave veto-window contract; `.8` implementation and migration fidelity; `.12` RFC-0001 approval-tier alignment; `.13` authorized retired-Ward migration fixture. The proposal/decision-record PR #6 merged 2026-07-27 as `091607f`.
- **Human gates.** Val owns coherence acceptance and the subsequent scoped freeze or reaffirmation. The September 17 closure of `threads-980` applies to the five original reasons at the accepted daemon. The [current decision](#current-decision) tracks the wider recovery obligation.

**December 12 update · owner-attested close.** [#144](https://github.com/OpenCoven/coven-threads/issues/144) delivered option B of Val’s criterion 4.2 decision. The [December 10 decision](https://github.com/OpenCoven/coven-threads/issues/144#issuecomment-7587663667) covered Threads `9484d5b6` and Coven `61471a00`. With the owner proof from [Coven #1954](https://github.com/OpenCoven/coven/pull/1954), Coven guarantees that automatic recovery cannot attest. Threads validates the supplied owner and history. The new event is `proposal_outcome_unresolved` with reason `recovery_unresolved`. The store migrates to `current_v030`. Rolling back to `current_v020` requires that no such event exists. Preserve uncertain writes and contradictory evidence. See the [design and review record](reviews/2026-12-06-owner-attested-close.md) and [executable comparison](../comparison/README.md).

The [Linux release run](https://github.com/OpenCoven/coven-threads/actions/runs/48971748278) exercised the held-window and v0.2.0 upgrade cases. Through December 16, five scheduled runs at Coven `f2cba788`, listed under [Current decision](#current-decision), passed the same cases on macOS and Windows. The stores retained after the interrupted apply keep every audit row unchanged through the upgrade, the later restart and the single owner close. The upgrade case starts from a 0.3.0 store rolled back to the v0.2.0 schema, not from a store written by a 0.2.0 daemon. Still verify [Cave’s outcome display](https://github.com/OpenCoven/coven-cave/issues/6723) at the selected producer. Neither a scheduled run nor a UI check can substitute for the missing recoverable-window and owner-restore proofs.

**Historical coherence refusal (2026-07-29).** Nova ran independent core and integration reviews against coven `f3cd322`, coven-threads `091607f`, merged OpenCoven/coven#430 and OpenCoven/coven#464, merged OpenCoven/coven-cave#3581 and OpenCoven/coven-cave#3628, and OpenCoven/familiar-contract#3 and OpenCoven/familiar-contract#4, and **refused sign-off**. The design choices were explicitly affirmed as coherent — Channel and `ApprovalPath` remain separate axes, delayed apply is correct, Cave stays thin and fail-closed. The September 13 reviewer-ownership amendment does not erase those findings or supply their engineering closure. The original review identified five beads:

| Bead | Blocking finding | Status |
|---|---|---|
| `threads-3jx` | `ward_audit` schema classification was substring-based | **closed** — PR #23, `8e2de93` |
| `threads-okc` | identity predicates must run at intake and delayed/restart replay | **closed** with OpenCoven/coven#885 at accepted daemon `226bfcc8`, including ordinary final-write repair, all known intake/replay paths, and required current-Threads proof |
| `threads-980` | every opened window needs exactly one typed terminal close | **closed** 2026-09-17 with OpenCoven/coven#886: five typed terminal families at accepted daemon `226bfcc8`, and the 2026-09-15 census of the maintainer workstation profile (the only inspected deployed profile) found zero opened windows, so Val closed OpenCoven/coven#886 on 2026-09-17 with no repair warranted |
| `threads-dgg` | protected `SOUL.md` must not stage/approve through a proposal route | **closed** with OpenCoven/coven#887 after nine-route and client-boundary acceptance; separate protected writes remain disabled, and fixture client evidence is not live Cave acceptance |
| `threads-zav` | retired-Ward corpus must prove live schedulability and recovery | **closed** with OpenCoven/coven#888 after all seven actual corpus scenarios, original red/fix/green, and typed-close inspection; separate startup uncertainty remains in OpenCoven/coven#1047 |

**Historical review:** Echo's 2026-08-09 static review at Coven `59c5be4`
confirmed the four findings then. It is not a current test result and cannot
waive independent review of subsequent changes.

**Draft prerequisite checkpoint, 2026-09-09:** the runtime prerequisites this section
previously described as missing are now implemented as unmerged drafts, not
absent: identity-predicate activation is draft OpenCoven/coven#969 (`0e94e9c`),
supported canonical scheduled publication with an explicit minimum-visibility
window is draft OpenCoven/coven#972 (`e139023f`), and an isolated deterministic
daemon-boundary test clock is draft OpenCoven/coven#968 (`8a4f2b7`). Two CI
prerequisites for exercising these against a real daemon are also drafted:
Windows daemon-lifecycle readiness (draft OpenCoven/coven#970, `cbd5626a`) and
authenticated Ubuntu-only apt source isolation (draft OpenCoven/coven#973,
`c731cada`, whose hosted run
[34388895012](https://github.com/OpenCoven/coven/actions/runs/34388895012)
passed in full). None of these five prerequisite drafts was merged at that
checkpoint. The September 12 continuation records later landings; this
paragraph does not describe current PR state.

**Hosted readiness evidence:** the initial Windows response-timeout repair
passed on OpenCoven/coven#970 at `9b591e4e`. A later pre-connect pipe timeout
on OpenCoven/coven#933 required another bounded retry fix, `cbd5626a`.
Its affected protected-route lineage at `3d2c06d0` now passes the full
[CI run 34394040609](https://github.com/OpenCoven/coven/actions/runs/34394040609),
including Windows and the PR gate. Scheduled publication at `e139023f` also
contains both Windows prerequisites. This is evidence for the named revisions,
not a blanket assertion about every subsequent draft head.

**Earlier published integrated evidence:** OpenCoven/coven#931 contained
`345d4cf0c2314ab70cbf843fee84e0db7776ec6d`, with this Threads checkout at
`c3bd46bc` proven by `cargo metadata`. The expanded authority/intake suite passed
218 tests. The complete feature-enabled Unix daemon target passed all 15 tests
on three consecutive runs. It covers canonical corpus migration and intake,
exact minimum visibility and deadline, restart, all five typed terminal
families, replacement-only apply after explicit supersession, no-window human
approval, contradictory human/opened-window history, invalid identity at
intake, unsupported duplicate-surface input, and reviewed drift. The bounded
write journey asserts a validation verdict and exact logged before/after hashes
and byte count.

The eight-case replay/restart loop covers veto, materialized drift, unavailable
Ward, changed/unavailable identity, rotated principal binding, and changed or
removed regional approval policy. Actual daemon failures exposed and drove
repairs for predicate failures without terminal closes, stale principal
binding, identity checks skipped at reviewed intake, stale approval policy,
and socket publication before private permissions were installed
(OpenCoven/coven#974). The socket repair retains client ownership checks and
passes deterministic no-clobber/private-publication regressions.

The bounded read-only engineering review of the integrated authority code found
no high-confidence introduced correctness defects. Hosted full-suite follow-up
also corrected a mismatched synthetic fixture and a prompt-failure test that
omitted a valid during-write termination outcome. These corrections preserve
the original refusal, failed-outcome, cleanup, and deadline assertions.

This is still bounded evidence: signed principal authorization, changed runtime
bindings, final authority-check/commit snapshot consistency, Windows daemon
journeys, Cave acceptance, and the reviewed required-pin gate are not certified. Linux
and the existing macOS push CI lane now invoke the feature-enabled daemon target.
Integration checkpoint `345d4cf0` passed the full
[hosted CI run 34396479737](https://github.com/OpenCoven/coven/actions/runs/34396479737),
including the Linux real-daemon step, Windows workspace suite, and PR gate.
Scheduled-publication checkpoint `e139023f` also passed its full
[hosted run 34396479783](https://github.com/OpenCoven/coven/actions/runs/34396479783).
The Windows workspace result is not Windows daemon-journey parity.
None of this closes the four root remediation gates or substitutes for Nova
or Val.

**Later integration evidence is not green:** the
[follow-up report on OpenCoven/coven#976](https://github.com/OpenCoven/coven/issues/976#issuecomment-5609267577)
records 11 passing and four failing default-parallel daemon tests at local
integration revision `299afacf`, including macOS transport error 35
(`Resource temporarily unavailable`). A
[serialized diagnostic rerun](https://github.com/OpenCoven/coven/issues/976#issuecomment-5609324318)
passed the four selected cases at the same revision, but it is not a production
fix or replacement acceptance result. The reports also identify a strict
home/socket-identity startup failure. These later results do not invalidate
the named hosted checkpoint above; they prevent extending its green status to
the continuing integration work.

**Earlier acceptance continuation:** OpenCoven/coven#978 (Windows owner-local
IPC) and OpenCoven/coven#979 (final validated-snapshot/commit binding) are merged
into draft OpenCoven/coven#931, not Coven main. The final-commit identity-drift
journey is wired into the shared harness. There are 15 daemon journeys on each
platform; the old standalone HTTP parser test moved to production-client
coverage.

At published daemon head `fd610f6`,
[run 34461979876](https://github.com/OpenCoven/coven/actions/runs/34461979876)
executed all 15 journeys on native Windows, with 23 passed scenario manifests,
including final-commit identity drift. Its actual synthetic merge was
`6daed594ffb36eea681adce0da090adaef48f812`; Windows used committed Threads
`c3bd46b`, not a current-checkout override. Overall CI remained red on separate
adoption-fixture timeouts.

The macOS socket-alias failure was reproduced and repaired at `42f5e71`:
discovery preserves the published socket leaf beneath the canonical home
instead of retaining a removed temporary hard-link alias. Ownership,
permissions, symlink rejection, and peer-identity checks remain intact.
Test-only cancellation diagnostics subsequently landed through
OpenCoven/coven#993 (`0a7040a7`), and fixture store initialization matching daemon
startup landed through OpenCoven/coven#996 (`98cfa9ce`). Neither change raises
deadlines or establishes a production cancellation/adoption defect.

The earlier combined head `d4653f14` passes 41 selected adoption/identity/commit
unit cases and all 15 default-parallel daemon journeys locally with current
Threads `2d21254` proven active by Cargo metadata.
[Run 34466364843](https://github.com/OpenCoven/coven/actions/runs/34466364843)
passes the Windows workspace and clock-feature unit steps, but fails four
daemon journeys on startup-health timeouts (11 passed, four failed). Available
setup-failure artifacts at that checkpoint did not establish the failing
startup phase. Subsequent retention repairs preserve failed startup events,
partial schema/status evidence, and fixed-category timing observations.

**Independently landed production repairs:** OpenCoven/coven#998
(`ce5e7b1367b2b15cc016b37a546f358685d05130`) makes runtime-evidence schema
initialization atomic, with caller-owned transaction and commit-failure
rollback coverage. Schema SQL and durability are unchanged.
OpenCoven/coven#1003 (`dabeab9556c2051890203620ac65685ce1d5156c`) lands the
macOS published-socket repair described above. These fixes are on Coven main,
not merely in the integration draft; neither establishes Windows startup
reliability or closes a Phase-5 remediation gate.

**Earlier hosted integration evidence:** draft OpenCoven/coven#931 at
`8576f41e6d622f63a3576b85bd2d3142776e59ca` passed
[CI run 34489425644](https://github.com/OpenCoven/coven/actions/runs/34489425644).
Native Windows executed 20 target cases: 15 daemon journeys and five
artifact regressions, plus 152 selected feature-unit cases. Artifact
`10157780426` contains 28 passed scenario manifests, all identifying the
synthetic merge `0d8ccfca1725475b5e45f2ec47d8c4c2c45bc89d`.
The Coven checkout was recorded clean, but the manifests record
`threads_dirty=true` and `local_threads_override_active=false`. The dirty flag
does not establish tracked source changes; its cause needs explanation.
Hosted Windows uses committed Threads `c3bd46b`, not a local-checkout override.
Earlier local override evidence remains separately scoped to its recorded head.
The manifests also omit `--features threads-test-clock` from their recorded
command, although the job log includes it. Preserve the actual invocation and
dependency state before using this as release-grade provenance.

OpenCoven/coven#1000 isolates evidence outside the build cache and qualifies
both storage roots and uploaded names by workflow run and attempt. Earlier
artifacts contained cached historical manifests; count only exact-provenance
evidence, and retrieve older commit-only artifact names by artifact ID.
The isolation implementation is verified in the draft, not yet on main.

Startup causation remains unresolved. In
[run 34482201141](https://github.com/OpenCoven/coven/actions/runs/34482201141),
two feature-off initial startups failed after pipe binding and before status
publication; the later feature-enabled target passed, without canceling those
failures. OpenCoven/coven#1001's bounded launch-budget and store-phase
measurement scope is now closed, with interpretation regressions merged
through OpenCoven/coven#1019 into draft OpenCoven/coven#931, not main.
Its two earlier successful diagnostic attempts did not reproduce
the failure. Diagnostic I/O can perturb timing; missing markers alone do not
prove blocking or process survival. No deadline increase, retry-to-green claim,
or first-attempt stability certification follows from these observations.
Broader reliability remains with OpenCoven/coven#884 and OpenCoven/coven#931; do not reopen the
completed measurement task merely to track that separate acceptance.

OpenCoven/coven#976 and OpenCoven/coven#977 remain open for reviewed integration
and acceptance. Independent engineering review of the bounded authority diff
is not Nova's coherence review. Earlier native green, local override evidence,
and component PR success cannot be transferred to a different combined head.
Browser acceptance still requires OpenCoven/coven-cave#5256's real-daemon
project, not mocked route composition or disappearance from a pending queue.

The final-commit binding obligation in OpenCoven/coven#977 is the
[E2E contract](testing/e2e-contract.md) section 7
snapshot requirement, not an additional requirement for globally simultaneous
multi-file visibility. J1 separately requires an atomic intended-file change.
Existing conditional-write regression tests do not, by themselves, prove that
unchanged identity sources and the committed approval binding share the final
validated snapshot.

Upstream Coven has merged the bounded consumer projection in
OpenCoven/coven#953 and verifiable receipt reads in OpenCoven/coven#975.
The production trusted runtime adapter remains owned by OpenCoven/coven#857.
The projection is evidence, not a new authorization path; its availability
does not certify changed-runtime or signed-authorization journeys. Engineering
approval does not replace the independent coherence review or freeze.

**Runtime prerequisite history, before publication landing:** at Coven
`380e765e40e9f84771a805d51a64c06fe79c3110`, migration compiled retired identity
invariants but retained them only in the backup, with the active
[`WardConfig`](https://github.com/OpenCoven/coven/blob/380e765e40e9f84771a805d51a64c06fe79c3110/crates/coven-cli/src/ward.rs#L273-L293)
not activating them and
[`threads_gate.rs`](https://github.com/OpenCoven/coven/blob/380e765e40e9f84771a805d51a64c06fe79c3110/crates/coven-cli/src/threads_gate.rs#L188-L203)
supplying no candidate identity context; production staging at that checkpoint
still published legacy pending envelopes rather than a scheduled envelope
carrying classification and replay evidence. Draft OpenCoven/coven#969 targets
identity activation and draft OpenCoven/coven#972 targets scheduled publication;
both remain unmerged. Deterministic daemon-boundary time subsequently landed
through OpenCoven/coven#968 at `066727f1`. Windows/CI prerequisites landed through
OpenCoven/coven#970 at `4a04dc92`; OpenCoven/coven#973 was closed as superseded,
not independently merged. The integrated evidence above exercises
their supported runtime paths, but is not independent human closure. Do not
replace these contracts with test-only constructors or a new identity model.

**Draft checkpoint scope:** OpenCoven/coven#931 is now the combined integration
checkpoint, including cross-lane repairs not present on every standalone draft.
OpenCoven/coven#932 and OpenCoven/coven#933 have since landed bounded terminal and
protected-route repairs on main. Preserve those repairs when reconciling the
remaining overlapping integration commits; green individual branches are not
interchangeable with the integrated result.

**Related work outside the sign-off blocker set:** `threads-xpo` tracked the
missing daemon promotion-channel path; it, `threads-19p`, `threads-vdv`, and
`threads-lm4` closed on 2026-09-17 on the recorded decision that the
authenticated operation-bound authority path stays fail-closed indefinitely
([maintainer decisions](reviews/2026-09-17-maintainer-decisions.md)).
`threads-55s` delivered the admission channel constructor. `threads-ot6`'s contract language landed in #25 on 2026-09-16, which also
settled channel authority on the daemon; `threads-5mn` resolved its upstream work
reference, and `threads-lm4` (runtime conformance) closed under the same 2026-09-17 decision.
`threads-76z` closed won't-fix on 2026-09-17: its purported fix, #27, was closed
**without merge**, and Val ruled the strict SQL stays. Do not resurrect its
null-close bypass (archived as tag `archive/fix-threads-76z-window-close-human-path`). `threads-bnu` is closed via #28; `threads-t6t` records the
authorized privacy required-check activation after secret scanning landed in #41 and the
separate privacy job and source-reference correction landed in #40.
`threads-5rr` is an unratified design proposal, not
authorization to add an audit event.

### Repository governance: baseline active, boundary enforcement outstanding

#31 tracks required pinned daemon checks, deterministic time, OS/Cave acceptance,
Action SHA pins, and measured coverage/flake targets. The 2026-09-10 GitHub
snapshot reported `main` as unprotected and no repository rulesets.
On 2026-09-11, active [ruleset `22910327`](https://github.com/OpenCoven/coven-threads/rules/22910327)
("Threads main authority baseline")
enabled protection for `refs/heads/main`. Its original independent-review
requirement could not be fulfilled by the sole maintainer, who authored the
pending PRs. On 2026-09-12 (UTC), the maintainer explicitly authorized a
solo-maintainer policy, then separately authorized adding `Privacy policy guard`
as a required check. On September 13, #65 normally landed the accepted
four-target daemon lane and #64 recorded its required-context activation.
The active configuration has no bypass actors:

- Pull requests and resolved review threads remain required. Required approving
  reviews are zero; latest-push and extra unattributed-change approvals are
  disabled. Stale-review dismissal remains enabled for any reviews submitted.
- Six required checks are bound to GitHub Actions app `15368`: `Secret scanning`,
  `Rust quality and repository contract`, `Cargo test (compatibility baseline)`,
  `Nextest telemetry (JUnit, fail on flaky)`, `Privacy policy guard`, and
  `Pinned daemon compatibility`.
  Branches must be up to date.
- Branch deletion and force pushes are prohibited.

Explicit human approval must be recorded with its scope before an agent merges.
This is a maintainer process requirement, not a GitHub-enforced second-person
review. CI and agent reviews do not supply that approval. If another maintainer
joins, reassess independent review. To restore the original review controls,
set `required_approving_review_count` to `1`, `require_last_push_approval` to
`true`, and `require_extra_approval_for_unattributed_changes` to `true`,
preserving the later privacy and daemon required checks.

The effective branch-rules API and `main.protected=true` confirm activation.
#46 merged this policy ledger at `91ff511609cfb717bf71c3cafe07c0cbb2a2a317`.
This is not completion of #31: the required pinned daemon lane is active,
but broader OS/Cave acceptance and measured reliability remain outstanding.
The separate latest-main schedule stays advisory, and coverage stays
informational. The merge policy does not waive human
acceptance or its engineering prerequisites.
[Its authorization and exact rule change](https://github.com/OpenCoven/coven-threads/issues/31#issuecomment-5642501227)
are recorded on #31. The separate September 13
[Phase-5 review policy](../specs/PHASE-5-SOLO-MAINTAINER-REVIEW.md) changes human
review ownership, not those requirements or GitHub protection.

#38 merged as `af013612`; #37 is closed. It pins the existing
external CI actions and preserves explicit Rust 1.88.0 inputs in every
toolchain step. Its repository checker has regression coverage for mutable
refs, missing or divergent inputs, and unsupported declarations. It does not
add branch protection, a coverage ratchet, or a reviewed downstream gate.

#41 merged as `2d21254`, deploying checksum-pinned Gitleaks with index and
reachable `HEAD`-history scanning, sanitized diagnostics, and synthetic
regressions. Actual PR CI `34465028325` and merged-main CI `34465519559` passed.
The separate Copilot review workflow `34465035137` is not CI evidence.
PR #40 at `2a12c1ad6f813b636f49f1c17bbd3ff7cb65aaee` proposed a separate privacy
job and a maintainer-approved, provenance-preserving source-reference
correction. Its [CI run 34610860329](https://github.com/OpenCoven/coven-threads/actions/runs/34610860329)
passes both guards at that named head. Follow-up
`4fce2d9525cc966febb1a8db82587664a5a11c9a` corrects the stale `SECURITY.md`
rollout text and explicitly documents the checker-trust limitation.
The #40 follow-up passes [CI run 34647137078](https://github.com/OpenCoven/coven-threads/actions/runs/34647137078);
the #46 date correction passes [CI run 34647134180](https://github.com/OpenCoven/coven-threads/actions/runs/34647134180).
These results apply to their named heads. The combined privacy head
`2d17d0d4583801b1dfa831c7ca40a03930ceef80` subsequently passed
[CI run 34664678160](https://github.com/OpenCoven/coven-threads/actions/runs/34664678160).
#40 merged at `7168dae10f6b59bad8bc653b95f51911334ded74`; the job and
source-reference correction are now on `main`.

**Privacy required-check activation, 2026-09-12 UTC:** following
[explicit human approval](https://github.com/OpenCoven/coven-threads/issues/39#issuecomment-5643712162),
the existing `Privacy policy guard` context was added to ruleset `22910327`,
bound to GitHub Actions app `15368`. Pre-activation main
`3ff49c02abe5693a58529265fca5bf253f4f4844` already passed that exact check in
[CI run 34664925352](https://github.com/OpenCoven/coven-threads/actions/runs/34664925352).
Full ruleset read-back and the effective branch-rules API confirmed the single
addition; all prior settings were preserved. To roll back this activation,
remove only that context from the live required-check list, preserving every
other current setting. A documentation revert alone cannot change enforcement.

"Independent" means a separate job from secret scanning,
not an immutable checker that PR authors cannot modify. No guard exemption or
normative authority change is implied.

**Daemon required-check activation, 2026-09-13 UTC:** after accepted-main
four-target evidence and normal #65 landing, only `Pinned daemon compatibility`
was added to ruleset `22910327`. The
[activation record](https://github.com/OpenCoven/coven-threads/issues/64#issuecomment-5656613112)
identifies the engineering authorization, source/attempt, and before/after
comparison. All five prior contexts and other safeguards were preserved.
Rollback requires a deliberate rule/pin/workflow decision, preserving prior
checks and failure evidence; reverting documentation cannot change enforcement.

### Automation Authority Profile v1

The profile merged in #35 (`c3bd46b`). Profile version `1.0.0` is separate
from the Rust package's `0.4.0` version. Its schemas, Node-core reference
validator, exact conformance manifest, and vectors live under
`profiles/automation-authority/v1/`. It answers operation-specific automation
authority questions with four outcomes, separately from the Rust gate's three
verdicts. See the [profile guide](automation-authority-profile.md).

This is a shipped contract/reference implementation, not daemon scheduler,
credential-issuance, trusted-runtime, or consumer-adoption acceptance. Keep
those owner-specific integrations separate from Phase-5 closure.

## Summary table

| Phase | What it is | Status | Gate to next step |
|---|---|---|---|
| 0 | Design doc + scaffold | `[FROZEN]` v0.2, tag `v0.2-phase0-design` | — (done) |
| 1 | `coven-threads-core` crate | `[FROZEN; IN RELEASE TAG]`; Coven `v0.4.3` pins `c102844`; `.18` closed | Required current-Threads pin gate active; installed-release conformance remains separate |
| 2 | Daemon integration | `[FROZEN; IN RELEASE TAG]`; `.14`, `.20`, and `.19` closed | Phase-5 route and replay defects remain separate |
| 3 | Portability format | `[ENGINEERING FROZEN]`; `.21`, `.16`, and exporter follow-up `threads-jq4` closed | No `.af` import or authority-preserving `.af` round-trip |
| 4 | Coven Cave UX | `[COMPLETE; FROZEN 2026-07-17]`; `threads-986.17`, adapter follow-up `threads-v3g`, and degraded-familiar follow-up `threads-k9s` closed | New Phase-5 live-daemon acceptance remains separate |
| 5 | Approval semantics | `[ACTIVE]`; all four root engineering blockers closed, `threads-980` last on 2026-09-17 | Resolve criterion 4 and qualify all eight criteria together for Val’s coherence review (#13), followed by scoped freeze review (#14) |

## Known housekeeping discrepancies

Tracked in `docs/STATUS-2026-07-15.md` and worth knowing when reading the repo:

- **Historical license-plan drift:** `LICENSE` and Cargo package metadata
  specify MIT; the frozen design retains Apache-2.0 as its earlier plan.
  Reconcile that text through a maintainer decision before crate publication. This audit
  changes neither the committed license nor the separate `PATENTS` file.
- **Historical Phase-0 planning:** `PHASE-0-DESIGN.md` Sections 7-9 retain the
  pre-freeze checklist and questions. Their historical-status annotation
  distinguishes them from current blockers without rewriting the decisions.
  Three questions were settled after the freeze: Section 9.2 through
  OpenCoven/coven#382, Section 9.3 by the Shape B decision in
  `specs/PHASE-3-PORTABILITY.md` Section 6, and Section 9.4 by the Phase-4
  contract and its recorded 2026-07-17 freeze. Section 9.1, whether federation
  needs a fourth `fabric` level, remains open and deferred.
- **`Channel::Deliberate` runtime reachability is deferred indefinitely.** The channel is
  specified in `PHASE-0-DESIGN.md` and implemented in the library, but the
  daemon promotion path (`threads-xpo`) closed on 2026-09-17 on the recorded
  fail-closed decision rather than on implementation. The seam
  contract merged in #25 labels `coven memory promote` as planned, not
  available, and places effective-channel determination on the daemon. Do not
  turn the earlier daemon-wide symbol snapshot into an undated claim about
  every current code path: as of 2026-09-16 no submission path constructs
  `Channel::Deliberate`, though the census classifier does read a stored
  `"deliberate"` value out of existing audit history.
