# coven-threads documentation

Threads checks authority over protected familiar surfaces. The Coven daemon authenticates requests, supplies live evidence and owns effects. Start with the question you need to answer.

| Reader | Start here | Continue with |
| --- | --- | --- |
| New to Threads | [What binds a writer to a surface?](concepts.md) | [Follow two proposals](architecture.md) |
| Operator | [Why was a change refused?](authority-model.md) | [Check requirements by channel](channels-and-strands.md) |
| Contributor | [Find the type and test](agent/code-map.md) | [Prove a daemon journey](testing/e2e-contract.md) |
| Reviewer | [Which revision was tested?](phases.md#current-decision) | [Read all eight criteria](phase-5-readiness.md) |

## Current status

The [compatibility manifest](../e2e/compatibility.toml) selects Coven `91777baf` with Threads `78318f9c` (0.4.0). Phases 0–4 retain their freezes. Phase 5 still needs evidence at a common set of revisions and Val’s [two decisions](phases.md#current-decision).

Earlier checkpoints are under [History](#history).

## Contracts and concepts

| Doc | What it covers |
|---|---|
| [concepts.md](concepts.md) | The vocabulary (Thread, Weave, Strand, Channel), the two-compaction contract, the five channel-survival invariants, the descriptor-vs-predicate anti-pattern. **Read this first.** |
| [architecture.md](architecture.md) | Where coven-threads sits in the stack, the end-to-end enforcement flow, the `ward_audit` table, relationship to RFC-0001 and the [Coven safety model](https://docs.opencoven.ai/docs/reference/safety). |
| [authority-model.md](authority-model.md) | Gate 4 fail-closed as a conformance requirement, the three verdicts (Permit / DegradeToProposal / Reject), the thread tension state machine and repair path. |
| [automation-authority-profile.md](automation-authority-profile.md) | Operation-specific automation authority, approvals, proposal-only downgrade, replay/TOCTOU, privacy, and portable vectors. |
| [channels-and-strands.md](channels-and-strands.md) | The four channels of load, the five strand types, which strands each channel structurally requires, WARD-C1–C7. |
| [seam-promotion-write-contract.md](seam-promotion-write-contract.md) | The integration contract between coven-memory promotion and the weave, for when promotion writes reach a guarded surface. Contract and conformance fixtures for a producer-to-daemon boundary. See the seam for runtime evidence scope. |
| [faq.md](faq.md) | Common questions about refusals, recovery and isolation. |
| [glossary.md](glossary.md) | Terms grouped alphabetically with links to the relevant checks. |

## Delivery and evidence

| Doc | What it covers |
|---|---|
| [phases.md](phases.md) | Phase 0 → 5 with honest status labels: what is frozen, what is implemented, what is active, what is blocked. |
| [Phase 5 readiness](phase-5-readiness.md) | Eight coherence criteria, the 0.3.0 Linux audit replay, and the remaining daemon and Cave evidence. |
| [strategy.md](strategy.md) | Workstream order, canonical owners, closure evidence, and release prerequisites. GitHub issues and Beads retain task status. |
| [E2E contract](testing/e2e-contract.md) | Real-daemon topology, eight required journeys, deterministic time, and blocker-closure evidence. |
| [Automation-authority differential](testing/automation-authority-differential.md) | How the Rust validator and the Node reference are compared over the profile's vectors, including text-level rewrites and both `serde_json` configurations. |
| [Native daemon reliability](testing/native-daemon-reliability.md) | The scheduled three-OS real-daemon matrix (#107) and what its artifacts do and do not establish. |
| [Native daemon evidence retention](testing/daemon-evidence-retention.md) | The read-only collector that archives exact native attempts for #110. |
| [Daemon evidence replay](testing/daemon-evidence-replay.md) | Counts the windows and typed closes inside a retained native attempt, offline. |
| [Recovery comparison](testing/recovery-comparison.md) | Compare reviewed committed daemon revisions offline and trace the next step for each window. |
| [Requalification runbook](testing/requalification-runbook.md) | How to rebuild the eight Phase 5 coherence rows at one chosen source combination for #91: entry conditions, tuple, runs, replay and record. |
| [Native daemon 30-day ledger](testing/native-daemon-window.md) | The #111 window ledger: qualification, census replay, and declaration limits. |
| [Core Nextest retention](testing/nextest-evidence-retention.md) | Retained core CI telemetry for #110, separate from the native window. |
| [Rust coverage baseline](testing/rust-coverage-baseline.md) | The source-bound coverage measurement for #109 and why it sets no floor. |
| [Memory provenance evaluation](testing/memory-provenance-evals.md) | Offline ClickBench-style dynamic-memory provenance evaluation (D1–D6, 3 baselines, 12 mutation kills) and cross-repo benchmark integration blueprint. |
| [Dated reviews and evidence](reviews/README.md) | Index of every dated review, decision record, handoff and coherence packet. These records are immutable. |
| [Plans and design specs](superpowers/README.md) | Implementation plans and design specs, with their delivery status. |
| [Diagrams](diagrams/README.md) | What each architecture diagram shows, its sources, and how to regenerate it. |
| [Design tokens](design/README.md) | The pinned OpenCoven palette that the diagrams, website and slide deck use, the diagram roles, and how to refresh it. |

## Working in this repository

| Doc | What it covers |
|---|---|
| [Code map](agent/code-map.md) | Every module, test, example and script: what it does, its spec section, whether it is protected, and the narrowest command that proves a change. Checked against the tree by `scripts/code-map-check.mjs`. |
| [Worktrees and branches](contributing/worktrees-and-branches.md) | Branch names, where worktrees live, ownership and locks, and the read-only cleanup audit. |

## Who this is for

- **Operators / principals** who want to understand what protects a familiar's identity surface and what the failure modes look like.
- **Contributors** who need the vocabulary bound correctly before touching code (start with [concepts.md](concepts.md); the metaphor-referent binding rule is not optional).
- **Reviewers** checking conformance claims against RFC-0001 §5.

## Normative sources

These docs are descriptive. When they disagree with a normative source, the source wins, in this order:

1. **RFC-0001** (`familiar-contract/rfcs/RFC-0001-familiar-contract.md`) governs familiar identity and Ward requirements.
2. **Frozen or active decision records under `specs/`** govern Threads semantics, including the Phase-5 and versioned automation authority contracts.
3. **Public Rust contracts and conformance vectors** in `crates/coven-threads-core` define the implementation surface.
4. **Explanatory material under `docs/`** describes those contracts without amending them.

The `coven-grimoire` Ward Layer Spec Brief §9 is the cited canonical home of WARD-C1–C7. `coven/docs/SAFETY-MODEL.md` describes the daemon boundary; it does not replace the source precedence above.

Diagrams in `diagrams/` are legibility aids derived from the design doc; they are not authoritative (see `diagrams/README.md`).

## History

These checkpoints are kept as they were written. They are not current status.

### January 2027 release checkpoint

**January 2, 2027 · Threads 0.4.0.** [PR #176](https://github.com/OpenCoven/coven-threads/pull/176) landed as [`8107232e`](https://github.com/OpenCoven/coven-threads/commit/8107232e1970860007523671663f456f4fd41daa), tagged `v0.4.0`. The pinned daemon at Coven `91777baf` uses the same library source via `78318f9c`. Three automation-authority results are stricter: a rejected or degraded decision grants nothing, a revocation that has no run or a completed one accepts a single disposition, and a rejection or expiry before approval must name its request's run. The audit schema stays `current_v030`. **Phase 5 remains active**, and this release closes none of its criteria. The [eight-criterion assessment](phase-5-readiness.md) was made at 0.3.0. It separates release evidence from the [earlier pin replay](reviews/2026-12-11-t-main-pin-addendum.md) and [candidate rehearsal](reviews/2026-12-10-requalification-rehearsal.md). Writer coverage, recovery and live Cave evidence remain open before Val’s coherence and freeze decisions. See the [delivery ledger](phases.md#current-decision).

The [October 30 decision handoff](reviews/2026-10-30-coherence-decision-handoff.md) consolidates all eight criteria, #100/#86 wording and residual decisions, later native durability evidence and the newer Cave repin limits. It prepares Val’s review without adopting the proposed wording or accepting #13/#14.

### Historical status checkpoint (2026-10-01 UTC)

- **Phase 0 (design) — `[FROZEN]`.** The design doc `specs/PHASE-0-DESIGN.md` is frozen at v0.2 (2026-07-14, tag `v0.2-phase0-design`), with Nova sign-off and an RFC-0001 §5 round-trip verified.
- **Phases 1–2: `[FROZEN; IN RELEASE TAG]`; Phase 3: `[ENGINEERING FROZEN]`.** Coven `v0.4.3` included the daemon integration at Threads `c102844`; the latest published release, `v0.4.4`, pins `0021fd2`. This is release-source provenance, not verification of deployed configuration or current-checkout compatibility. Phase 3 retains the decided `.weave` envelope and lossy one-way `.af` export semantics.
- **Phase 4: `[FROZEN]` (2026-07-17).** The four Cave surfaces and their recorded human gates are complete under `threads-986.17`. The daemon-adapter follow-up `threads-v3g` and degraded-familiar follow-up `threads-k9s` are closed. See the delivery ledger for merge evidence.
- **Phase 5: `[ACTIVE]`.** Identity, protected-route, and seven-scenario retired-corpus engineering are accepted in OpenCoven/coven#885, OpenCoven/coven#887, and OpenCoven/coven#888. Val closed OpenCoven/coven#886 on 2026-09-17 on the 2026-09-15 read-only census of the maintainer workstation profile, the only inspected deployed profile, which holds zero opened veto windows ([maintainer decisions](reviews/2026-09-17-maintainer-decisions.md)). The native follow-ups OpenCoven/coven#1047, #1050, and #1051 closed by 2026-09-20, and live Cave acceptance is accumulating its 30-day window in OpenCoven/coven-cave#5256 ([status reconciliation](reviews/2026-10-01-status-reconciliation.md)). Under the [adopted solo-maintainer policy](../specs/PHASE-5-SOLO-MAINTAINER-REVIEW.md), Val may author and self-review; agent evidence supplies neither Val's coherence acceptance nor the subsequent scoped freeze. See the [engineering handoff](reviews/2026-09-13-engineering-acceptance.md), [phases.md](phases.md), and [the E2E contract](testing/e2e-contract.md).

Baseline `main` protection is active under the [authorized solo-maintainer policy](../CONTRIBUTING.md#solo-maintainer-merge-policy). The separate privacy job and four-target pinned-daemon lane are required checks. The latest-main schedule remains advisory. The Automation Authority Profile v1 is a separate shipped schema/reference-validator contract, not evidence of daemon adoption or a replacement for the Rust gate.

These docs describe frozen and active contracts without amending them. Use the [delivery strategy](strategy.md) for sequencing, the [ledger](phases.md) for delivery evidence, and the [dated readiness review](reviews/2026-09-11-landscape-and-readiness.md) for findings and remaining acceptance obligations. The [September 14 reliability handoff](reviews/2026-09-14-native-reliability.md) records the later fixture corrections, accepted diagnostics, and the native causes that were unresolved at that checkpoint, without replacing the root acceptance record.

### Historical plans and reports

The [July status report](STATUS-2026-07-15.md), [ApplyAudit design](superpowers/specs/2026-07-19-apply-audit-migration-repair-design.md), and [ApplyAudit implementation plan](superpowers/plans/2026-07-19-apply-audit-migration-repair.md) preserve earlier checkpoints. Do not execute their completed tasks or treat their old counts as current acceptance. Rendered diagrams, the PDF, and slides are explanatory snapshots, not release evidence.
