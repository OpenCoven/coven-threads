# Automation Authority Profile

May this automation perform this operation now? The signed decision covers one operation in its recorded context. Coven owns scheduling, revalidation, consumption, launch and effects.

## Read the decision

| Outcome | What can happen next |
| --- | --- |
| `permit` | Verify the exact operation and current bindings before dispatch. |
| `requires_approval` | Obtain the required approval and revalidate. |
| `degrade_to_proposal` | Prepare an unexecuted proposal for a separate adoption decision. |
| `reject` | Stop the operation. |

The decision binds the principal, familiar embodiment, automation revision, occurrence, run, attempt, fence, action, capabilities, scopes, workspace, project, runtime and policy or manifest snapshot. Final dispatch recomputes the policy result from trusted immutable input. A signature alone cannot authorize a wider operation.

## Check the implementation

The portable profile is version `1.0.0`, with equivalent reference operations in Node and the Rust port. Its four automation outcomes serve signed operation decisions. The protected-mutation gate has its own three verdicts. The [reference manifest](../profiles/automation-authority/v1/manifest.json) and [differential guide](testing/automation-authority-differential.md) define the local parity evidence.

Agreement between implementations measures parity. The [December conformance review](reviews/2026-12-13-phase-requirements-conformance.md) identified differences from the profile in host scope, new or imported automation risk ordering and repeated consumption (AA-047, AA-055, AA-076 and AA-096). [Draft #164](https://github.com/OpenCoven/coven-threads/pull/164) proposes changes. Treat those rules as unresolved when interpreting the current tests.

### Adoption at recorded revisions

Coven's [decision producer](https://github.com/OpenCoven/coven/blob/dd644030eb428f1664b9bf1dd8715d6a36667fb0/crates/coven-cli/src/automations/threads_decisions.rs) in v0.5.2 uses the pinned Rust evaluator and signs the request and decision from daemon-owned records. The [trusted adapter](https://github.com/OpenCoven/coven/blob/a88b603d94439877b3c6df14ac46b17c2a6ac90e/crates/coven-cli/src/automations/trusted_authority.rs) verifies dispatch and consumes the decision in its launch transaction for the supported scheduled permit path. This adapter refuses a required approval when it lacks that ceremony. These links establish source adoption for that path. Deployment and consumer execution require their own evidence.

At the [current compatibility pin](../e2e/compatibility.toml), the [daemon adapter](https://github.com/OpenCoven/coven/blob/91777baf244f41028c58e661c1ebe1eee71d156d/crates/coven-cli/src/automations/trusted_authority.rs#L329) calls `verify_dispatch`. The following requirements describe the profile.

### Approval and evidence reads

Final revalidation consumes the raw signed approval-event chain plus a Threads-signed, revision-bound consumption snapshot. A client-authored `approved` summary is never authority. Human approval requires the authorized principal's key; R4 protected-owner approval requires a protected-owner key. Recurring R2 approval remains narrowly reusable only through exact per-run signed consumption evidence and a bounded usage counter. Request, decision, and current runtime capability snapshots must match exactly.
### Evidence access

Evidence with missing or unknown sensitivity/retention metadata fails closed, and impossible UTC calendar timestamps are rejected rather than normalized. Principal, protected-owner, and auditor keys always bind an exact principal ID. Generic `evidence.read` scopes can name only the authenticated request principal; cross-principal reads use the dedicated signed auditor flow. Dedicated self-read tokens require a principal key, while cross-principal tokens require an auditor key. Threads-authority and protected-owner keys cannot substitute for evidence-access roles.

## Why proposal-only matters

A familiar may still reason and prepare when it lacks authority to act. A proposal is cryptographically tied to the original action and target, visibly states that it was not executed, performs no protected effect, and requires a new adoption decision before execution.

## Portable artifacts

The versioned schemas, validator, public conformance keyring, exact manifest, and 146 vectors are under [`profiles/automation-authority/v1/`](../profiles/automation-authority/v1/). The normative contract is [`specs/AUTOMATION-AUTHORITY-PROFILE-v1.md`](../specs/AUTOMATION-AUTHORITY-PROFILE-v1.md).

Run the dependency-free reference checks:

```sh
node --test profiles/automation-authority/v1/tests/*.test.mjs
node profiles/automation-authority/v1/run-vectors.mjs
```

The [bounded authority model measurement](reviews/2026-11-28-kani-measurement.md) records four verified safety harnesses and the deliberate fault control within the model bounds. The [differential evidence guide](testing/automation-authority-differential.md) describes pinned tools, seeded multifaults, ordered keyring comparisons, exact replay/output checks, retained failures, error-code reachability, and the required debug/release feature matrix.
