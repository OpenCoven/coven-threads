# Dated reviews and evidence

Each file here records what was known, decided, or proposed on its date. The
records are **immutable**. A later record supplements or supersedes an earlier
one, and the earlier one is never rewritten. For current status read the
[delivery ledger](../phases.md), not the newest file here.

Agent-prepared packets are engineering evidence. None of them is Val's
coherence acceptance (#13) or the later freeze or reaffirmation (#14).

**Kinds:**

- **decision:** a maintainer decision or decision proposal;
- **evidence:** an evidence packet or addendum;
- **handoff:** a consolidated reading guide for a later decision;
- **review:** an engineering or documentation review;
- **scope:** a scoping record for planned work.

## Adding a record

1. Name the file `YYYY-MM-DD-<topic>.md`, using the date the observation was
   made.
2. State its scope, the exact source revisions it observed, and what it does
   **not** accept.
3. Add a row to the table below, newest last.
4. To correct a record, add a new dated record. Don't edit the old one. A
   short "historical record" banner pointing to the newer record is the only
   permitted edit.

## Index

| Date | Record | Kind | What it covers |
|---|---|---|---|
| 2026-09-11 | [Readiness review](2026-09-11-landscape-and-readiness.md) | review | Dated landscape, documentation corrections, and engineering recommendations for the open review gates. |
| 2026-09-12 | [Boundary proof remediation](2026-09-12-boundary-proof-remediation.md) | review | The historical `d01136f7` / `e4a58637` boundary-proof checkpoint and its remediation. |
| 2026-09-12 | [Execution checkpoint](2026-09-12-execution-checkpoint.md) | review | Phase-5 execution checkpoint: the current-checkout daemon observation lane unblocked on a main-based revision. |
| 2026-09-12 | [Handoff integration review](2026-09-12-handoff-integration-review.md) | review | Disposition of Nova's handoff: integrate the delivery direction and keep Phase 5 active. |
| 2026-09-12 | [Nova handoff](2026-09-12-nova-handoff.md) | handoff | Threads delivery and Phase-5 readiness after the documentation, governance and privacy rollout. |
| 2026-09-13 | [Engineering acceptance](2026-09-13-engineering-acceptance.md) | handoff | Phase-5 engineering acceptance of three root blockers, and the operator handoff. |
| 2026-09-14 | [Native reliability handoff](2026-09-14-native-reliability.md) | handoff | September 14 fixture corrections, accepted diagnostics, exact source receipts, and remaining engineering/operator boundaries. |
| 2026-09-15 | [Deployed audit-census](2026-09-15-deployed-audit-census.md) | evidence | September 15 read-only disposition of the accessible deployed profile for `threads-980` / OpenCoven/coven#886: zero opened veto windows, and the scope limits of that negative. |
| 2026-09-16 | [Promotion-path scope](2026-09-16-promotion-path-scope.md) | scope | September 16 scope for the `Channel::Deliberate` submission path (`threads-xpo`): what is already channel-generic, the two decisions that gate it, and the implementation surface. |
| 2026-09-16 | [Ward-state emission decisions](2026-09-16-ward-updated-emission-decisions.md) | decision | September 16 decisions for `threads-vdv`: what `ward_version` is, what backs `principal_authorization`, and the descriptor-strength limit of that binding. |
| 2026-09-17 | [Maintainer decisions](2026-09-17-maintainer-decisions.md) | decision | September 17 decisions: OpenCoven/coven#886 closed on the workstation-profile census, the authority path kept fail-closed indefinitely, `threads-76z` won't-fix, and OpenCoven/coven#1082 merged. |
| 2026-10-01 | [Status reconciliation](2026-10-01-status-reconciliation.md) | review | October 1 reconciliation of current-status text with later downstream state: native follow-up closures, the latest published release pin, live Cave acceptance progress, and what remains. Accepts nothing. |
| 2026-10-09 | [Coherence packet `226bfcc8`](2026-10-09-coherence-packet-226bfcc8.md) | evidence | The eight-item Phase-5 coherence mapping for #13 at pinned versions. |
| 2026-10-11 | [Maintainer decision proposal](2026-10-11-maintainer-decisions.md) | decision | A decision proposal that remains unadopted; it records no narrowing of #13 item 4 and no acceptance. |
| 2026-10-13 | [Coherence packet `f772b513`](2026-10-13-coherence-packet-f772b513.md) | evidence | #13 follow-up at Set B, assembled from three read-only parts and cited CI runs. |
| 2026-10-20 | [Coherence packet `c658603d`](2026-10-20-coherence-packet-c658603d.md) | evidence | #13 item 4 (audit completeness) re-checked at a Coven revision containing coven#1305. Historical Set C evidence. |
| 2026-10-28 | [Current-scope coherence](2026-10-28-current-coherence.md) | evidence | The eight-item packet for #91 and #13, with full source tuples, receipts, unknowns and residuals. |
| 2026-10-28 | [Keyring differential](2026-10-28-keyring-differential.md) | evidence | Delivery of #93 and #88 item 2 through PR #98: the expanded keyring differential and the parser correction it exposed. |
| 2026-10-28 | [Signer parity](2026-10-28-signer-parity.md) | evidence | Delivery of the #99 signer-parity rule through PR #102 and the guarded-ID follow-up. |
| 2026-10-29 | [Authority-model pilot](2026-10-29-authority-model-pilot.md) | evidence | The #95 authority-transition model pilot, as research evidence for Val's review. |
| 2026-10-30 | [Coherence decision handoff](2026-10-30-coherence-decision-handoff.md) | handoff | Consolidated reading guide for all eight #13 criteria, the accepted root dossiers, and the remaining scope and wording decisions. Selects no disposition. |
| 2026-11-06 | [Coherence addendum](2026-11-06-coherence-addendum.md) | evidence | Additive observation maintaining the October 30 handoff, from authenticated reads of the #13 issue state. |
| 2026-11-08 | [Coherence addendum](2026-11-08-coherence-addendum.md) | evidence | Source observation adding Coven and Cave changes after November 6. |
| 2026-11-08 | [Approval-tier load supplement](2026-11-08-approval-tier-load-supplement.md) | evidence | Approval-tier load evidence supplementing the October 30 handoff and the November 6 and 8 addenda. |
| 2026-11-10 | [Audit-census evidence](2026-11-10-audit-census-evidence.md) | evidence | Historical November 10 candidate for audit-lifecycle evidence and census wording; PR #86 later merged with corrected wording in #123. |
| 2026-11-12 | [Retention and engineering dispositions](2026-11-12-retention-and-engineering-dispositions.md) | evidence | The #110 consumer implementation candidate, and #107, #109 and #115 evaluated for maintainer disposition. |
| 2026-11-16 | [Coherence addendum](2026-11-16-coherence-addendum.md) | evidence | Source observation supplementing the November 6 and 8 addenda, including the #86 criterion-4 wording correction. |
| 2026-11-28 | [Held audit candidate evidence](2026-11-28-coherence-evidence.md) | evidence | What the November 28 replay of eight audit journeys and 25 census observations proves, and what it doesn't. |
| 2026-11-28 | [Kani measurement](2026-11-28-kani-measurement.md) | evidence | The one-time Kani measurement of the bounded authority model: four safety harnesses and the erratum-1 control. |
| 2026-12-03 | [Restored-window supersession](2026-12-03-restored-window-supersession.md) | evidence | Criterion 4 evidence for restored windows after Val selected explicit owner supersession and fresh intake. |
| 2026-12-06 | [Owner-attested close](2026-12-06-owner-attested-close.md) | decision | Agent-prepared design record and decision proposal for #144: the owner-attested `recovery_unresolved` close, the `current_v030` audit schema and its migration, the independent-review dispositions, and the residuals and names left for Val. |
| 2026-12-10 | [Requalification rehearsal](2026-12-10-requalification-rehearsal.md) | evidence | A rehearsal of the common-tuple requalification at the 0.3.0 candidate tuple (Coven `61471a00`, Threads `9484d5b`): per-criterion status, replay counts and gaps. It accepts nothing. |
| 2026-12-11 | [T-MAIN pin addendum](2026-12-11-t-main-pin-addendum.md) | evidence | Retained Linux, macOS and Windows daemon state at the #152 pin (Coven `a88b603d`, Threads `256fa62f` core) replayed offline; every figure matches the 2026-11-29 packet (draft #131). Changes no criterion. |
| 2026-12-12 | [Post-landing tuple addendum](2026-12-12-post-landing-tuple-addendum.md) | evidence | What Coven main `225d1260` with released Threads 0.3.0 shows two days after the requalification rehearsal of 2026-12-10: hosted results on three platforms, a Windows replay, the criterion 3 census with the Castle root refusal, and two failed local macOS attempts. It accepts nothing. |
| 2026-12-13 | [Phase requirements conformance](2026-12-13-phase-requirements-conformance.md) | evidence | Every normative statement in the Threads specifications, RFC-0001 and the automation-authority profile (617 rows) checked against code and tests, with an independent recheck, a mutation run on the reference validator and a reverse search for unwritten behavior. It accepts nothing. |
| 2026-12-16 | [Castle writer assessment](2026-12-16-castle-writers.md) | evidence | Dispatch and file classification, the peer-write reproduction, local candidates and remaining Windows and delivery gates. |
| 2026-12-28 | [Recovery and terminal evidence](2026-12-28-recovery-evidence.md) | evidence | Manual three-platform replay, open-window routes and the mismatched-copy decision at Coven `36ca01e9`. Criterion 4 remains open. |
| 2026-12-29 | [Recovery transitions across revisions](2026-12-29-recovery-transitions.md) | evidence | Two candidate exits under Coven #2169, committed-source comparison and remaining decisions. |
| 2027-01-02 | [Phase-5 blocker status and handoff](2027-01-02-phase5-blocker-handoff.md) | handoff | Repo-local conformance closures (C1/C2/C5/C7/C8, promotion seam, #109 API coverage), Criterion-1 §4-vs-§6 and §3.1 spec diffs, cross-repo prerequisites at `36ca01e9`, and reserved human gates (#13/#14/#111). Accepts nothing. |
| 2027-01-02 | [Phase-5 spec wording alignment and live status addendum](2027-01-02-phase5-spec-alignment-and-live-status.md) | evidence | Maintainer-authorized Criterion-1 §3.1 (`P5-019`) and §4/§6 (`P5-090`/`P5-103`) wording alignment in `specs/PHASE-5-APPROVAL-SEMANTICS.md`, plus live `2027-01-02` UTC GitHub status (`#177` merged at `79b0095`, `#111` no active window, `coven#2169`/`#2036` closed, `coven-cave#6723` PR `#7005` merged, `coven-host#42`/`coven#1901`/`#2003` open). Accepts nothing. |
