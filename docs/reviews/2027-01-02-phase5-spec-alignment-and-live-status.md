# Phase-5 Spec Wording Alignment and Live Status Addendum

2027-01-02 · [Threads #91](https://github.com/OpenCoven/coven-threads/issues/91) · [Coherence #13](https://github.com/OpenCoven/coven-threads/issues/13) · [Freeze #14](https://github.com/OpenCoven/coven-threads/issues/14) · [Native window #111](https://github.com/OpenCoven/coven-threads/issues/111) · [PR #177](https://github.com/OpenCoven/coven-threads/pull/177)

**Phase 5 remains active.** This dated addendum supplements and cleanly supersedes the Criterion-1 spec-diff note (§2) and cross-repo/window status notes (§3–§4) in [2027-01-02-phase5-blocker-handoff.md](2027-01-02-phase5-blocker-handoff.md), which merged onto `main` in [PR #177](https://github.com/OpenCoven/coven-threads/pull/177) and remains immutable.

**What this record does not accept:** This is agent-prepared engineering evidence. Under the [adopted solo-maintainer review policy](../../specs/PHASE-5-SOLO-MAINTAINER-REVIEW.md), the maintainer-authorized wording alignments recorded here align [`specs/PHASE-5-APPROVAL-SEMANTICS.md`](../../specs/PHASE-5-APPROVAL-SEMANTICS.md) with shipped `v0.3.0` [`approval.rs`](../../crates/coven-threads-core/src/approval.rs) and [`audit.rs`](../../crates/coven-threads-core/src/audit.rs) semantics and do **not** self-attest, satisfy, or close Val's human coherence acceptance (`#13` / `threads-uqx.9`) or the subsequent scoped freeze/reaffirmation (`#14` / `threads-uqx.10`). It starts, checkpoints, or declares no `#111` native reliability window, amends no frozen specification (`specs/PHASE-0-DESIGN.md` and all other `specs/` files are untouched), modifies no Rust production code or lockfiles, and does not substitute crate-local tests for real-daemon E2E, Castle writer proof, or live Cave acceptance.

## Observed sources and scope

| Component | Observed revision / scope | Notes |
| --- | --- | --- |
| Threads `origin/main` | `79b0095cc8001c185b4cee08fd00dee3c06554e9` (tree `f8a5f7fea3b1fe338c10c106643988cb329d1be5`) | Merge commit of [PR #177](https://github.com/OpenCoven/coven-threads/pull/177) at `2027-01-02T17:32:16Z` (first 5 commits `c80a50b..bbfd8c8` from `feat/91-eval-and-blocker-advancement`). |
| Required Coven pin | `36ca01e9d428585f371782d4c00d48aebb5c6624` (tree `9cb77508`) | Recorded in [`e2e/compatibility.toml`](../../e2e/compatibility.toml); committed Threads dependency is released `v0.3.0` (`5a4f2321419b079ce97f822b7ed3bf97d7b25017`). |
| Live GitHub audit | Read-only audit on `2027-01-02` UTC | Covers `#111`, `#91`, `#177`, `coven#2169`, `coven#2036`, `coven#1901`, `coven#2003`, `coven-host#42`, and `coven-cave#6723`. |
| Changed surface in this follow-up | **3 files only** | `specs/PHASE-5-APPROVAL-SEMANTICS.md` (maintainer-authorized Criterion-1 wording alignment), this addendum, and `docs/reviews/README.md`. Zero edits to Rust `src/`, `Cargo.toml`, `Cargo.lock`, other `specs/`, or any existing dated record under `docs/reviews/`. |

For current release status and historical checkpoints, read the [delivery ledger](../phases.md) and [Phase 5 readiness](../phase-5-readiness.md).

## 1. Maintainer-authorized Criterion-1 wording alignment (`specs/PHASE-5-APPROVAL-SEMANTICS.md`)

Superseding §2 of [2027-01-02-phase5-blocker-handoff.md](2027-01-02-phase5-blocker-handoff.md), both Criterion-1 internal wording discrepancies between `specs/PHASE-5-APPROVAL-SEMANTICS.md` and the shipped `v0.3.0` contract in [`approval.rs`](../../crates/coven-threads-core/src/approval.rs) and [`audit.rs`](../../crates/coven-threads-core/src/audit.rs) have been aligned in `specs/PHASE-5-APPROVAL-SEMANTICS.md`:

1. **§3.1 `FamiliarCoherence` non-optional `VetoWindow` (`P5-019`):**
   - Updated [`specs/PHASE-5-APPROVAL-SEMANTICS.md`](../../specs/PHASE-5-APPROVAL-SEMANTICS.md#31-approval-paths-gate-policy-over-existing-channels) §3.1 from `FamiliarCoherence { veto: Option<VetoWindow> }` to `FamiliarCoherence { veto: VetoWindow }` with an explicit `P5-019` wording-alignment note.
   - Matches [`approval.rs`](../../crates/coven-threads-core/src/approval.rs): familiar-coherence review always carries a veto window and fails closed if omitted.
2. **§4 and §6 close-reason, terminal-event, and audit-detail alignment (`P5-090`, `P5-103`):**
   - Added explicit mapping prose in [`specs/PHASE-5-APPROVAL-SEMANTICS.md`](../../specs/PHASE-5-APPROVAL-SEMANTICS.md#4-veto-windows-vs-synchronous-gates) §4 and aligned [`specs/PHASE-5-APPROVAL-SEMANTICS.md`](../../specs/PHASE-5-APPROVAL-SEMANTICS.md#6-recorded-design-defaults-val-human-coherence-acceptance-pending) §6 Decisions #2 and #8 with the shipped `v0.3.0` contract (Val's 2026-11-30 decision 4.2 option B):
     - All **6** `WindowCloseReason` values (`applied`, `vetoed`, `evidence_diverged`, `revalidation_failed`, `superseded`, `recovery_unresolved`) are enumerated consistently across §4 and §6.
     - The five standard reasons serialize as `ProposalWindowCloseAuditDetail` (nested in `ProposalApprovalAuditDetail::window_close` on `proposal_approved`, and directly on `proposal_rejected` and `proposal_vetoed`).
     - The sixth reason, `recovery_unresolved`, rides exclusively on the fourth terminal event `proposal_outcome_unresolved` and serializes as `OwnerAttestedCloseAuditDetail`; `ApplyAudit` remains separate write metadata.

These wording alignments keep `specs/PHASE-5-APPROVAL-SEMANTICS.md` internally consistent with `v0.3.0` `approval.rs`/`audit.rs` and `phase5_coherence_trace` without altering runtime behavior or closing Val's `#13`/`#14` human gates. All adjacent R4 maintainer-decision items listed in [2027-01-02-phase5-blocker-handoff.md](2027-01-02-phase5-blocker-handoff.md#adjacent-r4-maintainer-decision-items-preserved-read-only) (`AA-047`, `AA-076`/`AA-096`, `RFC-053/055/056/066/067/070`, `P0-001`, and `daemon-window-terminals.mjs` Finding #15) remain untouched pending maintainer disposition.

## 2. Live GitHub status addendum (audited `2027-01-02` UTC)

Superseding the snapshot issue states in §3–§4 of [2027-01-02-phase5-blocker-handoff.md](2027-01-02-phase5-blocker-handoff.md), the live GitHub state observed on `2027-01-02` UTC is:

| Reference | State (`2027-01-02` UTC) | Relevant gate / criterion | Observed status and remaining follow-up |
| --- | --- | --- | --- |
| [OpenCoven/coven-threads#177](https://github.com/OpenCoven/coven-threads/pull/177) | **MERGED** (`2027-01-02T17:32:16Z`) | Repo-local conformance & `#109` coverage | Merged by Val onto `origin/main` at commit `79b0095cc8001c185b4cee08fd00dee3c06554e9` (tree `f8a5f7fea3b1fe338c10c106643988cb329d1be5`), landing the first 5 commits (`c80a50b..bbfd8c8`). Post-merge maintainer handoff note with verified SHA and tree is pending on `#111`. |
| [OpenCoven/coven-threads#111](https://github.com/OpenCoven/coven-threads/issues/111) | **OPEN** (updated `2027-01-02T10:53:58Z`) | Native 30-day reliability window | **No native-reliability window is declared or active** and no source-hold exception is currently required for reviewed merges (normal Val merge approval still applies). Prior recorded `main` head on `#111` was PR `#175` (`4a3186ede1c4f355c766291a39a00d98e106f09b`, tree `043f0a599924ed77de00be9bbaaa9c0fe87eec27`); active pin remains Coven `36ca01e9d428585f371782d4c00d48aebb5c6624` (`e2e/native-daemon-scenarios.json` sha256 `7a94c837ff01b6c26459d991d691c9545956542293eaaa0c852bd361aab46719`). Every merge to `main` requires reporting the verified SHA and tree on `#111` for the designated collector. |
| [OpenCoven/coven-threads#91](https://github.com/OpenCoven/coven-threads/issues/91) | **OPEN** (updated `2026-12-30T16:52:59Z`) | Producer selection & coherence packet | Normal protected delivery authorized; no common Coven producer SHA selected yet (`coven#1901` remains an open entry blocker; `coven#2169` has since closed). |
| [OpenCoven/coven#2169](https://github.com/OpenCoven/coven/issues/2169) | **CLOSED** (`2027-01-02T16:07:47Z`) | **C4** — Exactly one terminal | Closed on `2027-01-02` via merged PR [#2358](https://github.com/OpenCoven/coven/pull/2358) (`c4c6ad68`); second-restore audit-row follow-up split to [OpenCoven/coven#2360](https://github.com/OpenCoven/coven/issues/2360). Threads' required pin in [`e2e/compatibility.toml`](../../e2e/compatibility.toml) is still `36ca01e9d428585f371782d4c00d48aebb5c6624`, so Criterion 4 remains open pending producer selection, repin, 3-OS replay evidence, and Val's rulings. |
| [OpenCoven/coven#2036](https://github.com/OpenCoven/coven/issues/2036) | **CLOSED** (`2026-12-13T06:13:33Z`) | **C2** — Final Gate 4 (daemon-side) | Closed via merged PR [#2037](https://github.com/OpenCoven/coven/pull/2037) (`e5172e52ec06c13ae71cdd238d19d2328ff2f99a`), verified on Linux/Windows/macOS; no-veto scheduler follow-up tracked in [OpenCoven/coven#2051](https://github.com/OpenCoven/coven/issues/2051). |
| [OpenCoven/coven-cave#6723](https://github.com/OpenCoven/coven-cave/issues/6723) | **OPEN** (updated `2026-12-30T16:53:39Z`) | **C6** — Minimum visibility & live Cave | Display PR [#7005](https://github.com/OpenCoven/coven-cave/pull/7005) (`2026-12-25`) is **merged**; `#6723` remains open for the [`specs/PHASE-4-CAVE-SURFACES.md`](../../specs/PHASE-4-CAVE-SURFACES.md) §2.5 contract amendment and three-browser compatibility/timing review + cost estimate before dispatch. |
| [OpenCoven/coven-host#42](https://github.com/OpenCoven/coven-host/pull/42) | **OPEN** (Draft, updated `2026-12-30T16:53:04Z`) | **C3** — Descriptor & writer authority | Unmerged draft at `0e84c6e5b21954ae019b345da108bdbe020874a9`; awaiting owner review and protected merge for Coven pin bump. |
| [OpenCoven/coven#1901](https://github.com/OpenCoven/coven/issues/1901) | **OPEN** (updated `2026-12-30T16:53:02Z`) | **C3** — Castle sync protected-name refusal | Active Phase-5 entry blocker: root refusal (`#1929`) merged, but waits on `coven-host#42` merge, Windows delivery (`#2038`), Coven pin integration, and preserving typed 409 `host_protected_path` across resolve modes. |
| [OpenCoven/coven#2003](https://github.com/OpenCoven/coven/issues/2003) | **OPEN** (updated `2026-12-12T07:10:56Z`) | **C3** — Windows folder-identity overlap | Backlog follow-up to `#1929`/`#1901` (unassigned). |

## 3. Reserved human gates (unchanged; never self-attest or close)

All four human/collector gates in [2027-01-02-phase5-blocker-handoff.md](2027-01-02-phase5-blocker-handoff.md#4-reserved-human-gates-never-self-attest-or-close) remain exclusively with Val or the designated `#111` collector:

1. **Common producer selection (`#91`):** Val names one full Coven commit SHA after `coven#1901` (with `coven-host#42`) and remaining entry prerequisites clear.
2. **Human coherence acceptance (`#13` / `threads-uqx.9`):** Val reviews the aligned `specs/PHASE-5-APPROVAL-SEMANTICS.md` §3.1 (`P5-019`) and §4/§6 (`P5-090`, `P5-103`) wording alongside the full 8-row packet rebuilt at the selected common Coven + Threads + Cave tuple and decides the open Criterion-4 and adjacent R4 rulings.
3. **Scoped freeze or reaffirmation (`#14` / `threads-uqx.10`):** Strictly follows `#13` acceptance.
4. **Native 30-day reliability window (`#111` designated collector):** Only the designated collector declares, checkpoints, or finalizes a 90/90 three-OS reliability series; after `#177` (and after any subsequent merge to `main`), the verified merge commit SHA and tree must be posted on `#111` for the collector.
