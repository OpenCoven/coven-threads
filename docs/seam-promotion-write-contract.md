# SEAM CONTRACT — promotion-write ↔ weave

**Bead:** `threads-ot6` (this repo) · `cmem-r59` (coven-memory mirror, verified against its live Beads database on 2026-09-17; see `threads-5mn`)
**Status:** `[NORMATIVE FOR WHEN BUILT — contract text only; no conforming implementation exists today]`
**Co-owners:** Echo (contract language) · Cody (language-correctness review only)

---

## 0. What this contract is for

`coven memory promote` is planned coven-memory M2 work, not a shipping command.
When that promotion surface produces a write, and that write lands on a surface
`coven-threads` guards, this document is the **single** integration contract
between the substrate side that decides *what* to promote and the authority side
that decides *whether the write is permitted*.

Unless a paragraph explicitly says it is describing current observed behavior,
the sections below are normative for a conforming future implementation.

It is one seam, described once, and tracked in both repos.

---

## 1. Boundary — non-negotiable

PHASE-0-DESIGN §3.3.1 anti-non-negotiable governs and is quoted verbatim:

> **Anti-non-negotiable:** `coven-threads` does not own retrieval, promotion, or dreaming. It owns *authority over writes to the protected surface, gated by the weave*. Scope creep here fragments the atomic-ship trio. Hold the line.

Therefore:

| Concern | Owner |
| --- | --- |
| What is worth promoting | coven-memory |
| Candidate selection, ranking, dedup, dreaming | coven-memory |
| Promotion trigger and cadence | coven-memory |
| Effective channel determination (§2) | coven daemon |
| Whether a promotion write may commit | coven-threads (via daemon) |
| Classification, gate, approval, and audit-record contracts | coven-threads |
| Staging, commit-time replay, filesystem writes, and audit persistence | coven daemon |

`coven-threads` MUST NOT gain a promotion policy. `coven-memory` MUST NOT gain a
permit decision. Neither side may infer the other's answer.

**Corollary from §3.3.2 (source-authoritative retrieval):** a promotion write
targets a *source-authoritative surface* only. No thread terminates on a
promoted view, retrieval cache, or index. A write is outside this contract only
when daemon-owned canonical materialization establishes that it touches
exclusively derived structures, not a source-authoritative or protected surface.
A caller's derived-target label cannot establish that exemption; unresolved
targets fail closed. Tampering on derived structures is detected by
re-derivation, not by gating the derived structure itself.

---

## 2. Channel — `Channel::Deliberate`

For a conforming promotion implementation, the effective channel MUST be
`Channel::Deliberate`.

This is not a new decision; PHASE-0-DESIGN §2.4 already defines the channel as
*"deliberate compaction (promotion, dreaming, memory flush). Familiar-initiated,
principal-gated."* Promotion is the named referent. The contract records it so
neither side re-litigates it.

**Hard constraint (Phase 5 decision 1):** `ApprovalPath` MUST NOT be derived from
`Channel::Deliberate`. Channel is the load axis; ApprovalPath is the promotion
ceremony. They are orthogonal and both first-class. A promotion write being
`Deliberate` says nothing about which ceremony clears it.

`Channel::Deliberate` is normative contract language here, not a description of
current daemon behavior.

**NOT YET IMPLEMENTED — `threads-xpo`:** current daemon code does not expose a
promotion submission path and does not reach `Channel::Deliberate`. Verified
again on 2026-09-16 against coven `origin/main`: no construction site produces
`Channel::Deliberate` and no `coven memory promote` surface exists. The census
classifier at `crates/coven-cli/src/ward_audit_census.rs` does parse a stored
`"deliberate"` channel, but that is a read path over existing audit history, not
a submission path.

**Channel authority — decided by Val, 2026-09-16.** When the boundary exists,
the daemon determines the effective channel from the promotion route itself. A
caller-supplied channel label is descriptive only and MUST NOT be an input to
that determination. Where a label is supplied and disagrees with the determined
channel, the daemon MUST reject the submission rather than coerce it or silently
ignore the disagreement.

This settles the question §2 previously left open between "the daemon
determines" and "coven-memory declares, the daemon revalidates". The declaring
side does not hold channel authority. It does not widen any write authority:
determining a channel is not permission to commit, and §3 still decides whether
the write may land.

**Channel coverage — decided by Val, 2026-09-16 (`threads-7gw`).** A thread
declares `Deliberate` coverage *per thread*, as `pattern.rs` already intends.
`Deliberate` is **not** added to the RFC-0001 §4.1 structural floor.

Concretely, the daemon's single `PROTECTED_CHANNELS` value is split into the two
roles it currently serves at once: the `AllSurfacesHoldOnChannels` predicate goes
on requiring `[Forced, Serialization, Mutation]`, while `holds_under` gains
`Deliberate` only for promotion-eligible, non-protected surfaces.

