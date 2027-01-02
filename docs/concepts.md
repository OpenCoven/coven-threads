# Concepts

A Thread binds a protected surface to a writer. Coven checks that relationship before it can change a familiar’s memory.

Imagine a client proposing two changes in separate requests. One would replace `MEMORY.md`. The other would change the indentation in `output-format.json`. The first stops at the protected boundary. The second can enter review if the Ward permits it. The **Ward** defines which surfaces the daemon protects and which changes it can consider.

## Thread — an authority relationship

A **Thread** names one *(surface, writer)* pair. In our example, `MEMORY.md → demo` is a synthetic binding. A client that types `demo` into a request has supplied a name. Coven must still establish who is acting and whether the route allows the action.

A request describes an attempted change. The thread persists between requests. Its [tension](authority-model.md#the-thread-tension-state-machine) records whether it holds, has frayed or has snapped. Ward’s four gates are checks along a request path. They can consult the same thread.

## Weave — the enforced pattern of threads

A **Weave** groups the threads for a familiar with a rule for deciding whether they hold together. That rule is a predicate. It can report a coherent weave, identify particular degraded surfaces or report a broken weave.

Suppose the memory binding breaks. A predicate that reports degradation only at `MEMORY.md` can still allow an otherwise valid edit elsewhere. A broken weave blocks the request regardless of the target.

![A Weave groups the enforcing predicate and a memory Thread with its channels and strands.](diagrams/weave-thread-strand.png)

*The predicate checks the weave. Its descriptor explains the rule to readers.* [Full-size diagram](diagrams/weave-thread-strand.png)

## Strand — fibers inside a thread

A **Strand** carries a commitment the authority can check. A `ContentHash` commits to bytes. A `ManifestEntry` ties them to an external manifest. A `Signature` binds a signing key, an `AuditTrail` records provenance and a `SerializationMarker` identifies the round-trip contract.

A thread can carry several strands. Their presence tells the validator which kinds of evidence are available. The daemon must establish whether the bytes and evidence are trustworthy.

## Channel — the axis of load

A **Channel** names what the relationship must survive. A direct edit uses `Mutation`. An export and import use `Serialization`. Compaction has two channels because a runtime can discard context without asking the familiar.

![Four channels paired with their minimum strand requirements.](diagrams/channel-strand-matrix.png)

*Forced compaction needs both a content hash and an external manifest entry.* [Full-size diagram](diagrams/channel-strand-matrix.png)

For `Deliberate`, consent is the gate and there is no structural strand minimum. `Forced` needs `ContentHash` and `ManifestEntry`, `Serialization` needs `SerializationMarker` and `Mutation` needs `ContentHash`. Even a complete set of strands cannot make an uncovered channel valid. See the [channel requirements](channels-and-strands.md#the-four-channels).

## Channel vs ApprovalPath: two orthogonal axes

The channel tells Threads **what to check**. For an eligible proposal, the daemon selects an `ApprovalPath` to determine **who or what must approve it**. The [Phase 5 decision](../specs/PHASE-5-APPROVAL-SEMANTICS.md) keeps these decisions independent.

Changing indentation remains a mutation whether it needs a human decision or qualifies for automatic regression checks. A veto window delays application. Human paths require explicit approval, sometimes with a rationale. An automatic path without a window can proceed directly to final validation. None of these paths can turn the memory proposal into a permitted write.

## The two-compaction contract

- **Deliberate** covers consented, familiar-initiated compaction such as a proposed memory promotion. The [promotion contract](seam-promotion-write-contract.md) describes a deferred integration.
- **Forced** covers runtime compaction under context pressure. The familiar may never see the eviction. WARD-C1–C6 require protected content to survive unchanged, to be restored from source, checked before and after, stopped on anomaly, stable under repetition and audited.

## The five channel-survival invariants

The [Phase 0 design](../specs/PHASE-0-DESIGN.md) binds the vocabulary to concrete objects (§2.5) and sets five constraints (§3.3).

1. Bind threads to typed memory surfaces.
2. Enforce change authority outside familiar-controlled logic.
3. Keep deliberate and forced compaction distinct.
4. Preserve equivalent tension across a `.weave` round trip or fail visibly. WARD-C7 requires a serialization marker on each thread covering that channel.
5. Rebuild derived indexes from authoritative source files. Authority stays with the source.

## The descriptor-vs-predicate anti-pattern

[`PatternPredicate::coherent`](../crates/coven-threads-core/src/pattern.rs) evaluates the rule. Its `describe()` method returns a `PatternDescriptor` for tools and displays such as Coven Cave. A descriptor can list the expected surfaces and strands without establishing that any of them hold now.

When reviewing code, follow the decision back to the predicate and its inputs. A branch that grants permission from a displayed label has lost the evidence it needs.

## Where to go next

Follow [both requests through Coven](architecture.md#the-end-to-end-enforcement-flow), inspect [the three verdicts](authority-model.md#the-three-verdicts) or check the [delivery ledger](phases.md#current-decision) for the limits of the runtime evidence.
