# FAQ

What protects a familiar when a request fails or a write is interrupted? Start with the daemon’s authority boundary, then check the evidence it retained.

For a specific incident, jump to [crash recovery](#what-happens-if-the-daemon-crashes-mid-check), [direct filesystem access](#can-a-familiar-bypass-the-gate-by-writing-files-directly) or [veto windows](#how-do-veto-windows-preserve-gate-4-fail-closed). Use the [source order](README.md#normative-sources) to resolve disagreements.

## Why not just make SOUL.md read-only at the filesystem level?

Filesystem permissions limit which processes can write a file. A Ward decision also depends on who is acting, the target, the channel and the evidence for this change.

Even a pristine file can be misrepresented in the working context after compaction. The [Forced requirements](channels-and-strands.md#forced) protect that projection. [Serialization](channels-and-strands.md#serialization) carries the contract across an export and import. A permission bit alone cannot do either job.

The pinned daemon refuses protected targets on the ordinary edits route before staging. A body-supplied key fingerprint carries no principal authority. The [enforcement flow](architecture.md#the-end-to-end-enforcement-flow) explains the typed check and the resulting daemon actions. OS permissions and process isolation enforce the separate path boundary required by RFC-0001 §5.1.

## How is this different from Ward?

[RFC-0001 §5](architecture.md#relationship-to-rfc-0001-and-to-ward) defines the Ward requirements. The daemon enforces them, using Threads for typed validation. The RFC takes precedence if the implementation disagrees.

Coven `v0.4.3` includes an early integration. The [engineering handoff](reviews/2026-09-13-engineering-acceptance.md) scopes later identity, protected-proposal and retired-corpus evidence to `226bfcc8`. Check [current evidence](phases.md#current-decision) separately.

## Why isn't it `.af`-compatible?

The [Phase 3 decision](../specs/PHASE-3-PORTABILITY.md#6-decision-record) selects the `.weave` envelope for authority round trips. The exporter checks required serialization markers and records the contract hash. The surface-payload exporter also checks the supplied bytes against the recorded content hashes. Import checks the artifact and returns portable data for a runtime adapter to bind to live authority. C7 requires equivalent protected bindings and tension or a visible failure. [Portability implementation](../crates/coven-threads-core/src/portability.rs) · [C7 regression suite](../crates/coven-threads-core/tests/c7_roundtrip.rs)

Threads also provides a lossy, one-way `.af` export for handoff. The Phase 3 decision records the Letta format limitations observed in July 2026. Treat the `.af` output as a data export and use `.weave` when authority must survive serialization.

## What happens if the daemon crashes mid-check?

A crash during pure Threads validation leaves the target bytes untouched. The wrapper `validate_fail_closed` converts a panicking predicate into a typed rejection. Before retrying, establish whether the request reached the write path.

An interruption during the later filesystem or audit operation is a separate recovery case. The daemon reconciles durable apply intent, observed bytes and audit rows after restart. Some histories require quarantine or owner action. A `recovery_unresolved` close means the target may have been written. Never infer a safe retry from that close. A read-only census result records what was observed. See the [audit lifecycle](architecture.md#the-audit-lifecycle) and the [current Phase 5 evidence](phases.md#current-decision).

## Is this a policy engine?

Threads implements a fixed set of checks for familiar surfaces. The [predicate](concepts.md#the-descriptor-vs-predicate-anti-pattern) is reviewed Rust code. Tools can display its descriptor, but the predicate decides whether the proposed state is coherent.

## Can a familiar bypass the gate by writing files directly?

**Within a conforming deployment:** RFC-0001 §5.1 requires that familiar-controlled processes have no write path to the authority surface, cannot restart the authority process, and cannot bypass the gates. The daemon must enforce those requirements with authentication, live validation, and process/filesystem isolation. Calling the public Threads library from familiar-controlled code grants no daemon authority. Library placement alone does not establish isolation, and the [Phase-5 findings](phases.md) remain relevant to runtime conformance.

**Where a process has independent filesystem access**, it can bypass the daemon's request path. For surfaces covered by baseline verification, a later gated request can detect changed bytes and refuse or report the drift. This evidence is scoped to the verified surface and route. Preventing out-of-band writes requires deployment isolation. The [real-daemon drift journey](testing/e2e-contract.md#j3--out-of-band-drift) describes what the test must observe.

## What's the difference between a Thread and a mutation request?

Different lifetimes, different roles — roughly the difference between a *standing relationship* and a *single event*.

A **Thread** is durable: the authority relationship from one protected surface to one writer, constructed once (with its strands committed), persisting across sessions, carrying tension state that evolves under load. It answers: *who may write this surface, under what channels, backed by what commitments, and is that relationship currently intact?*

A **`MutationRequest`** describes one attempted write through `surface`, `writer`, `channel`, and optional `identity_context` (`validate.rs`). Structural-only patterns ignore the identity context; identity-aware patterns reject absent, stale, or inconsistent evidence. The request exists for one gate check and resolves to one verdict.

The request names a `(surface, writer)` pair. The validator checks its binding, channel coverage, tension, required strands, and contextual weave coherence. An unbound writer or uncovered channel rejects; a fray on a covered channel degrades without granting a write. `Permit` requires all applicable checks to pass. The request carries no authority of its own, and staging cannot bypass later checks. See [the verdict conditions](authority-model.md#how-tension-contributes-to-the-verdict).

## Why call it a "weave" and not just a "policy set"?

A Weave joins authority relationships under one predicate. A writer might hold a valid thread on one surface while the combined identity would violate a rule across several files. [Concepts](concepts.md#weave--the-enforced-pattern-of-threads) explains how the predicate distinguishes local degradation from a broken weave.

## Why is ApprovalPath not derived from Channel?

The channel identifies the load. The approval path identifies the required ceremony. For example, changing indentation is a mutation whether the Ward requires a person’s approval or permits automatic regression checks. A protected memory proposal stops before either ceremony. See [the two requests](architecture.md#the-end-to-end-enforcement-flow).

## How do veto windows preserve Gate-4 fail-closed?

An opened window requires elapsed deadline and minimum visibility, absence of veto or supersession, and matching live evidence before apply. Gate 4 rechecks current authority and the canonical diff immediately before the conditional write. The replay hash covers the materialized diff and region evidence, with identity and writer evidence checked separately. UI visibility and veto reachability are verified at the selected Cave producer.

An opened window requires exactly one typed terminal close. Deadline expiry triggers replay, and mismatch or unavailable authoritative evidence refuses apply. The [architecture](architecture.md#the-audit-lifecycle) lists the close reasons: the 0.2.0 vocabulary and the owner-attested `recovery_unresolved` that 0.3.0 adds for an outcome that cannot be determined. The [delivery ledger](phases.md#current-decision) tracks recovery evidence.

## Why are surface regions not threads?

Regions classify changes within a surface. A thread binds that surface to a writer.

A `SurfaceRegion` is a typed semantic area — "tool defaults", "heartbeat behavior", "execution prompt" — that may cut across files, or share a file with other regions, which is exactly why Phase 2's path-glob tiers couldn't see it. But naming a region does not grant it authority: a region label is a descriptor unless a predicate maps bytes to that region deterministically, and the daemon can replay that mapping at apply time (the Phase-0 predicate-vs-descriptor discipline, applied above `SurfaceId`). So `SurfaceRegionPredicate::materialize` must be a pure function of the `MaterializedDiff` — no Cave state, no agent self-report, no stale metadata — and its `RegionEvidence` is folded into `evidence_replay_hash` for Gate-4 deadline replay.

Making every region a thread on day one would proliferate threads detached from source-authoritative surfaces — the thing threads exist to be bound to. So threads stay source-bound, and region evidence rides on `ProposalClassification` instead. A region is promoted to thread status only when it has a stable source-authoritative projection, and promotion or reclassification applies **forward only**: retroactive projection would corrupt the authority trail with apparently-authored writes from before the promotion decision.

## Where does the Phase-5 scheduler live?

The [Coven scheduler](https://github.com/OpenCoven/coven/blob/91777baf244f41028c58e661c1ebe1eee71d156d/crates/coven-cli/src/proposal_scheduler.rs) runs inside the daemon.

Threads defines the typed approval paths and their wire labels, veto windows, proposal classifications, evidence hashes, close reasons, surface regions and identity predicates. Version 0.3.0 adds the [owner-attested close](architecture.md#the-audit-lifecycle) for a held window whose outcome is unknown. Coven authenticates the owner, classifies incoming proposals, runs the scheduler, revalidates before apply and persists audit records in `coven.sqlite3`. Cave displays the result and forwards decisions.

Phase 5 remains **active, not frozen**. The upstream RFC dependencies have landed. Closure still requires historical audit disposition, broader live-daemon acceptance, Val's human coherence acceptance, and a subsequent scoped freeze/reaffirmation under the [adopted solo-maintainer policy](../specs/PHASE-5-SOLO-MAINTAINER-REVIEW.md). Agent review remains evidence, not a second human approval. See [the delivery ledger](phases.md) for current evidence and blockers.
