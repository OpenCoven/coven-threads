# Architecture

Coven owns the authority boundary. The daemon resolves the request against live state, invokes Threads for typed validation, and owns authentication, staging, filesystem effects, and recovery. The [delivery ledger](phases.md#current-decision) records current Phase 5 evidence and the scope of the accepted engineering dossiers.

## Where coven-threads sits

![Clients reach the daemon over local IPC. The daemon contains Threads and owns protected writes.](diagrams/stack.png)

[Open the full-size diagram](diagrams/stack.png)

Coven serves same-user local IPC over a filesystem-permission-protected Unix socket on Unix-like systems and an owner-only named pipe on Windows. The daemon locates its SQLite store and proposal state under the selected `COVEN_HOME`. The [Coven safety model](https://docs.opencoven.ai/docs/reference/safety) describes the runtime boundary and the [source-adjacent contract](https://github.com/OpenCoven/coven/blob/f2cba7883c60269a986da37e01cbe8a2b6dda577/docs/SAFETY-MODEL.md) documents the IPC model. OS access to local IPC gives a client a way to submit requests. Authority to perform each protected action comes from the daemon's route and live authorization checks.

Threads runs inside the daemon as a Rust library. A caller can invoke the public library over its own inputs. A verdict becomes effective only through the trusted daemon's use of authoritative inputs and its commit path. Coven owns the API and wire responses that clients see.

## Relationship to RFC-0001 and to Ward

[Familiar Contract RFC-0001 §5](https://github.com/OpenCoven/familiar-contract/blob/bcaa5df8636d25ea334bf0c376ca890194c3cb2f/rfcs/RFC-0001-familiar-contract.md#5-the-ward) governs Ward. It requires structural separation from familiar-controlled logic, deterministic compilation of approval tiers, and four gates on proposals. Gates 1 and 2 establish scope from both declared targets and the materialized diff. Gate 3 validates and classifies evidence. Gate 4 rechecks the current Ward and the canonical diff immediately before apply. Principal-authorized protected changes use separate audited paths under §§4.1 and 5.6.

The [Phase 0 design](../specs/PHASE-0-DESIGN.md) defines the Threads vocabulary and typed gate. The [authority model](authority-model.md) explains the three verdicts. [Channels and strands](channels-and-strands.md) links the compaction requirements to WARD-C1–C7. [Coven's runtime docs](https://docs.opencoven.ai/docs/guide/architecture) describe the surrounding daemon and client architecture.

## The end-to-end enforcement flow

![The daemon refuses protected proposals and sends eligible proposals to classification and approval. Direct eligible edits must clear the daemon commit checks.](diagrams/enforcement.png)

[Open the full-size diagram](diagrams/enforcement.png)

1. A client submits a request over local IPC. The daemon identifies the route, loads current Ward and workspace state, and evaluates authorization and materialized targets. An invalid target can refuse the batch before staging or write.
2. When the daemon evaluates a gated surface, it derives the weave and a `MutationRequest` from the resolved surface, writer, channel, and available identity evidence. It calls [`validate_fail_closed`](../crates/coven-threads-core/src/validate.rs). Threads evaluates writer binding, channel coverage, tension, strand requirements, and the authoritative weave predicate. The daemon supplies the evidence about current bytes and principal authority.
3. `Permit` lets the daemon continue with the applicable final checks, conditional write, and audit path. `Reject` refuses the change. `DegradeToProposal` supplies a typed fallback for proposal-eligible targets. The daemon refuses any proposal batch that touches protected targets, including when the forbidden target is discovered by materialization or final replay.
4. Eligible proposals enter classification, staging, and approval as described below. Cave and other clients can show decisions or forward requests. The daemon alone establishes and commits the final decision.

At the reviewed pin, `POST /familiars/{id}/edits` refuses Tier-0 and Ward-control targets before it can stage a proposal. A request-body key fingerprint does not establish principal authority. The separate audited principal path is an RFC requirement. The bounded direct-edit E2E case exercises an editable target. Follow [`apply_familiar_edits`](https://github.com/OpenCoven/coven/blob/f2cba7883c60269a986da37e01cbe8a2b6dda577/crates/coven-cli/src/api.rs#L6222) into [`gate_protected_edits`](https://github.com/OpenCoven/coven/blob/f2cba7883c60269a986da37e01cbe8a2b6dda577/crates/coven-cli/src/threads_gate.rs#L338). The [E2E contract](testing/e2e-contract.md#5-required-black-box-journeys) identifies the supported request journeys and their evidence requirements.

## The `ward.audit` store

RFC-0001 §5.6 names the conceptual Ward audit log. Coven implements it in one append-only SQLite table, `ward_audit` in `coven.sqlite3`. Threads defines [record shapes, event details, SQL, and schema migration contracts](../crates/coven-threads-core/src/audit.rs). Coven owns connections, transaction ordering, capacity reservations, appends, and recovery of durable effects. WARD-C6 compaction events use the same audit contract.

The daemon records apply-audit rows and baseline advancement in one SQLite transaction on the direct eligible-edit path. The file write uses a separate commit path. When audit persistence fails after a file write, the API reports the applied state so a caller can avoid a blind retry. [Coven direct-write persistence](https://github.com/OpenCoven/coven/blob/f2cba7883c60269a986da37e01cbe8a2b6dda577/crates/coven-cli/src/api.rs#L6880)

The 0.3.0 contract classifies the exact current schema as `current_v030`; it distinguishes missing, prior (`current_v020`), known legacy, and unknown shapes. Each forward migration (legacy to `current_v020`, `current_v020` to `current_v030`) verifies its precondition and resulting fingerprint within a SQLite transaction. The rollback to `current_v020` is defined only while no `proposal_outcome_unresolved` row exists. Runtime startup and write paths must refuse unrecognized shapes. The [delivery ledger](phases.md#current-decision) tracks the Coven consumer that pins 0.3.0.

## Phase 5: approval semantics and delayed apply

The [Phase 5 decision record](../specs/PHASE-5-APPROVAL-SEMANTICS.md) defines proposal approval over the existing Ward. `Channel` describes the load on a thread, and `ApprovalPath` describes the ceremony required for an eligible proposal. RFC-0001 §5.3.1 requires the authority layer to bind declared blocks to deterministic extractors and compile named tiers into typed paths.

### Division of labor: this crate defines the contract, the daemon executes

- [`ApprovalPath`](../crates/coven-threads-core/src/approval.rs) provides the ordered paths `AutoRegression`, `FamiliarCoherence`, `HumanApproval`, and `HumanApprovalWithRationale`. `ApprovalPathWireEnvelope` checks the typed variant against its wire label. Cave renders the typed state supplied by Coven.
- `ProposalClassification` binds the channel, touched surfaces and regions, the minimum tier, the selected approval path, and the diff-and-region `evidence_replay_hash`. The daemon derives the classification from live inputs and applies the strongest applicable floor to the entire batch.
- `VetoWindow` represents the deadline and minimum-visible floor. The daemon owns the clock, publication and pending state. Cave's live visibility and veto reachability require separate producer-bound evidence.

### The delayed-apply flow

![Eligible proposals enter a typed approval path. A windowed proposal waits for the deadline and minimum visibility. All apply paths revalidate live evidence and conditionally commit. Opened windows are audited through a typed terminal close.](diagrams/delayed-apply-scheduler.png)

[Open the full-size diagram](diagrams/delayed-apply-scheduler.png)

1. After scope and materialization checks, Coven evaluates the applicable validation evidence and records submission. Windowed paths publish pending-visible state and record the opening.
2. Before an opened window can apply, the deadline and minimum visibility must have elapsed and the proposal must remain free of veto or supersession. Explicit-approval paths require their applicable human approval and rationale. `AutoRegression { veto: None }` has no window.
3. Before apply, Coven re-materializes the diff, replays the committed region evidence, and checks the current approval policy, Ward and identity bindings. The replay hash commits diff and region evidence. Identity and writer binding have separate evidence and must survive the final commit check. The daemon uses the revalidated inputs on its conditional write path.
4. Pending state carries no write authority. If evidence diverges, becomes unavailable, or fails final checks, the daemon refuses apply. Deadline expiry triggers revalidation. An interrupted write is reconciled from durable facts.

### The audit lifecycle

For an opened window, the contract requires an ordered `proposal_submitted`, `proposal_window_opened`, and exactly one typed terminal close. The table lists the 0.2.0 close vocabulary and the owner-attested reason that 0.3.0 adds.

| Terminal event | Close reason | Meaning |
| --- | --- | --- |
| `proposal_approved` | `applied` | The write committed after successful revalidation. |
| `proposal_vetoed` | `vetoed` | A principal stopped the window before apply. |
| `proposal_rejected` | `evidence_diverged` | Live evidence disagrees with the committed evidence. |
| `proposal_rejected` | `revalidation_failed` | Final validation could not establish authority. |
| `proposal_rejected` | `superseded` | A newer proposal replaced the pending one. |
| `proposal_outcome_unresolved` | `recovery_unresolved` | The owner closed a window whose outcome cannot be determined; the target **may have been written**. Added in 0.3.0; see the [owner-attested close](reviews/2026-12-06-owner-attested-close.md). |

Only [Coven’s authenticated owner route](https://github.com/OpenCoven/coven/blob/f2cba7883c60269a986da37e01cbe8a2b6dda577/crates/coven-cli/src/api/owner_outcome_unknown.rs#L68) can attest that the outcome is unknown. Coven checks eligibility after the deadline, including whether a decision is still in flight and whether the ordinary review path is still available. Threads [checks the attestation and committed history](../crates/coven-threads-core/src/audit.rs). It cannot authenticate the caller. The close preserves the target and apply intent. Automatic recovery cannot issue it, and contradictory histories remain integrity incidents. The [release evidence](phase-5-readiness.md#eight-coherence-criteria) separates this case from windows that still need recovery.

Coven separates **settlement** from **restoration**. [Settlement](https://github.com/OpenCoven/coven/pull/1988) can reject eligible damaged windows after the deadline for proven divergence or revalidation failure. A transient read error alone proves neither. [Draft restoration](https://github.com/OpenCoven/coven/pull/2044) requires authenticated owner IPC and matching replay. It retains the damaged artifacts, opening and deadline, records a validation verdict and marks interrupted visibility before publishing pending bytes. The verdict grants no write and supplies no terminal.

With interrupted visibility, a matching replay stays held through expiry. A timely veto can close the original. After expiry the owner can submit fresh intake and explicitly supersede the original using the committed replacement reference. Only the replacement’s own full veto period, replay and final Gate 4 can lead to its apply. See the [recovery cases](reviews/2026-12-15-owner-restoration.md) and [approval semantics](../specs/PHASE-5-APPROVAL-SEMANTICS.md).

The daemon's durable apply intent and recovery logic bind audit outcomes to the filesystem effects across restart. A census can identify a quarantined, orphaned, unprovable, or inconsistent history. The census is read-only. Integrity incidents remain evidence of inconsistent history, and the [Phase 5 ledger](phases.md#current-decision) tracks the remaining close and recovery obligations. [Coven's apply-intent code](https://github.com/OpenCoven/coven/blob/f2cba7883c60269a986da37e01cbe8a2b6dda577/crates/coven-cli/src/api/proposal_apply_intent.rs) and [window recovery code](https://github.com/OpenCoven/coven/blob/f2cba7883c60269a986da37e01cbe8a2b6dda577/crates/coven-cli/src/api.rs#L12367) implement the runtime responsibilities.

### Predicates underneath: identity invariants and surface regions

- [Identity predicates](../crates/coven-threads-core/src/identity_invariants.rs) compile declarations into deterministic checks and fail closed on ambiguity. The Threads advisory-probe interface carries model-judgment signals as non-gating evidence. RFC-0001's regression and identity-probe obligations still apply to the full daemon journey.
- [Surface-region predicates](../crates/coven-threads-core/src/surface_regions.rs) derive semantic evidence from the materialized diff. A label or client-supplied descriptor serves display. Region evidence is committed for replay, and region promotion or reclassification applies forward.

### Bounded output-format region

`OutputFormatRegion` adds `output_format` to the default registry without changing any existing floor. It covers only a replacement of the root `output-format.json`. Both complete images must be UTF-8 JSON of at most 256 bytes with exactly `schema: "coven.output-format/v1"`, integer `indent: 2 | 4`, and boolean `final_newline`. The top-level value must be an object and `schema` must be a string; Serde sequence and externally tagged enum representations are not accepted. Typed deserialization retains duplicate-field rejection. Unknown, duplicate, missing, or differently typed fields, other versions, creation, and deletion produce blocking floor-0 evidence; valid replacements have floor 2. Invalid content never disappears from region coverage. Both public validation and registry materialization enforce the single-replacement boundary; mixed batches retain output-format coverage at blocking floor 0.

This predicate supplies bounded evidence, not automatic approval authority. The daemon must require explicit literal **and effective** tier 2, a compiled approval binding, and fresh deterministic regression evidence for auto paths. It owns intake, submission commitments, replay, and final conditional writes. No template, prompt, arbitrary configuration, or memory content is included. `MEMORY.md` remains protected. Synthetic positive auto corpus vectors now use this dedicated region; they do not demonstrate or authorize lowering a retired-Ward migration tier. Older daemon consumers must not infer a new supported auto route from the registry alone.

## Compatibility contract

Coven imports the library and owns request routing, wire compatibility, persistence and effects. The [compatibility manifest](../e2e/compatibility.toml) selects the immutable daemon revision for the required current-checkout gate. The [delivery ledger](phases.md#current-decision) distinguishes that gate from Coven and Cave source or releases.

Cave reads daemon state and forwards review actions. The [Cave surfaces decision](../specs/PHASE-4-CAVE-SURFACES.md) defines that relationship. [Memory promotion](seam-promotion-write-contract.md) describes producer intake and daemon authority over any eventual write. Psyche owns orchestration lifecycle, and SDK consumers use supported Coven contracts. The [Automation Authority Profile](automation-authority-profile.md) defines a separate signed decision and verification contract that Coven can use in those workflows.

## Where to go next

- [Concepts](concepts.md) and [authority model](authority-model.md) for the types and verdicts.
- [E2E evidence contract](testing/e2e-contract.md) for real-daemon journey requirements.
- [Delivery strategy](strategy.md) for current dependencies and decision owners.
