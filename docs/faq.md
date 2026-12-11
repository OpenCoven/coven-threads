# FAQ

These answers explain the authority contracts and their limits. When sources disagree, follow the [normative source order](README.md#normative-sources): RFC-0001, frozen or active decision records under `specs/`, public Rust contracts and conformance vectors, then explanatory documentation. The Ward Layer Spec Brief §9 remains the cited canonical home of WARD-C1–C7. Vocabulary (bound in [concepts.md](concepts.md)): **Thread** = authority relationship *surface → writer*; **Weave** = enforced pattern of threads; **Strand** = fiber inside a thread; **Channel** = axis of load.

## Why not just make SOUL.md read-only at the filesystem level?

Because `chmod 444` answers the wrong question. Filesystem permissions gate *whether a process can write a path*; the problem this layer exists for is *whether the authority state of an identity surface permits a specific write, arriving on a specific channel, from a specific writer*.

Walk through what read-only-on-disk actually fails to cover:

- **Legitimate writes need distinct authority paths.** Proposal-eligible memory changes may use the approval pipeline; protected `SOUL.md` updates require a separate audited principal-authorized path. A read-only bit does not express which writer, channel, or ceremony authorizes a particular change. OS isolation supports this boundary but cannot replace those checks.
- **The file on disk isn't the only copy that matters.** Protected content is *materialized into the context window* to take effect, and forced compaction (`Channel::Forced`) rewrites the window, not the file. The disk copy can be pristine while the working identity is silently paraphrased away. WARD-C1–C6 exist precisely because the file's permission bits are irrelevant to that mutation path (Ward Layer Spec Brief §9).
- **Serialization leaves the filesystem entirely.** Export/import (`Channel::Serialization`) round-trips the identity through an artifact where no permission bit follows it. C7 exists because the protection must be a property of the *authority contract*, carried in the artifact and verified on import — not a property of one filesystem's metadata.
- **No typed repair workflow.** A blocked write under `chmod` is an `EACCES`, not an authority decision with a named reason. The gate contract adds typed verdicts and daemon-owned `ward.audit` records. `DegradeToProposal` permits no direct write; staging and subsequent approval apply only to proposal-eligible targets.

The pinned daemon refuses protected targets on the ordinary edits route before staging. A body-supplied key fingerprint carries no principal authority. The [enforcement flow](architecture.md#the-end-to-end-enforcement-flow) explains the typed check and the resulting daemon actions. OS permissions and process isolation enforce the separate path boundary required by RFC-0001 §5.1.

## How is this different from Ward?

Ward is the **spec**; `coven-threads` is the **implementation receiver**. Precisely:

- **RFC-0001 §5** ("The Ward") defines the normative requirements: authority-layer separation (§5.1), the ward file format (§5.2), approval tiers (§5.3), the four enforcement gates (§5.4), regression/identity probes (§5.5), and the audit log (§5.6). It says **what** must be checked and what conformance means.
- **The `coven` daemon** is the shipped trust boundary those checks run behind (`coven/docs/SAFETY-MODEL.md`). It imports Threads for typed surface validation; Coven `v0.4.3` includes the earlier integration. Later daemon `226bfcc8` has accepted current-route identity, protected-proposal, and retired-corpus engineering. Deployed historical audit closure and broader Phase-5 acceptance remain open; see the [engineering handoff](reviews/2026-09-13-engineering-acceptance.md).
- **`coven-threads`** supplies the *gate-shaped receiver*: it checks the daemon-supplied weave and request, then returns a verdict (design doc §1, §5). Ward's four gates are the **loom**, the fixed structure threads run through, not something this repo replaces.

So the honest relationship: Ward specifies, the daemon hosts, coven-threads enforces. If coven-threads ever disagrees with RFC-0001, coven-threads is wrong by declaration (design doc §3.2: "RFC wins on any conflict").

## Why isn't it `.af`-compatible?

The [Phase 3 decision](../specs/PHASE-3-PORTABILITY.md#6-decision-record) selects the `.weave` envelope for authority round trips. The exporter checks required serialization markers and records the contract hash. The surface-payload exporter also checks the supplied bytes against the recorded content hashes. Import checks the artifact and returns portable data for a runtime adapter to bind to live authority. C7 requires equivalent protected bindings and tension or a visible failure. [Portability implementation](../crates/coven-threads-core/src/portability.rs) · [C7 regression suite](../crates/coven-threads-core/tests/c7_roundtrip.rs)

Threads also provides a lossy, one-way `.af` export for handoff. The Phase 3 decision records the Letta format limitations observed in July 2026. Treat the `.af` output as a data export and use `.weave` when authority must survive serialization.

## What happens if the daemon crashes mid-check?

A crash during pure Threads validation leaves the target bytes untouched. The wrapper `validate_fail_closed` converts a panicking predicate into a typed rejection. A retry uses current daemon state.

An interruption during the later filesystem or audit operation is a separate recovery case. The daemon reconciles durable apply intent, observed bytes and audit rows after restart. Some histories require quarantine or owner action. A read-only census result records what was observed. See the [audit lifecycle](architecture.md#the-audit-lifecycle) and the [current Phase 5 evidence](phases.md#current-decision).

## Is this a policy engine?

No, and the design doc says so as an explicit anti-goal (§1): coven-threads is *"a typed authority layer for OpenCoven familiar surfaces; typed correctness is the goal, not general-purpose reusability."*

The distinction is worth spelling out. A policy engine (OPA, Cedar, and kin) gives you a general language for expressing arbitrary rules over arbitrary resources, evaluated against data you feed it. coven-threads gives you a *fixed, typed vocabulary* — threads over `(surface, writer)` pairs, five strand kinds, four channels, three verdicts — and makes illegal states hard to represent rather than making all states expressible. There is no rule language to misconfigure; the "policy" is the weave's pattern predicate, which is Rust code implementing a trait, reviewed like code, with a derived descriptor for legibility (and a named anti-pattern forbidding enforcement on the descriptor — [concepts.md](concepts.md#the-descriptor-vs-predicate-anti-pattern)).

Could you bend it into a general policy engine? Probably, and the design treats that as scope creep to refuse: the layer owns *authority over writes to the protected surface, gated by the weave* — not retrieval, not promotion, not dreaming, not arbitrary resource governance (§3.3.1's "anti-non-negotiable": hold the line).

## Can a familiar bypass the gate by writing files directly?

This is *the* right question, and the answer has two honest halves.

**Within a conforming deployment:** RFC-0001 §5.1 requires that familiar-controlled processes have no write path to the authority surface, cannot restart the authority process, and cannot bypass the gates. The daemon must enforce those requirements with authentication, live validation, and process/filesystem isolation. Calling the public Threads library from familiar-controlled code grants no daemon authority. Library placement alone does not establish isolation, and the [Phase-5 findings](phases.md) remain relevant to runtime conformance.

**Where a process has independent filesystem access**, it can bypass the daemon's request path. For surfaces covered by baseline verification, a later gated request can detect changed bytes and refuse or report the drift. This evidence is scoped to the verified surface and route. Preventing out-of-band writes requires deployment isolation. The [real-daemon drift journey](testing/e2e-contract.md#j3--out-of-band-drift) describes what the test must observe.

## What's the difference between a Thread and a mutation request?

Different lifetimes, different roles — roughly the difference between a *standing relationship* and a *single event*.

A **Thread** is durable: the authority relationship from one protected surface to one writer, constructed once (with its strands committed), persisting across sessions, carrying tension state that evolves under load. It answers: *who may write this surface, under what channels, backed by what commitments, and is that relationship currently intact?*

A **`MutationRequest`** describes one attempted write through `surface`, `writer`, `channel`, and optional `identity_context` (`validate.rs`). Structural-only patterns ignore the identity context; identity-aware patterns reject absent, stale, or inconsistent evidence. The request exists for one gate check and resolves to one verdict.

The request names a `(surface, writer)` pair. The validator checks its binding, channel coverage, tension, required strands, and contextual weave coherence. An unbound writer or uncovered channel rejects; a fray on a covered channel degrades without granting a write. `Permit` requires all applicable checks to pass. The request carries no authority of its own, and staging cannot bypass later checks. See [the verdict conditions](authority-model.md#how-tension-contributes-to-the-verdict).

## Why call it a "weave" and not just a "policy set"?

Because the two names make different claims, and only one of them is true of this design.

A "policy set" is a *bag*: rules, individually evaluated, individually true or false, with no structure among them. Calling the weave a policy set would erase the three properties that do actual work here (design doc §2.2):

1. **The pattern is the unit of enforcement, not the members.** A weave is coherent iff its *pattern predicate* holds over the threads jointly — "these specific threads must all hold *together* for the identity to be coherent." Authority lives on the weave, not on the rows (§3.3.1). A bag has no "together."
2. **Failure has a location.** When a thread snaps, the weave degrades *at that thread's surface*, reports which surface, quarantines it read-only, and the familiar continues elsewhere. That partial-degradation shape — a hole in a fabric, not a false boolean — is structural, and the metaphor carries it precisely.
3. **The vocabulary decomposes along real joints.** Threads (relationships) are made of strands (survivability commitments) and hold under channels (loads); the gates are the loom the pattern is made on. Each term is bound to a referent at first use, per the binding rule (§2.5), and the design's history shows the discipline is real: Sage's v0.1 loaded the metaphor wrongly (threads-as-static-contracts), and Echo's v0.1.1 pass *rebound it to the correct referents* rather than letting pretty language float free.

The design doc names the failure mode of metaphor-without-referent explicitly — "beautiful language, unclear semantics" — and the answer isn't to retreat to bureaucratic vocabulary, it's to keep the metaphor **only where it carries semantic weight** and bolt every term to a referent. "Weave" survives that test; "policy set" would be both duller *and less accurate*.

## Why is ApprovalPath not derived from Channel?

Because the two axes answer different questions, and both answers are authoritative in their own dimension (Phase-5 spec, decision 1).

`Channel` is the frozen Phase-0 axis of load: *why is this thread stressed* — `Deliberate`, `Forced`, `Serialization`, or `Mutation`. `ApprovalPath` is the Phase-5 promotion-ceremony axis: *which ceremony must clear before the daemon may apply the proposal* — `AutoRegression`, `FamiliarCoherence`, `HumanApproval`, or `HumanApprovalWithRationale`. A mutation that needs human rationale is still `Channel::Mutation`; the ceremony changed, not the load.

Deriving one from the other would collapse *where a write lands* with *which ceremony promotes it* — the same collapse the spec refused when it rejected reusing "Tier" for approval paths (§2.1). The rule is stated in both the decision record (§6, decision 1) and the module header of `crates/coven-threads-core/src/approval.rs`: **never derive ApprovalPath from Channel**. The symmetric mistake is also refused: `Channel` is not a derived descriptor of the approval path — it remains the first-class Phase-0 enforcement axis. The spec is explicit that if this separation ever shifts, all eight Phase-5 decisions must be revisited.

## How do veto windows preserve Gate-4 fail-closed?

An opened window requires elapsed deadline and minimum visibility, absence of veto or supersession, and matching live evidence before apply. Gate 4 rechecks current authority and the canonical diff immediately before the conditional write. The replay hash covers the materialized diff and region evidence, with identity and writer evidence checked separately. UI visibility and veto reachability are verified at the selected Cave producer.

An opened window requires exactly one typed terminal close. Deadline expiry triggers replay, and mismatch or unavailable authoritative evidence refuses apply. The [architecture](architecture.md#the-audit-lifecycle) lists the close reasons: the 0.2.0 vocabulary and the owner-attested `recovery_unresolved` that 0.3.0 adds for an outcome that cannot be determined. The [delivery ledger](phases.md#current-decision) tracks recovery evidence.

## Why are surface regions not threads?

Classify first; promote later, and only forward (decision 3).

A `SurfaceRegion` is a typed semantic area — "tool defaults", "heartbeat behavior", "execution prompt" — that may cut across files, or share a file with other regions, which is exactly why Phase 2's path-glob tiers couldn't see it. But naming a region does not grant it authority: a region label is a descriptor unless a predicate maps bytes to that region deterministically, and the daemon can replay that mapping at apply time (the Phase-0 predicate-vs-descriptor discipline, applied above `SurfaceId`). So `SurfaceRegionPredicate::materialize` must be a pure function of the `MaterializedDiff` — no Cave state, no agent self-report, no stale metadata — and its `RegionEvidence` is folded into `evidence_replay_hash` for Gate-4 deadline replay.

Making every region a thread on day one would proliferate threads detached from source-authoritative surfaces — the thing threads exist to be bound to. So threads stay source-bound, and region evidence rides on `ProposalClassification` instead. A region is promoted to thread status only when it has a stable source-authoritative projection, and promotion or reclassification applies **forward only**: retroactive projection would corrupt the authority trail with apparently-authored writes from before the promotion decision.

## Where does the Phase-5 scheduler live?

In the daemon — coven PR https://github.com/OpenCoven/coven/pull/430 — not in this crate.

`coven-threads-core` v0.2.0 ships the types and the contract: `ApprovalPath` with its wire-label round-trip, `VetoWindow`, `ProposalClassification` with `evidence_replay_hash`, `WindowCloseReason`, the surface-region predicates and registry, the identity-invariant compiler, and the canonical evidence-hash function. What it deliberately does not ship is anything with a clock or a side effect: proposal classification at intake, the delayed-apply scheduler, deadline revalidation, and audit appends into `coven.sqlite3` are daemon-owned (spec §7, `threads-uqx.6`). This is the same division of labor as Phase 2: the crate is a pure computation, the daemon is the trust boundary that hosts it — everything that touches time, disk, or `ward.audit` lives behind the daemon boundary, where an untrusted client can't reach it.

Phase 5 remains **active, not frozen**. The upstream RFC dependencies have
landed. Closure still requires historical audit disposition, broader
live-daemon acceptance, Val's human coherence acceptance, and a subsequent
scoped freeze/reaffirmation under the
[adopted solo-maintainer policy](../specs/PHASE-5-SOLO-MAINTAINER-REVIEW.md).
Agent review remains evidence, not a second human approval. See
[the delivery ledger](phases.md) for current evidence and blockers.

---

*Something unanswered? The frozen design doc (`specs/PHASE-0-DESIGN.md`) is short and readable; RFC-0001 §5 is the upstream source of truth. If those disagree with this FAQ, they win — file an issue against the docs.*