Protected (Tier 0) surfaces therefore keep refusing a `Deliberate` write at
`RejectReason::ChannelNotCovered`, the earliest gate, rather than admitting it to
a later tier refusal. §3.2 is unconditional either way; this keeps the refusal
reason precise about *why* the write was refused.

**Migration hazard, stated once.** `holds_under` is committed into each thread's
weave leaf, so granting coverage changes `ward_hash`. A veto window records its
`weave_hash` as part of its complete submission authority, and a window opened
under the old hash cannot be reconciled against the new one. Land this while no
window is open. The 2026-09-15 deployed census recorded zero opened windows and
no pending state, so this change is currently free and will not stay that way
once the system carries real traffic.

---

## 3. Target classification — the fork that matters

The daemon classifies the promotion write's **materialized** target. Declared
target is advisory; materialized target is authoritative (Gate 4).

### 3.1 Proposal-eligible target (Tier 1–3)

Runs the normal Phase-5 pipeline: `ProposalClassification` → gates → staging →
`ApprovalPath` → applicable approval ceremony → live Gate-4 replay → apply.
Only the veto-window approval paths open a window; escalation to a human path
does not create one.

**[PROPOSED] Recommended default ceremony:** `ApprovalPath::FamiliarCoherence { veto }`.

Rationale: promotion is familiar-initiated compaction of the familiar's own
memory. The familiar-coherence gate is the ceremony whose question ("does this
still cohere with who this familiar is?") matches what promotion actually risks.
`AutoRegression` is too thin — promotion has no deterministic regression suite
that would catch semantic drift. The proposal aims to avoid unnecessary human
ceremonies for routine promotion; it does not waive required human authorization.

RFC-0001 §3.4 still governs continuity-bearing admissions: loop-originated
entries, including sleep-time or reflection output, MUST carry explicit human
authorization before admission, regardless of provenance validity. Unknown
origin is treated as loop-originated; unknown continuity-bearing status is
treated as continuity-bearing. Familiar coherence or an unvetoed window is not
a substitute for that authorization. Its scope was settled on 2026-09-16: each
promoted entry carries its own authorization, so the ceremony chosen here never
converts promotion into an unattended process (§5.1). Admission evidence follows
§5.1 below; these requirements do not make protected targets proposal-eligible.

This default remains proposed pending Cody's language review and later Nova
ratification. It is a floor, not a ceiling. Highest ceremony still wins for the
proposal as a unit: a promotion write touching a high-risk semantic region
elevates normally.

### 3.2 Protected target (Tier 0)

**Rejected from the proposal pipeline. No exceptions, no fingerprint escape.**

RFC-0001 §5.4 and Phase-5 §3.1 both hold: every declared *or materialized* diff
touching the protected surface is rejected at Gates 1, 2, and 4. A promotion
write is not privileged. "The memory substrate wanted it" is not authority.

If a principal genuinely wants promoted content on a protected surface, that is a
**principal-authorized Ward update** — a separate, daemon-owned, independently
authorized path outside `ApprovalPath`, audited as `principal_authorized_write`.
It is not reachable by `coven memory promote` and coven-memory MUST NOT offer it
as a promotion outcome.

> **Cross-bead dependency:** the implementation in `threads-dgg` must conform
> to this clause and its governing RFC/Phase-5 requirements, not redefine them.
> The original protected-proposal defect is closed under OpenCoven/coven#887
> at accepted daemon `226bfcc8`. That finite closure does not prove a promotion
> route that does not yet exist. Promotion-specific runtime proof remains in
> `threads-lm4`.

---

## 4. Fail-closed on unknown edges

Every ambiguity resolves to reject. Never to permit, never to a default surface,
never to LLM judgment.

The following tables distinguish validator admission failures from terminal
closes of opened veto windows. `RejectReason` (`validate.rs`) names validator
rejections; `WindowCloseReason` (`approval.rs`, recorded by the audit layer)
names terminal reasons for opened windows (§5.2). These are not an exhaustive
vocabulary for every daemon rejection: a human/no-window path does not acquire
a window close merely because a proposal is rejected.

The validator checks surface registration and writer binding before checking
the thread under the requested channel. Uncovered channels and snapped threads
reject; a fray result returns `Verdict::DegradeToProposal` before weave-coherence
evaluation, not a `RejectReason`. Under Phase-5 §4, the daemon may stage on fray
only for proposal-eligible targets. Degradation does not override §3.2's
protected-target rejection.

**Admission rejections — `RejectReason`:**

| Condition | Verdict | Existing `RejectReason` |
| --- | --- | --- |
| Target surface not registered in the weave | reject | `UnknownSurface` |
| Promoting familiar holds no thread to that surface | reject | `WriterNotBound` |
| Thread does not cover `Channel::Deliberate` | reject | `ChannelNotCovered` |
| Thread snapped | reject | `ThreadSnapped` |
| Weave pattern predicate does not hold | reject | `WeaveBroken` |
| Surface degraded at this surface | reject | `SurfaceDegraded` |
| Validator panicked | reject | `ValidatorPanic` |

**Opened-window terminations — `WindowCloseReason`:**

| Condition | Verdict | Existing `WindowCloseReason` |
| --- | --- | --- |
| Materialized target ≠ declared target (Gate-4 replay divergence) | reject | `evidence_diverged` |
| Evidence cannot be re-derived at deadline | reject | `revalidation_failed` |
| Live revalidation fails at apply time | reject | `revalidation_failed` |
| A newer proposal supersedes this one | reject | `superseded` |

The listed conditions use existing reasons. This seam does not define a new
rejection vocabulary or replace the daemon's other admission checks.

**Rejection output constraint:** a rejection concerning a protected target MUST
NOT echo protected values back to the caller. coven-memory receives the verdict
and the reason kind, never the guarded content.

---

## 5. Audit

### 5.1 Admission

A committed promotion write emits `memory_entry_admitted`, carrying
`entry_hash` and `source_attestation`.

Under RFC-0001 §3.4 and §5.6, `source_attestation` MUST identify a prior committed
Ward state or principal-authorized write event in the append-only audit log.
Before admission, the daemon MUST validate that provenance: resolve the referent,
check its required evidence fields, and re-check its required hash fields under
RFC-0001 §5.6.1. Unresolved referents, missing required evidence, or invalid
provenance anchors MUST be rejected, not merely recorded. A substrate-origin
description alone does not satisfy this field.

The attestation is **evidence, not authority**: validated provenance does not
replace authorization or the gates. For loop-originated continuity-bearing
entries (§3.1), the `memory_entry_admitted` event MUST additionally carry the
`principal_authorization` required by RFC-0001 §3.4 and §5.6.
`entry_hash` follows RFC-0001 §5.6.1: SHA-256 over the admitted entry's exact
canonical UTF-8 bytes, without wrapper or newline normalization.

This preserves PHASE-0-DESIGN §2.2's predicate-vs-descriptor discipline:
caller assertions are not enforcing predicates. These are future admission
requirements, not a claim that the current audit-row constructor validates
provenance or supplies the required human-authorization evidence.

**Attestation anchor — decided by Val, 2026-09-16 (`threads-vd8`).** Both
RFC-0001 §5.6 referents stay valid. A promotion admission resolves its
`source_attestation` against **committed Ward state** — the most recent
`(ward_version, ward_hash)` pair recorded by a `ward_updated` event — and that
is the referent promotion actually uses. `principal_authorized_write` remains a
valid referent in this contract but is **unreachable** while the separate
authenticated protected-write authority stays disabled fail-closed
(OpenCoven/coven#887). A promotion outcome that would require it therefore
cannot occur yet. Nothing here re-enables that route as a side effect.

This extends rather than replaces the 2026-08-10 ruling that
`source_attestation` carries a *reference* to the authorizing record and never a
content digest. That ruling settled the shape; this one names which referent
promotion resolves against and which is merely still valid.

**Prerequisite this creates.** The daemon records no `ward_updated` events
today, so there is no committed Ward state in the log for any attestation to
resolve against — the concept RFC-0001 §2 defines is currently not instantiated
at runtime. Emitting committed Ward state, including the genesis write whose
`principal_authorization` requires no prior committed state, is a **prerequisite
for any conforming promotion admission**, not a later refinement.

**And a floor under both referents (2026-09-16).** RFC-0001 §5.6 requires
`principal_authorization` on `ward_updated` *and* `principal_authorized_write`
alike, and a fingerprint match is not authorization — OpenCoven/coven#887's
accepted disposition is explicit that matching text cannot upgrade authority. So
no conforming promotion admission is reachable until an authenticated,
operation-bound principal authority path exists, whichever referent this section
had selected. The anchor decision above stands; it is simply not yet reachable.

**Authorization scope — decided by Val, 2026-09-16 (`threads-vd8`).** Promotion
is a self-improvement loop under RFC-0001 §3.4, and an entry whose origin cannot
be determined is treated as loop-originated, so this governs promotion generally
rather than an unusual subset. Each promoted entry carries its **own**
`principal_authorization` on its `memory_entry_admitted` row. A standing,
session-wide, or batch grant does not satisfy §3.4.

The practical consequence is deliberate and worth stating plainly: **promotion
is a review queue, not a background process.** No §3.1 ceremony substitutes for
this authorization, as §3.1 already records.

### 5.2 Proposal lifecycle

A promotion write routed through a veto-window approval path in §3.1 emits:
`proposal_submitted` → `proposal_window_opened` → exactly one terminal event
(`proposal_approved`/`applied`, `proposal_vetoed`/`vetoed`, or `proposal_rejected` with `evidence_diverged`, `revalidation_failed`, or `superseded`). From 0.3.0 the owner can also close an eligible window whose outcome cannot be determined with `proposal_outcome_unresolved`/`recovery_unresolved`. Only Coven's owner-only command may write that event. Threads binds the record to one window and refuses contradictory history, but cannot tell the owner from a daemon that fills the owner fields in, so "never automatic" is Coven's guarantee ([owner-attested close](reviews/2026-12-06-owner-attested-close.md) §3.3). No opened window may be left without a typed close.

Human approval paths do not emit `proposal_window_opened` and have no
`window_close` payload. They must not be substituted for an already-open
window to evade its terminal-close obligation.

> **Verification scope.** Val closed `threads-980` on September 17, 2026 at the [recorded daemon revision](phases.md). A promotion producer still needs its own end-to-end proof of the typed lifecycle, including the [remaining recovery cases](phase-5-readiness.md).

### 5.3 Defect found while drafting — `channel` was dropped

`WardAuditRecord::for_memory_entry_admitted` (`crates/coven-threads-core/src/audit.rs`)
constructed its row with `channel: None`.

This contract requires promotion writes to be `Channel::Deliberate`, and requires
that fact to be *auditable*. As written, the admission row could not distinguish a
promotion-driven admission from any other. That was a legibility hole in the
single daemon-owned `ward.audit` store Phase 0 §3.4 exists to keep coherent.

**Resolved 2026-09-16 (`threads-55s`).** The constructor now takes
`channel: Option<Channel>` and records it, matching `for_apply` in the same file.
The column is nullable, the `memory_entry_admitted` CHECK constrains only
`detail`, and no trigger reads `channel`, so this required no migration and left
the main-schema and trigger fingerprints unchanged.

The fix is constructor-level. No daemon submission path can supply
`Channel::Deliberate` yet (`threads-xpo`), so the end-to-end round-trip this
section ultimately needs — a real promotion admission observable as `deliberate`
in `ward_audit` — remains unproven and is tracked there, not here.

---

## 6. What this contract does not decide

- Promotion cadence, batching, or retry — coven-memory M2.
- Whether promotion runs during dreaming — coven-memory M2.
- Any new `Channel` variant. §2 uses an existing one.
- Any new strand kind. Phase-5 §3.2 default holds: predicate-first, no new strand
  until implementation evidence forces one.
- Cave surfacing of pending promotion proposals. Phase 4 §4 governs: unknown or
  stale veto state renders blocked. No optimistic UI.

---

## 7. Language-only acceptance

This document satisfies the language-only acceptance criteria when:

1. Val accepts the language as a specification under the adopted solo-maintainer
   review policy (`specs/PHASE-5-SOLO-MAINTAINER-REVIEW.md`). Agent passes —
   Echo on contract language, Cody on language correctness, and neither on an
   implementation shape for a command that does not yet exist — are supporting
   engineering evidence, not a separate human acceptance.
2. §2 stays explicit that it is normative for when built and carries the
   `NOT YET IMPLEMENTED — threads-xpo` marker while no
   `Channel::Deliberate` submission path exists.
3. This document does not ratify a phantom coven-memory mirror ID. It may point
   to `threads-5mn` and the coven-memory `SEAM` tracker row, but it MUST NOT
   invent a bead identifier.
4. §3.1 stays marked `[PROPOSED]`; the default ceremony is not frozen as a
   decision here.
5. This section stays aligned with `threads-ot6` so the bead and contract do
   not encode divergent gates.
6. The status header continues to say the contract is normative for when built
   and that no conforming implementation exists today.

Observed-runtime proof for protected-route prohibition, typed terminal closes,
and admission-channel audit remains outside this bead (`threads-lm4`,
`threads-dgg`, `threads-980`, `threads-55s`).

---

_Sage review pass, 2026-08-06: §4 split into the two actual vocabularies —
`RejectReason` (admission) vs `WindowCloseReason` (lifecycle) — after verifying
both against `validate.rs` and `audit.rs`. The original table implied one
rejection vocabulary where the code has two. No semantic change._

_Echo, 2026-08-06. Original draft was written from the coven-threads side only.
Repository-owned coven-memory docs checked in this review confirm the seam
exists and is tracked there as `SEAM`, but they do not establish a specific
mirror bead ID or ratify the rest of the substrate-side behavior. `threads-5mn`
remains open for the exact linkage, and implementation claims on the memory side
still need Cody plus the coven-memory owner to confirm._
