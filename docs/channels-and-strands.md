# Channels and strands

Which evidence must a thread carry? The channel sets the minimum. Forced compaction needs both a content hash and an external manifest entry because the familiar may never see the eviction.

## The four channels

[`Channel::required_strand_kinds()`](../crates/coven-threads-core/src/channel.rs) lists the required kinds of commitment, called strands. A thread binds one surface to one writer. It must explicitly cover the channel before its strands can satisfy the requirement.

| Channel | Structural strand floor | Governed by |
|---|---|---|
| Deliberate | none (principal consent is the gate) | RFC-0001 §5.3 tiers |
| Forced | ContentHash + ManifestEntry | WARD-C1–C6 |
| Serialization | SerializationMarker | WARD-C7 |
| Mutation | ContentHash | RFC-0001 §5.4 gates |

![Consent for Deliberate, two strands for Forced and one each for Serialization and Mutation.](diagrams/channel-strand-matrix.png)

*Even a thread carrying every required strand fails on a channel it does not cover.* [Full-size diagram](diagrams/channel-strand-matrix.png)

### Deliberate

A familiar initiates compaction with its principal’s consent. The absence of a structural minimum leaves the consent requirement intact. The daemon determines the effective channel and separately selects the [approval path](architecture.md#the-delayed-apply-flow) for eligible proposals.

> The [promotion contract](seam-promotion-write-contract.md) describes a deferred path. The [maintainer decision](reviews/2026-09-17-maintainer-decisions.md) closed `threads-xpo` with the route kept fail-closed. Do not assume a `coven memory promote` command exists.

### Forced

When the runtime compacts context under pressure, the familiar cannot cooperate. A `ContentHash` lets the verifier detect changes. A `ManifestEntry` anchors the comparison outside the window that might lose the original. Each thread covering `Forced` needs both.

The [Phase 0 design](../specs/PHASE-0-DESIGN.md) §3.3 inherits six requirements from the `coven-grimoire` Ward Layer Spec Brief §9.

- **WARD-C1 — Compaction-exempt.** Preserve the materialized projection of protected surfaces. Compaction must never summarize, paraphrase, truncate or evict `SOUL.md`.
- **WARD-C2 — Derived-not-source.** Restore from canonical files. A labeled read-only summary cannot become authoritative identity.
- **WARD-C3 — Pre/post hash gate.** Compare hashes of the protected region before and after compaction. On mismatch, halt and restore from source before the next turn. The design identifies `pause_after_compaction` as an interlock.
- **WARD-C4 — Re-injection floor.** Restore the minimum protected context or suspend. A familiar must never continue with a degraded window.
- **WARD-C5 — Idempotent under repeat.** Repeated compactions must yield the same protected content as one.
- **WARD-C6 — Compaction ledger.** Append each event to the [Ward audit log](architecture.md#the-wardaudit-store). Include the trigger, what was dropped and preserved, and both C3 hashes.

### Serialization

**WARD-C7** requires a `SerializationMarker` on every thread covering `Serialization`. Export followed by import must preserve equivalent protected bindings and tension or fail visibly. Use [`.weave` for a round trip](../specs/PHASE-3-PORTABILITY.md). The [one-way `.af` export](faq.md#why-isnt-it-af-compatible) loses authority information.

The `coven-grimoire` Ward Layer Spec Brief §9 groups this requirement with C1–C6. The first six concern forced compaction. C7 covers crossing a format boundary.

### Mutation

A direct edit through Coven uses `Mutation`. The thread needs a `ContentHash` to commit to the expected content. The daemon still checks the route and the writer. A correct hash alone cannot authorize a proposal to replace protected `MEMORY.md`.

## The five strand kinds

Strands are what make threads survivable *and* make failure legible. Each kind carries one specific commitment:

### ContentHash

A hash commitment to the protected surface's content (algorithm + digest). The workhorse strand: it is the structural floor on both `Mutation` and `Forced`, and the primitive behind WARD-C3's pre/post hash gate. When a surface changes outside a gated write, this is the strand that frays — and the fray message names it: *"hash mismatch on SOUL.md."*

### Signature

A signing-key commitment (key id, signature kind, signature bytes). Where ContentHash answers *"is this the same content?"*, Signature answers *"did an authorized key commit to this content?"* — provenance that survives even if an attacker can recompute hashes.

### ManifestEntry

Membership in an external hash manifest (manifest id + entry hash), Merkle-rooted over the weave's threads in canonical order. The point of *external*: on the `Forced` channel the context window itself is the thing under threat, so the reference point must live outside anything the compactor touches. The manifest is also what makes the `weave_hash` — a single commitment over the whole pattern — computable and checkable.

### AuditTrail

Provenance in time: a first-seen timestamp and a reference into the `ward.audit` event log. This strand ties a thread to its history — when the authority relationship was established, and where in the append-only log its lifecycle events live. It is what makes "how long has this thread existed and what has happened to it?" answerable without trusting the thread's own say-so.

### SerializationMarker

The C7 strand: a format version plus a contract hash committing to the serialization contract the thread was exported under. The contract enumerates, per strand kind, that the kind is representable in the portable form and survives the transform — so if a runtime with a *different* strand vocabulary imports the artifact, the contract hashes disagree and the import **fails loudly** instead of silently dropping fibers. A thread bound to `Channel::Serialization` without this strand cannot be exported at all: the contract cannot be stamped on material that never carried it.

## How channels and strands compose

Consider a thread carrying only a `ContentHash`. Ask [`holds_under`](authority-model.md#the-thread-tension-state-machine) about `Forced` while its recorded state is `Holds`.

1. If the thread covers only `Mutation`, the result is `NotCovered`. The validator rejects the request.
2. If it also covers `Forced`, the missing `ManifestEntry` produces a `Frayed` answer. The stored state stays unchanged. Degradation grants no write.
3. Add the required manifest entry and the structural check can pass. The [weave predicate](concepts.md#the-descriptor-vs-predicate-anti-pattern) still decides coherence.

The [frozen vocabulary](../specs/PHASE-0-DESIGN.md) has four channels. Federation remains deferred.

## Where to go next

- What happens when strands fail: [authority-model.md](authority-model.md)
- Where the checks run and land: [architecture.md](architecture.md)
- The implemented `.weave` portability contract: [Phase 3](phases.md#phase-3--portability-format-engineering-frozen-envelope-decided)
