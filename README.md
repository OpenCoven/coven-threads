# coven-threads

The Coven daemon authenticates a caller and owns the write. It imports `coven-threads-core` to check whether a writer has authority over a protected surface.

[Learn the concepts](docs/concepts.md) · [Trace two requests](docs/architecture.md) · [Look up channel requirements](docs/channels-and-strands.md) · [Check the evidence](docs/phases.md#current-decision)

## What this is

Threads is OpenCoven’s protected-authority validator. The Ward defines the rules. The daemon checks live inputs and calls the library for a typed verdict. A proposal to replace protected `MEMORY.md` stops before staging. A separate, eligible formatting change can enter review.

![The Coven daemon contains the Threads validator.](docs/diagrams/stack.png)

*RFC-0001 §5.1 requires familiar-controlled processes to have no independent write path.* [Full-size diagram](docs/diagrams/stack.png)

RFC-0001 §5 takes precedence. A conforming daemon must recheck the live Ward and canonical diff at Gate 4 immediately before apply. The [ledger](docs/phases.md) separates these requirements from observed behavior.

## Documentation

User-facing docs live in [`docs/`](docs/README.md):

- [Concepts](docs/concepts.md) — the vocabulary (Thread, Weave, Strand, Channel), the two-compaction contract, the descriptor-vs-predicate anti-pattern. **Read this first.**
- [Architecture](docs/architecture.md) — where this layer sits, the enforcement flow, the `ward.audit` store.
- [Authority model](docs/authority-model.md) — fail-closed, the three verdicts, the tension state machine.
- [Automation Authority Profile](docs/automation-authority-profile.md) — operation-specific permit / approval / proposal / reject decisions, replay-safe approval evidence, and portable vectors.
- [Channels and strands](docs/channels-and-strands.md) — the four channels, the five strand kinds, WARD-C1–C7.
- [Phases](docs/phases.md) — what is frozen, what is implemented, what is active, what is blocked.
- [Delivery strategy](docs/strategy.md): ordered workstreams, owners, acceptance evidence, and release gates.
- [Readiness review](docs/reviews/2026-09-11-landscape-and-readiness.md): the dated documentation audit and engineering recommendations for #13, #31, #40, and #46.
- [FAQ](docs/faq.md) · [Glossary](docs/glossary.md)

The frozen design doc is [`specs/PHASE-0-DESIGN.md`](specs/PHASE-0-DESIGN.md); the docs describe it and never amend it.

The versioned Automation Authority Profile is [`specs/AUTOMATION-AUTHORITY-PROFILE-v1.md`](specs/AUTOMATION-AUTHORITY-PROFILE-v1.md), with closed schemas, a Node-core reference validator, and its mandatory exact conformance manifest under [`profiles/automation-authority/v1/`](profiles/automation-authority/v1/). Threads defines the authority decision; Coven still owns scheduling, persistence, final dispatch, and effects.

## How enforcement works

Coven accepts requests over same-user local IPC. Its Rust daemon resolves live authorization, the Ward and materialized targets, then calls Threads for typed validation where the route requires it. The daemon owns writes, staging and audit. [Coven safety model](https://docs.opencoven.ai/docs/reference/safety) · [Threads architecture](docs/architecture.md)

![A protected proposal follows the refusal path.](docs/diagrams/enforcement.png)

*Eligible proposals wait for the required approval path. A refusal never reaches staging.* [Full-size diagram](docs/diagrams/enforcement.png)

## The weaving metaphor

- A **Thread** binds one protected surface to one writer.
- A **Weave** checks those relationships together under a predicate.
- A **Strand** carries a commitment such as a content hash.
- A **Channel** names the load a relationship must survive.

![A Weave groups the enforcing predicate and a Thread.](docs/diagrams/weave-thread-strand.png)

*The predicate decides coherence. The descriptor is for display.* [Full-size diagram](docs/diagrams/weave-thread-strand.png)

![Holds and Frayed can transition to Snapped.](docs/diagrams/thread-tension-state.png)

*Verify a repair to restore a frayed binding. A snap requires a new binding.* [Full-size diagram](docs/diagrams/thread-tension-state.png) · [State and channel answers](docs/authority-model.md#the-thread-tension-state-machine)

## The four invariants this layer must preserve

The [Phase 0 design](specs/PHASE-0-DESIGN.md) §3.3 connects four requirements. [Concepts](docs/concepts.md#the-five-channel-survival-invariants) also covers source-authoritative retrieval.

1. **Identity-as-memory-property** — the identity surface is a typed layer of memory, not a runtime configuration; threads bind to typed surfaces at construction time.
2. **Structural mutation authority** — the gate is external to the familiar; the familiar cannot cooperate its way past it. Enforcement is Rust-side, daemon-called.
3. **Two-compaction contract** — deliberate memory compaction (dreaming) and forced context compaction are distinct channels with distinct survival requirements; WARD-C1–C6 govern the forced channel.
4. **Survives serialization (WARD-C7)** — the authority contract must round-trip across export/import, or fail visibly. Numbered seventh so its lineage from C1–C6 stays legible; canonical home for C1–C7 jointly is the `coven-grimoire` Ward Layer Spec Brief §9.

![Minimum evidence by channel.](docs/diagrams/channel-strand-matrix.png)

*Deliberate requires consent, Forced needs a content hash and manifest entry, Serialization needs a marker and Mutation needs a content hash.* [Full-size diagram](docs/diagrams/channel-strand-matrix.png)

## Phase plan

Phases 0–4 retain their freezes. Phase 5 is active. The [current compatibility manifest](e2e/compatibility.toml) selects Coven `91777baf` with committed Threads `78318f9c` (0.4.0). See the [delivery ledger](docs/phases.md#current-decision) for evidence and the decisions reserved to Val.

- **Phase 0 — design doc + beads scaffolding + repo skeleton.** ✅ **FROZEN v0.2** (2026-07-14, tag `v0.2-phase0-design`). Nova sign-off; RFC-0001 §5 round-trip verified. No enforcement code, by design.
- **Phase 1: core crate.** `[FROZEN; IN RELEASE TAG]`. `coven-threads-core` provides typed validation and conformance vectors. Coven `v0.4.3` imports revision `c102844`; `v0.4.4` imports `0021fd2`. Neither automatically tests this checkout. `threads-986.18` is closed.
- **Phase 2: daemon integration.** `[FROZEN; IN RELEASE TAG]`. Contracts in `audit.rs` and `staging.rs` are consumed by the integration from OpenCoven/coven#382. Beads `.14`, `.20`, and `.19` are closed; later Phase-5 acceptance is tracked separately.
- **Phase 3 — portability contract.** C7 round-trip semantics implemented and tested (`portability` module + 17-test round-trip suite); the interchange envelope is **decided** (`threads-986.16` closed): **Shape B (`.weave`) canonical, plus a lossy one-way `.af` exporter** — see the §6 decision record in `specs/PHASE-3-PORTABILITY.md`.
- **Phase 4: cockpit integration.** `[COMPLETE; FROZEN 2026-07-17]`. The weave rail, thread pane, strand inspector, and proposal flow landed in OpenCoven/coven-cave#3223 with the recorded human gates. The daemon-adapter follow-up (`threads-v3g`) and degraded-familiar follow-up (`threads-k9s`) are also closed. New Phase-5 live-daemon acceptance remains separate.
- **Phase 5: approval semantics.** `[ACTIVE]`, not frozen. `ApprovalPath` and `Channel` remain independent; delayed apply requires live evidence replay and exactly one typed terminal close. The finite identity, protected-route, and retired-corpus obligations (`threads-okc`, `threads-dgg`, and `threads-zav`) are closed. `threads-980` closed on 2026-09-17 with OpenCoven/coven#886 (Val's disposition on the 2026-09-15 census of the maintainer workstation profile, the only inspected deployed profile, which found no opened windows). The [engineering handoff](docs/reviews/2026-09-13-engineering-acceptance.md) records exact acceptance and remaining work. The native follow-ups OpenCoven/coven#1047, #1050, and #1051 closed by 2026-09-20: #1051 after a measured bounded repair (#1132) and three green `main` runs, while #1047 closed on no-recurrence evidence with no measured repair ([status reconciliation](docs/reviews/2026-10-01-status-reconciliation.md)). Cave completed the #5256 visibility window at its reviewed producer. The [current decision and source evidence](docs/phases.md#current-decision) are in the delivery ledger.

### January 2027 release checkpoint

**January 2, 2027 · Threads 0.4.0.** [PR #176](https://github.com/OpenCoven/coven-threads/pull/176) landed as [`8107232e`](https://github.com/OpenCoven/coven-threads/commit/8107232e1970860007523671663f456f4fd41daa), tagged `v0.4.0`. The pinned daemon at Coven `91777baf` uses the same library source via `78318f9c`. Three automation-authority results are stricter: a rejected or degraded decision grants nothing, a revocation that has no run or a completed one accepts a single disposition, and a rejection or expiry before approval must name its request's run. The audit schema stays `current_v030`. **Phase 5 remains active**, and this release closes none of its criteria. The [eight-criterion assessment](docs/phase-5-readiness.md) was made at 0.3.0. It separates release evidence from the [earlier pin replay](docs/reviews/2026-12-11-t-main-pin-addendum.md) and [candidate rehearsal](docs/reviews/2026-12-10-requalification-rehearsal.md). Writer coverage, recovery and live Cave evidence remain open before Val’s coherence and freeze decisions. See the [delivery ledger](docs/phases.md#current-decision).

## Anti-goals

- **Not a general-purpose policy engine.** This is a *typed* authority layer for OpenCoven familiar surfaces. Reusability is a nice-to-have; typed correctness is the goal.
- **Not a runtime implementation.** Threads owns the `.weave` portability contract and lossy one-way `.af` export. Coven owns runtime adoption and effects; an imported artifact grants no authority by itself.
- **Not `.af`-compatible.** Documented divergence, source-verified 2026-07-14: Letta's `CoreMemoryBlockSchema` has no protection field and runtime `read_only` is stripped at export — silent downgrade on import is exactly what WARD-C7 refuses. See [docs/faq.md](docs/faq.md#why-isnt-it-af-compatible).

## Related

- [Coven safety model](https://docs.opencoven.ai/docs/reference/safety) — daemon authority and operations
- [Familiar Contract RFC-0001 §5](https://github.com/OpenCoven/familiar-contract/blob/bcaa5df8636d25ea334bf0c376ca890194c3cb2f/rfcs/RFC-0001-familiar-contract.md#5-the-ward) — normative Ward requirements
- [Ward Layer Spec Brief §9](https://github.com/OpenCoven/coven-grimoire/blob/98dce364aff520a7eec62426d9b3a1503f882898/articles/drafts/2026-06-24-ward-layer-spec-brief.md#9-the-compaction-interlock--protecting-identity-across-a-lossy-editable-surface-rewrite) — WARD-C1–C7 and the compaction interlock
- `research/synthesis/memory-layer-comparison-opencoven-openclaw-hermes-2026-07-13.md` — comparative context

---

_First commit: 2026-07-14. Repo scaffolded in Phase 0 evening session with Val's greenlight._

## Repository notes

The [license](LICENSE) and Cargo metadata specify MIT. The frozen design retains an older Apache-2.0 plan. Reconciliation requires a maintainer decision.

Sage and Echo led the design, Nova and Sage coordinated assignments, and Cody owned the Phase 1 crate work. See the [code map](docs/agent/code-map.md) for current modules and tests.
