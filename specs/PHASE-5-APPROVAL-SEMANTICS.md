# PHASE-5 DECISION RECORD — Approval semantics over the Phase-2 Ward

**Status:** ACTIVE; INITIAL IMPLEMENTATION LANDED; REMEDIATION BLOCKS HUMAN SIGN-OFF (Sections 0–5 preserve
the reviewed proposal; Sections 6–8 record Val's implementation opening and
the resulting delivery state. Val's human coherence acceptance and subsequent
scoped freeze/reaffirmation remain gated under the adopted solo-maintainer policy.)

> **Review-ownership amendment (2026-09-13, #59):** Val adopted the
> [solo-maintainer Phase-5 review policy](PHASE-5-SOLO-MAINTAINER-REVIEW.md).
> Val may author and self-review; agent review is supporting evidence, not a
> separate human approval. This changes reviewer ownership only, preserves the
> eight design defaults and all technical criteria, and supplies neither
> implementation acceptance nor a current-scope freeze. Earlier decision and
> refusal records below retain their original dates.

> **Delivery-status erratum (2026-09-11, #44):** Sections 6–8 record the
> initial implementation opening and delivery, not completion of all
> remediation. As recorded in [`docs/phases.md`](../docs/phases.md),
> `threads-okc`, `threads-980`, `threads-dgg`, and `threads-zav` remain
> unresolved remediation gates. Nova coherence sign-off is blocked, and Val
> freeze remains outstanding. This annotation changes no design decision
> and does not satisfy either human gate.

**Date:** 2026-07-18
**Decision date:** 2026-07-18
**Bead:** `threads-uqx`
**Authors:** Sage lane (drafted by coordinator session agent)
**Recorded by:** Val Alexander (decision commit `b085fc8`; its Nova co-author
trailer is attribution, not independent authority evidence)

---

## 0. Scope and sources

Sections 0–5 preserve the proposal as reviewed. They do not amend frozen Phase
0 or change the daemon. Sections 6–8 are Val's subsequent decision record that
opened Phase 5 implementation and track what landed. They do not declare Phase
5 frozen or satisfy either remaining human gate.

Sources read and cited:

- `specs/PHASE-0-DESIGN.md`: frozen v0.2; Thread (authority relationship:
  surface -> writer), Weave (enforced pattern of threads), Strand (fiber inside
  a thread), Channel (axis of load), predicate-authoritative / descriptor-
  derived rule, Gate-4 fail-closed posture, and WARD-C1..C7 lineage.
- `../familiar-contract/rfcs/RFC-0001-familiar-contract.md` v0.7.0: §4.2
  protected invariants, §4.3 editable surface, §5.3 approval tiers, §5.3.1
  deterministic approval-tier compilation, §5.4 gates, and §5.5 probes.
  Closure/provenance and approval-tier compiler amendments landed through
  OpenCoven/familiar-contract PRs #3 and #4.
- `../coven-grimoire/articles/drafts/2026-06-24-ward-layer-spec-brief.md` §9:
  canonical home of WARD-C1..C7.
- `specs/PHASE-4-CAVE-SURFACES.md`: approval flow §3.7, fail-closed rendering
  rules §4, and non-goals §6.
- `../coven/crates/coven-cli/src/ward.rs`, `threads_gate.rs`, `api.rs`:
  design-time daemon reality — path tiers, Gate 1-4 comments,
  protected-surface weave construction, and `decide_threads_proposal` as the
  then-current tier-0 proposal commit point. Delivery is tracked in §7.
- A private, read-only retired Ward backup: historical source for the retired
  dialect's invariant shape, not a reproducible fixture or a runtime-path
  contract. This draft does not reproduce Val's exact invariant strings.
  The repository-owned synthetic replacement is tracked under `threads-uqx.13`
  in §7.

**Source-reference correction (2026-09-11, #39/#40):** the private backup's
runtime location has been removed under the approved privacy remediation.
Its historical role is retained above; no normative requirement, approval
decision, or independent human sign-off changes.

---

## 1. What v0.1 expressed that Phase 2 cannot

At proposal time, Phase 2 reduced Ward configuration to path-tier mapping: tier
0 protected, tier 1 reviewed, tier 2 logged, tier 3 free. `WardConfig` stored
surface globs and `protected_surface`; `Ward::apply` refused blocked proposals
as a unit, held Tier 1 and Gate-1-authorized Tier 0 for Gate 3, and wrote only
Tier 2/3. `apply_after_threads_approval` reran Gates 1 and 2, and
`api.rs::decide_threads_proposal` was the tier-0 proposal commit point.
RFC-0001 §5.4 instead requires proposals touching the protected surface to be
rejected and reserves principal-authorized protected updates for a separate,
audited path. Phase 5 could not encode that divergence into `ApprovalPath`.

The retired v0.1 dialect carried three semantic groups Phase 2 cannot express.

### 1.1 Approval tiers as named governance lanes

v0.1 distinguished four proposal lanes: automatic regression-gated promotion
with a human veto window; familiar-coherence review with a shorter veto window;
human pre-approval; and human approval with rationale plus audit. Each lane
bound named semantic blocks to a gate.

Phase 2 can say "logged" or "reviewed." It cannot say "this semantic region is
auto-promoted after regression but vetoable for 48 hours," nor distinguish
human approval from human approval with rationale. RFC-0001 §5.3 still names
these approval tiers and forbids auto-promotion of protected-surface proposals.

### 1.2 Editable harness blocks as semantic regions

v0.1 named editable blocks such as execution and recovery prompt regions, tool
defaults, skill configuration, subagent templates, output formats, heartbeat
behavior, tool grants, skill activations, memory conventions, session
introduction, and protected-surface adjacency. These are not file paths. One
block may cut across files; one file may contain several blocks.

Phase 2 only classifies materialized paths. It cannot answer which semantic
region a diff changed unless that region aligns with a glob. That loses the
RFC-0001 §4.3 editable-surface shape.

### 1.3 Protected invariants as cross-file identity predicates

v0.1 carried textual identity assertions over familiar metadata and purpose.
The real backup shows the shape: compact predicate-like statements about name,
person binding, pronouns, purpose, and Coven membership. This document does not
copy them.

Phase 2 protects files and globs. It does not protect an identity fact that can
be invalidated through an allowed path, prompt block, derived context, or future
portability envelope. RFC-0001 §4.2 says path-only protection is insufficient:
identity-probe inconsistency must reject a proposal regardless of target path.

---

## 2. Carry forward vs deliberately dead

### 2.1 Approval tiers: carry forward, old encoding dead

Carry forward the governance distinction; do not revive the v0.1 table shape.
The useful semantic is four approval paths: deterministic low-risk gate,
familiar-coherence gate, human approval, and human approval with rationale.
That matches RFC-0001 §5.3 and explains why Phase 4 already models
`proposal_approved`, `proposal_rejected`, and `proposal_vetoed` audit events.

The portable TOML declaration remains normative, but stringly enforcement
coupling among `blocks = [...]`, `gate = "..."`, and veto fields stays dead.
RFC-0001 §5.3.1 now requires deterministic compilation into typed approval
paths and registered surface regions. Unknown, ambiguous, or uncompilable
declarations fail closed. The declaration is not itself a runtime authority
object, and the Cave does not become a policy engine.

Recommended name: `ApprovalPath`, not `Tier`. "Tier" is already the path-trust
axis in Phase 2. Reusing it would collapse where a write lands with which
ceremony promotes it.

### 2.2 Harness blocks: carry forward as regions, not authority

Carry forward the region abstraction; kill any claim that labels are
authoritative by themselves. A block label is a descriptor unless a
parser/extractor maps bytes to that region deterministically and the daemon can
replay that mapping at apply time. Phase 0 §2.2 binds the rule: predicate
authoritative, descriptor derived.

Recommended name: `SurfaceRegion` above `SurfaceId`. A `SurfaceRegion` is a
typed semantic region with an extractor predicate over materialized content.
Its descriptor may say "output formats" for the Cave, but the daemon gates on
extractor evidence and final materialized diff.

### 2.3 Protected invariants: carry forward as predicates, strings dead

Carry forward strongly. RFC-0001 §4.2 still requires semantic invariants, and
Phase 0 already gives them a home: `PatternPredicate::coherent` is the
authoritative gate; `describe()` yields a derived descriptor. Identity
invariants should become predicate implementations in the weave, not strings
interpreted by clients.

The v0.1 invariant declaration remains a portable input, not an enforcement
object. RFC-0001 still requires a TOML `[protected].invariants` surface; Phase
5 therefore compiles supported declarations deterministically into
`PatternPredicate` implementations. Parser semantics, normalization, evidence,
and failure modes belong to that compiler, and unsupported declarations fail
closed. The upstream obligation and the compile-or-reject migration path have
landed (§7).

---

## 3. Mapping sketches inside the frozen metaphor

### 3.1 Approval paths: gate policy over existing channels

Do not model approval paths as new `Channel` variants by default. Channel (axis
of load) says why a thread is stressed: deliberate, forced, serialization, or
mutation. Approval path says which promotion ceremony is required. A mutation
that needs human rationale is still `Channel::Mutation`.

Recommended default:

```rust
pub enum ApprovalPath {
    AutoRegression { veto: Option<VetoWindow> },
    FamiliarCoherence { veto: VetoWindow },
    HumanApproval,
    HumanApprovalWithRationale,
}

pub struct ProposalClassification {
    pub channel: Channel,
    pub affected_regions: Vec<SurfaceRegionId>,
    pub path_tier_floor: Tier,
    pub approval_path: ApprovalPath,
}
```

*Wording alignment (`P5-019`, v0.3.0):* `ApprovalPath::FamiliarCoherence`
requires a non-optional `veto: VetoWindow` (tightened from the initial
`Option<VetoWindow>` proposal sketch): familiar-coherence review always carries
a veto window and fails closed if one is omitted
(`crates/coven-threads-core/src/approval.rs`).

Path tier remains a floor only for proposal-eligible targets. RFC-0001 Gates 1,
2, and 4 reject every proposal whose declared or materialized diff touches the
protected surface (Phase-2 Tier 0). Principal-authorized Ward or protected
surface mutations use a separate audited authority path outside the proposal
pipeline; they are never promoted through `ApprovalPath`. A Tier 2 path
touching a high-risk semantic region may still require human review. Highest
ceremony wins for the proposal as a unit.

Only add a new channel if Val/Nova decide approval-policy edits themselves need
a distinct load axis. That should not be the default.

### 3.2 Invariants: PatternPredicate implementations

Identity invariants should compile into `PatternPredicate` implementations.
The predicate takes relevant threads, strands, and verified proposal evidence;
its result is authoritative. Its descriptor is Cave-readable, labeled derived,
and never enforced on.

Concrete referent mapping:

- Thread (authority relationship: surface -> writer): protected identity
  surfaces keep principal-writer threads.
- Strand (fiber inside a thread): invariant evidence may use hashes, manifest
  entries, audit anchors, serialization markers, and only later a new strand if
  evidence forces one.
- Weave (enforced pattern of threads): identity predicates are part of the weave
  pattern, not side-table rows.
- Channel (axis of load): invariants must hold under mutation and serialization
  at minimum; forced compaction connects through WARD-C1..C6.

Recommended default: predicate-first; no new strand kind until implementation
evidence requires it.

### 3.3 Harness blocks: SurfaceRegion above SurfaceId

A `SurfaceRegion` should be daemon-replayable over a materialized diff:

```rust
pub trait SurfaceRegionPredicate {
    fn materialize(&self, proposal: &MaterializedDiff) -> RegionEvidence;
    fn describe(&self) -> SurfaceRegionDescriptor;
}
```

The descriptor is for humans. The predicate output feeds classification and
Gate 4 replay. It cannot depend on Cave state, agent self-report, or stale
metadata.

Thread options:

- one thread per block: inspectable, but risks threads detached from
  source-authoritative surfaces;
- one thread per source surface, with region evidence on the mutation request:
  closer to Phase 2 and safer by default.

Recommended default: keep threads source-bound; attach region evidence to
proposal classification. Promote a region to thread status only when it has a
stable source-authoritative projection.

---

## 4. Veto windows vs synchronous gates

A synchronous gate answers before write: permit, stage, or reject. For
proposal-eligible targets, the daemon may stage on fray, wait for the required
approval, revalidate, and apply. Protected targets are not proposal-eligible
under RFC-0001 §5.4; principal-authorized protected updates use a separate
audited authority path. Nothing writes before the applicable authority clears.

A veto window has two possible meanings:

1. delayed apply: gates pass, the proposal becomes pending-visible, and the
   daemon applies only after the window expires with no veto;
2. provisional apply: gates pass, the daemon applies immediately, and a later
   veto triggers rollback.

Recommended default: delayed apply. Provisional apply should be forbidden until
Val/Nova explicitly accept rollback semantics. Gate-4 fail-closed and Phase 4's
"no optimistic UI, no queued decisions" posture both prefer visible pending
state over speculative mutation.

Delayed apply needs audit moments:

- `proposal_submitted`: classification, diff hash, affected paths/regions,
  predicate evidence, deadline;
- `proposal_window_opened`: gate evidence and veto deadline recorded;
- one terminal event after deadline or explicit action:

| Terminal event | Close reason | Meaning |
| --- | --- | --- |
| `proposal_approved` | `applied` | Deadline and minimum visibility elapsed, no veto exists, replay matched, and the write committed. |
| `proposal_vetoed` | `vetoed` | A principal veto closed the window before apply. |
| `proposal_rejected` | `evidence_diverged` | Deadline triggered replay and the evidence hash changed. |
| `proposal_rejected` | `revalidation_failed` | Replay could not produce authoritative evidence. |
| `proposal_rejected` | `superseded` | A newer proposal replaced this pending proposal before apply. |
| `proposal_outcome_unresolved` | `recovery_unresolved` | The window is closed, and whether the write happened cannot be determined. Treat it as "may have been written". It is neither `applied` nor any `proposal_rejected` reason. Only an authenticated owner may attest it, and only for an interrupted apply or a history whose submission receipt was committed at or before the Coven #1305 store marker. Automatic recovery must never write it; Coven guarantees that, because Threads cannot tell an owner from a daemon that fills the owner fields in. |

Deadline expiry is a trigger for revalidation, not a successful or failed
terminal state by itself. There is no `proposal_expired` terminal event.

The five standard `WindowCloseReason` values (`applied`, `vetoed`,
`evidence_diverged`, `revalidation_failed`, `superseded`) serialize as
`ProposalWindowCloseAuditDetail` (nested in
`ProposalApprovalAuditDetail::window_close` on `proposal_approved`, and
directly on `proposal_rejected` and `proposal_vetoed`). The sixth reason,
`recovery_unresolved`, rides exclusively on `proposal_outcome_unresolved` and
serializes as `OwnerAttestedCloseAuditDetail` (see §6 decisions #2 and #8).

**Owner-attested close for undeterminable outcomes (Val, 2026-11-30, decision
4.2 option B; 0.3.0).** `recovery_unresolved` exists only for what option A
cannot prove. A valid record:

- names the owner principal as its approver;
- binds an attestation to the proposal, its opening and its submission
  receipt, and carries the window's familiar, ward hash, surfaces and
  channel;
- carries a digest of the authenticated owner request and a non-empty owner
  rationale;
- states which eligible fact makes the outcome undeterminable; pre-marker
  eligibility compares the receipt's committed row id with the marker, never a
  timestamp;
- is decided at or after the original deadline;
- is the window's only terminal.

Contradictory histories stay integrity incidents, and this reason never closes
them: an `apply_audit` row without a terminal, an unbound or late receipt, and
a duplicate, misplaced or malformed apply-intent row are all refused. Threads
makes the record carry owner-ceremony facts and binds it to one window. The
"owner-attested, never automatic" guarantee is Coven's: its owner-only command
must authenticate the owner and pass that identity to
`check_owner_attested_close`. Rules R1–R6 and H1–H8 are in
[`docs/reviews/2026-12-06-owner-attested-close.md`](../docs/reviews/2026-12-06-owner-attested-close.md).

**Restored opening after interrupted owner visibility (Val, 2026-12-03).** When the daemon restores a newly opened proposal from committed replay inputs, matching replay at or after the original deadline leaves the opening held and available for owner inspection if continuous visibility is unproven. The original opening and deadline remain part of its history. An authenticated owner who still wants the change submits a fresh proposal through normal intake and explicitly identifies that replacement when superseding the held proposal. A committed replacement reference and the owner's decision justify exactly one `proposal_rejected` close with reason `superseded` and no replay result. The replacement has a distinct proposal ID, submission receipt, opening and full veto period of its own. Only its own Gate-4 revalidation can authorize its apply. Recovery, elapsed time and repeated requests confer no additional authority.

WARD-C6 matters by analogy: a time-separated, lossy or delayed boundary needs a
ledger. A proposal whose evidence cannot be replayed at deadline fails closed.
Future Cave surfaces should extend `ProposalView` only after daemon evidence
exists; until then unknown or stale veto state renders blocked under Phase 4 §4.

---

## 5. Explicit non-goals

- No general policy engine; README anti-goals and Phase 4 §6 bind.
- No client-side approval authority; Cave forwards, daemon decides.
- No client-side enforcement of v0.1 TOML declarations. The portable
  declaration remains normative and compiles fail-closed into daemon-owned
  typed authority objects.
- No Phase-5 freeze and no changes to frozen Phase 0. The later implementation
  opening is recorded separately in Sections 6–8.
- No weakening of Gate 4; every path ends in live daemon re-materialization.
- No `.af` compatibility work; Phase 3 already decided `.weave` canonical plus
  lossy one-way `.af` exporter.
- No broad runtime capability system; tool grants may classify proposals, but
  runtime chamber authority remains separate.

---

## 6. Recorded design defaults (Val; human coherence acceptance pending)

Val recorded all eight questions on Sage's recommended defaults and opened
implementation against them. The upstream RFC dependencies have since landed.

Record provenance: commit `b085fc8` (`spec(phase-5): record Val+Nova decisions,
open Phase 5`) is authored by Val Alexander and carries
`Co-authored-by: Nova <nova@opencoven.dev>`. This document treats that trailer
as attribution only. Under the September 13 reviewer-ownership amendment,
`threads-uqx.9` requires Val's explicit human acceptance of identified
implementation revisions and their coherence evidence. Agent output, a commit
author field, or a trailer cannot satisfy or simulate that gate.

1. **`ApprovalPath` separate from `Channel`? → YES.**
   Channel remains the load axis (why a thread is stressed). ApprovalPath is
   the promotion ceremony. Conflating them would make Phase 0 load-axis
   semantics ambiguous. `ApprovalPath` proceeds as a distinct type.
   *Both are authoritative in their own dimensions: Channel remains the
   first-class Phase-0 load/enforcement axis, while ApprovalPath selects the
   promotion ceremony. Never derive ApprovalPath from Channel. If this
   separation shifts, revisit all eight decisions.* (Echo, Sage 2026-07-18;
   corrected after independent coherence review 2026-07-19)

2. **Veto windows: delayed-apply or provisional-apply? → DELAYED APPLY ONLY.**
   Matches Gate-4 fail-closed posture and Phase 4 "no optimistic UI, no queued
   decisions." Provisional apply + rollback is a distinct threat model; not
   opening that door in Phase 5.
   *Audit implication: the veto window close event needs an explicit reason
   field (`WindowCloseReason`) — `applied | vetoed | evidence_diverged |
   revalidation_failed | superseded | recovery_unresolved` (the sixth reason,
   `recovery_unresolved`, was added in 0.3.0 under Val's 2026-11-30 decision
   4.2 option B; see §4). Without it, delayed-apply is a post-hoc audit black
   hole. The landed v0.3.0 mapping pairs the window with one of four terminal
   events: `ProposalWindowCloseAuditDetail` on `proposal_approved` (via
   `ProposalApprovalAuditDetail::window_close`), `proposal_rejected`, or
   `proposal_vetoed`, and `OwnerAttestedCloseAuditDetail` on the owner-attested
   `proposal_outcome_unresolved` event; `ApplyAudit` remains separate write
   metadata. (Echo 2026-07-18; aligned with §4 v0.3.0)*

3. **Harness regions: classify ceremony or become threads? → CLASSIFY FIRST.**
   Region → thread promotion only when a stable source-authoritative projection
   exists. Default: threads source-bound, region evidence on proposal
   classification. No premature thread proliferation.
   *Forward-only promotion: if a region reclassifies mid-session, promotion
   applies forward only. Retroactive projection would corrupt the authority
   trail with apparently-authored writes from before the promotion decision.
   (Echo 2026-07-18)*

4. **Invariants: deterministic extraction, identity probes, or both?
   → DETERMINISTIC WHERE POSSIBLE; probes as Gate-3 evidence, not sole authority.**
   Consistent with RFC-0001 rule that LLM-judge-only is forbidden for auto-tier.
   Same logic applies to invariant checking.
   *When deterministic extraction fails or is ambiguous, default is
   fail-closed (no promotion) — not silent fallback to LLM judgment.
   Ambiguity is an explicit ignored/blocked state. (Echo 2026-07-18)*

5. **Must the upstream RFC amendments land before freeze? → YES, SATISFIED.**
   Closure/provenance landed through OpenCoven/familiar-contract PR #3 and the
   fail-closed approval-tier compiler through PR #4. RFC-0001 v0.7.0 preserves
   both obligations.

6. **Cave `ProposalView` extension: daemon contract first or simultaneous?
   → DAEMON CONTRACT FIRST.**
   Cave extension only after daemon read models exist. Consistent with Phase 4
   pattern. That order was preserved; the daemon scheduler landed before the
   Cave contract and forwarding surface (§7). (Echo 2026-07-18)

7. **Preserve display labels `auto`, `familiar_review`, `human_review`,
   `human_required`? → YES — display names preserved, typed variants internal.**
   Daemon owns the typed `ApprovalPath` enum; Cave renders the human-readable
   labels. No mental-model breakage.
   *Label-variant round-trip must be a daemon wire contract, not Cave
   convention. Daemon emits `{variant, label, veto_deadline}`; Cave has zero
   policy freedom over label strings. Daemon should reject at load if a variant
   has no corresponding display label or vice versa. (Sage 2026-07-18)*

8. **Add `proposal_window_opened` audit event? → YES, LANDED.**
   Minimal ledger entry for auditable veto windows. `ward_audit` pairs it with
   one terminal proposal event — `proposal_approved`, `proposal_rejected`, or
   `proposal_vetoed` carrying `ProposalWindowCloseAuditDetail` (via
   `ProposalApprovalAuditDetail::window_close` on `proposal_approved`), or the
   owner-attested `proposal_outcome_unresolved` event carrying
   `OwnerAttestedCloseAuditDetail` (§4, 0.3.0); `ApplyAudit` records only the
   committed write's prior hash and byte count.
   *The close event carries the `WindowCloseReason` field from decision #2.
   The window is a first-class audit interval, not a gap.*

---

## 7. Phase status: initial implementation landed; remediation blocks sign-off

Val opened Phase 5 implementation on 2026-07-18. The initial delivery lanes
below landed; the delivery-status erratum above records the remaining
remediation:

- `threads-uqx.1`, `.11` — design defaults and authority-review corrections.
- `threads-uqx.2`, `.12` — RFC closure/provenance and fail-closed typed
  approval compilation (OpenCoven/familiar-contract PRs #3 and #4).
- `threads-uqx.3`–`.5` — approval types, identity predicates, replayable
  surface regions, audit shape, and evidence commitments (coven-threads PR
  #15).
- `threads-uqx.6` — daemon-owned delayed-apply scheduler and audit
  (OpenCoven/coven PR #430).
- `threads-uqx.7` — fail-closed Cave contract and forwarding surface
  (OpenCoven/coven-cave PR #3628).
- `threads-uqx.13` — repository-owned synthetic retired-Ward corpus and
  follow-up verifier hardening (coven-threads PRs #21 and #22).
- `threads-uqx.8` — compile-or-reject v0.1 invariant migration fidelity
  (OpenCoven/coven PR #464).

Two human gates remain and must not be simulated. They are not the only
remaining work: the remediation gates recorded in `docs/phases.md` still block
coherence acceptance. The September 13 amendment changes the human reviewer
model, not those prerequisites.

- `threads-uqx.9` — Val's human coherence acceptance over the identified landed commits:
  RFC round-trip, Gate-4 fail-closed proof, `Channel`/`ApprovalPath` separation,
  predicate authority, audit coherence, migration fidelity, and Cave behavior.
- `threads-uqx.10` — Val freezes, reaffirms, defers, or rejects the current
  Phase-5 scope after coherence acceptance. The July 29 statement on #14 is
  retained; it is not automatically transferred to later revisions.

Making this decision-record PR ready for review does not satisfy either gate.

---

## 8. Recommendation: initial implementation executed; remediation and freeze outstanding

Val opened Phase 5 implementation to recover semantic approval behavior, not
just document why it was lost. The repository does not infer human approval from
a commit trailer; Val's coherence acceptance remains explicit in `threads-uqx.9`.

Carry forward: approval paths as typed promotion ceremony over existing
channels; harness blocks as daemon-replayable surface-region classifiers;
protected invariants as predicate-authoritative identity checks.

Leave dead: v0.1 stringly declarations as direct enforcement objects;
client-side or descriptor-based authority; provisional apply during veto
windows unless explicitly accepted. Portable declarations remain inputs to the
fail-closed daemon compiler.

The conservative design is not to make Ward more general. It is to restore the
minimum semantic distinctions RFC-0001 still names while preserving the Phase-0
spine: source-authoritative surfaces, predicate-authoritative patterns,
daemon-owned audit, and fail-closed Gate 4.
