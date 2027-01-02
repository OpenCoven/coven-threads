# Glossary

A Thread binds a surface to a writer. A Weave checks the pattern across those bindings. Look up the exact name from a verdict, approval or audit record below.

## A–C

- **Advisory probe (`AdvisoryProbeResult`)**: a model-judgment signal (semantic drift, confidence score, pattern match) collected in `AdvisoryProbes`; Gate-3 supplementary evidence only, structurally never authoritative and never a fallback authority for a gated path (Phase 5). → [Phase-5 decisions](../specs/PHASE-5-APPROVAL-SEMANTICS.md#6-recorded-design-defaults-val-human-coherence-acceptance-pending)
- **`ApprovalPath`**: the promotion ceremony for a proposal-eligible target: `AutoRegression`, `FamiliarCoherence`, `HumanApproval`, or `HumanApprovalWithRationale`; orthogonal to `Channel` and never derived from it. Protected targets cannot be promoted through this pipeline. → [Approval paths](../specs/PHASE-5-APPROVAL-SEMANTICS.md#31-approval-paths-gate-policy-over-existing-channels)
- **`ApprovalPathKind`**: the field-free variant of `ApprovalPath`, used to validate the label round-trip; the display labels `auto` / `familiar_review` / `human_review` / `human_required` are a daemon wire contract, rejected at load on drift (Phase 5). → [Phase-5 decisions](../specs/PHASE-5-APPROVAL-SEMANTICS.md#6-recorded-design-defaults-val-human-coherence-acceptance-pending)
- **AuditTrail (strand)** — provenance strand: first-seen timestamp plus a reference into the `ward.audit` event log. → [Channels and strands](channels-and-strands.md#audittrail)
- **Channel** — (*axis of load a thread must hold under*): `Deliberate`, `Forced`, `Serialization`, or `Mutation`. → [Concepts](concepts.md#channel--the-axis-of-load)
- **ContentHash (strand)** — hash commitment to a protected surface's content; structural floor on `Mutation` and `Forced`. → [Channels and strands](channels-and-strands.md#contenthash)
- **Coven Cave**: the cockpit UI that renders weaves, threads, and strands, and forwards proposal approvals (Phase 4, frozen 2026-07-17; OpenCoven/coven-cave#3223). It is not approval authority. See [Phase 4](phases.md#phase-4--coven-cave-ux-complete-frozen-2026-07-17).
- **`coven` daemon** — the shipped Rust trust boundary; every client is untrusted for enforcement purposes (`coven/docs/SAFETY-MODEL.md`). → [Architecture](architecture.md#where-coven-threads-sits)

## D–F

- **`DegradeToProposal` (verdict)**: a fray on a covered channel or a missing required strand kind; no direct write. The daemon may stage proposal-eligible targets, but MUST reject proposals touching protected surfaces. → [Authority model](authority-model.md#degradetoproposal)
- **Delayed apply** — the only permitted veto-window semantics: the proposal stages pending-visible, and the daemon writes only after the deadline and minimum-visible floor elapse, the proposal remains free of veto or supersession, and live revalidation succeeds; provisional apply (write-then-rollback) is forbidden (Phase 5). → [PHASE-5-APPROVAL-SEMANTICS.md](../specs/PHASE-5-APPROVAL-SEMANTICS.md#4-veto-windows-vs-synchronous-gates)
- **Deliberate (channel)** — familiar-initiated, principal-gated compaction (promotion, dreaming, flush); the consented half of the two-compaction contract. → [Channels and strands](channels-and-strands.md#deliberate)
- **Descriptor** — see *PatternDescriptor*.
- **Dreaming sweep** — the consented, curated memory consolidation that flows through the gates as a proposal; contrast auto-compact. → [Concepts](concepts.md#the-two-compaction-contract)
- **`evidence_replay_hash`**: BLAKE3 commitment on `ProposalClassification` over materialized diff and region evidence. The daemon also verifies identity and writer binding on the final live authority path. See [replay requirements and implementation limits](faq.md#how-do-veto-windows-preserve-gate-4-fail-closed).
- **Fail-closed** — every unknown (surface, thread, channel, panic) resolves to `Reject`; a conformance requirement per RFC-0001 §5.4, not a feature. → [Authority model](authority-model.md#fail-closed-is-a-conformance-requirement-not-a-feature)
- **Forced (channel)** — runtime-initiated context compaction with no familiar cooperation available; governed by WARD-C1–C6. → [Channels and strands](channels-and-strands.md#forced)
- **`Frayed` (tension state)**: a recorded strand failure, repairable in place; MUST surface to the operator. It yields `DegradeToProposal` on a covered channel; an uncovered channel rejects. → [Frayed threads](authority-model.md#frayed)

## G–M

- **Gate 4** — RFC-0001 §5.4's final canonical diff check before apply; the real security boundary; MUST NOT be skippable. → [Authority model](authority-model.md#fail-closed-is-a-conformance-requirement-not-a-feature)
- **Gate-shaped receiver**: what coven-threads is to the daemon: the typed entry point (`validate_fail_closed`) for identity-surface mutation requests. → [Architecture](architecture.md#where-coven-threads-sits)
- **`Holds` (tension state)**: no recorded fray or snap. A permit still requires writer binding, channel coverage, structural strand requirements, and acceptable contextual weave coherence. → [Holds](authority-model.md#holds)
- **IdentityInvariantDeclaration / IdentityInvariantSet** — a typed declaration compiled from a retired Ward v0.1 identity string (name, person, pronouns, purpose, Coven membership), and the set that compiles declarations into predicate-authoritative checks; unsupported declarations fail closed, and the strings themselves are never authority (Phase 5). → [PHASE-5-APPROVAL-SEMANTICS.md](../specs/PHASE-5-APPROVAL-SEMANTICS.md#2-carry-forward-vs-deliberately-dead)
- **Loom** — what Ward's four gates are in weave vocabulary: the fixed structure threads run through — gates are not threads. → [Concepts](concepts.md#thread--an-authority-relationship)
- **ManifestEntry (strand)** — membership in an external, Merkle-rooted hash manifest; the reference point that survives when the context window itself is under threat. → [Channels and strands](channels-and-strands.md#manifestentry)
- **MaterializedDiff** — the computed before/after state of every surface a proposal would modify; the *only* input a surface-region predicate may see (pure function, replayable at the Gate-4 deadline) (Phase 5). → [PHASE-5-APPROVAL-SEMANTICS.md](../specs/PHASE-5-APPROVAL-SEMANTICS.md#3-mapping-sketches-inside-the-frozen-metaphor)
- **Mutation (channel)** — the default write path: direct client mutation via the daemon; every thread holds under it or the daemon rejects. → [Channels and strands](channels-and-strands.md#mutation)
- **`MutationRequest`**: one attempted write carrying `surface`, `writer`, `channel`, and optional `identity_context`; it grants no authority of its own. → [Requests and threads](faq.md#whats-the-difference-between-a-thread-and-a-mutation-request)

## N–R

- **`NotCovered`** — the thread does not cover the requested channel. Even a complete strand set cannot substitute for coverage. → [Channel checks](channels-and-strands.md#how-channels-and-strands-compose)
- **PatternDescriptor** — the *derived*, non-authoritative structural summary of a pattern predicate, for humans and tools; MUST NOT be gated on. → [Concepts](concepts.md#the-descriptor-vs-predicate-anti-pattern)
- **PatternPredicate** — the *authoritative* coherence test over a weave's threads; enforcement gates on the predicate, never the descriptor. → [Concepts](concepts.md#the-descriptor-vs-predicate-anti-pattern)
- **`Permit` (verdict)**: writer bound, thread holds under the channel with required strands, and contextual weave coherence accepts the target. The daemon owns the authorized write and audit, not the library. → [Permit](authority-model.md#permit)
- **ProposalClassification** — the append-only record produced at proposal intake: channel, affected surfaces and regions, path-tier floor, required `ApprovalPath`, and `evidence_replay_hash`; the type ships in `coven-threads-core`, the classifying scheduler is daemon-owned (Phase 5). → [PHASE-5-APPROVAL-SEMANTICS.md](../specs/PHASE-5-APPROVAL-SEMANTICS.md#3-mapping-sketches-inside-the-frozen-metaphor)
- **Protected surface** — an identity-bearing file or field (SOUL.md, MEMORY.md, identity fields) that threads bind to as a typed surface. → [Concepts](concepts.md#thread--an-authority-relationship)
- **RegionEvidence** — the output of `SurfaceRegionPredicate::materialize`: which region a diff touched, its tier floor, and deterministic replay bytes; feeds `ProposalClassification` and the Gate-4 deadline replay (Phase 5). → [PHASE-5-APPROVAL-SEMANTICS.md](../specs/PHASE-5-APPROVAL-SEMANTICS.md#3-mapping-sketches-inside-the-frozen-metaphor)
- **Reject (verdict)** — the mutation must not happen; always carries a typed, audit-legible reason. → [Authority model](authority-model.md#reject)
- **Repair** — restoring a frayed strand in place (thread returns to Holds); a snapped thread instead requires a fresh authority ceremony. → [Authority model](authority-model.md#the-thread-tension-state-machine)

## S–T

- **Serialization (channel)** — export/import round-trip, format-mediated, Ward-external; governed by WARD-C7. → [Channels and strands](channels-and-strands.md#serialization)
- **SerializationMarker (strand)** — the C7 strand: format version + contract hash committing to the serialization contract; required on `Serialization`-channel threads. → [Channels and strands](channels-and-strands.md#serializationmarker)
- **Signature (strand)** — signing-key commitment: provenance that survives even where hashes could be recomputed. → [Channels and strands](channels-and-strands.md#signature)
- **Snapped (tension state)** — terminal severance; surface read-only until a fresh authority ceremony; maps to `Reject`. → [Authority model](authority-model.md#snapped)
- **Strand** — (*fiber inside a thread: hash | signature | manifest entry | audit trail | serialization marker*); a thread survives a channel iff its strands survive that channel. → [Concepts](concepts.md#strand--fibers-inside-a-thread)
- **SurfaceRegion** — (*typed semantic region above `SurfaceId`*): a daemon-replayable area within or across surfaces (e.g. tool defaults, heartbeat behavior), classified from materialized diffs; region evidence rides on the proposal classification, not on new threads, and any promotion or reclassification applies forward only (Phase 5). → [PHASE-5-APPROVAL-SEMANTICS.md](../specs/PHASE-5-APPROVAL-SEMANTICS.md#2-carry-forward-vs-deliberately-dead)
- **SurfaceRegionPredicate** — the authoritative extractor for a surface region: `materialize` is pure over a `MaterializedDiff` and gated on; `describe` yields a derived descriptor that is never gated on (Phase 5). → [PHASE-5-APPROVAL-SEMANTICS.md](../specs/PHASE-5-APPROVAL-SEMANTICS.md#3-mapping-sketches-inside-the-frozen-metaphor)
- **SurfaceRegionRegistry** — the daemon-held list of region predicates, run in stable registration order at proposal intake to populate `ProposalClassification.affected_regions` (Phase 5). → [PHASE-5-APPROVAL-SEMANTICS.md](../specs/PHASE-5-APPROVAL-SEMANTICS.md#3-mapping-sketches-inside-the-frozen-metaphor)
- **Tension** — a thread's standing under load: Holds, Frayed, or Snapped. → [Authority model](authority-model.md#the-thread-tension-state-machine)
- **Thread** — (*authority relationship: surface → writer*); one per `(surface, writer)` pair; the object every gate check interrogates. → [Concepts](concepts.md#thread--an-authority-relationship)
- **Two-compaction contract** — `Deliberate` and `Forced` are distinct channels with distinct survival requirements; invariant #3 of the design. → [Concepts](concepts.md#the-two-compaction-contract)

## V–W

- **Verdict** — the gate's answer to a mutation request: `Permit`, `DegradeToProposal`, or `Reject`. → [Authority model](authority-model.md#the-three-verdicts)
- **VetoWindow** — a delayed-apply period. The deadline and minimum visibility must both be satisfied before application. A veto can stop the proposal earlier. → [Delayed apply](architecture.md#the-delayed-apply-flow)
- **Ward** — RFC-0001 §5: the normative spec (separation, tiers, gates, probes, audit) that coven-threads implements. → [Architecture](architecture.md#relationship-to-rfc-0001-and-to-ward)
- **`ward.audit`** — the single daemon-owned audit store: an append-only table inside `coven.sqlite3` (spelled `ward_audit` in SQL). → [Architecture](architecture.md#the-wardaudit-store)
- **WARD-C1–C6** — the six compaction-interlock invariants governing the `Forced` channel; canonical home: `coven-grimoire` Ward Layer Spec Brief §9. → [Channels and strands](channels-and-strands.md#forced)
- **WARD-C7** — survives-serialization: export→import preserves equivalent protected bindings and tension or fails visibly; numbered sibling of C1–C6, canonical in the same §9. → [Channels and strands](channels-and-strands.md#serialization)
- **Weave** — (*enforced pattern of threads across a familiar or Coven*); coherent iff its pattern predicate holds; the primary object Coven Cave renders. → [Concepts](concepts.md#weave--the-enforced-pattern-of-threads)
- **`weave_hash`** — Merkle commitment over a weave's threads in canonical `(surface_path, writer_id)` order. → [Channels and strands](channels-and-strands.md#manifestentry)
- **WindowCloseReason** — the typed reason on a recorded veto-window terminal event. The 0.2.0 vocabulary is `applied`, `vetoed`, `evidence_diverged`, `revalidation_failed`, and `superseded`. From 0.3.0, the owner can also record `recovery_unresolved` on its own `proposal_outcome_unresolved` event: the outcome cannot be determined and the target may have been written. Deadline expiry triggers revalidation. → [Audit lifecycle](architecture.md#the-audit-lifecycle)
- **Writer** — the authority-side endpoint of a thread: the identity proposing writes to a surface (`WriterId`). → [Concepts](concepts.md#thread--an-authority-relationship)
