# Automation Authority Profile

The Automation Authority Profile answers one narrow question immediately before
an automation operation: **may this exact familiar operation act now?**

Threads returns `permit`, `requires_approval`, `degrade_to_proposal`, or
`reject`. It binds the answer to the principal, familiar embodiment, automation
revision, occurrence/run/attempt/fence, action, capabilities/scopes,
project/workspace/runtime, and policy/manifest snapshot.
Final dispatch recomputes the canonical policy result from the policy snapshot
pinned in its trusted immutable input. A valid Threads signature cannot make a
semantically widened or forged decision authoritative.

The profile deliberately does not schedule or run anything. Coven owns durable
scheduler state, final revalidation, consumption, launch, and effects.

The portable profile is version `1.0.0`, with equivalent reference operations in Node and the Rust port. Its four automation outcomes serve signed operation decisions. The protected-mutation gate has its own three verdicts. The [reference manifest](../profiles/automation-authority/v1/manifest.json) and [differential guide](testing/automation-authority-differential.md) define the local parity evidence.

Coven's [decision producer](https://github.com/OpenCoven/coven/blob/dd644030eb428f1664b9bf1dd8715d6a36667fb0/crates/coven-cli/src/automations/threads_decisions.rs) in v0.5.2 uses the pinned Rust evaluator and signs the request and decision from daemon-owned records. The [trusted adapter](https://github.com/OpenCoven/coven/blob/a88b603d94439877b3c6df14ac46b17c2a6ac90e/crates/coven-cli/src/automations/trusted_authority.rs) verifies dispatch and consumes the decision in its launch transaction for the supported scheduled permit path. This adapter refuses a required approval when it lacks that ceremony. These links establish source adoption for that path. Deployment and consumer execution require their own evidence.

Final revalidation consumes the raw signed approval-event chain plus a
Threads-signed, revision-bound consumption snapshot. A client-authored
`approved` summary is never authority. Human approval requires the authorized
principal's key; R4 protected-owner approval requires a protected-owner key.
Recurring R2 approval remains narrowly reusable only through exact per-run
signed consumption evidence and a bounded usage counter.
Request, decision, and current runtime capability snapshots must match exactly.
Evidence with missing or unknown sensitivity/retention metadata fails closed,
and impossible UTC calendar timestamps are rejected rather than normalized.
Principal, protected-owner, and auditor keys always bind an exact principal ID.
Generic `evidence.read` scopes can name only the authenticated request
principal; cross-principal reads use the dedicated signed auditor flow.
Dedicated self-read tokens require a principal key, while cross-principal
tokens require an auditor key. Threads-authority and protected-owner keys
cannot substitute for evidence-access roles.

## Why proposal-only matters

A familiar may still reason and prepare when it lacks authority to act. A
proposal is cryptographically tied to the original action and target, visibly
states that it was not executed, performs no protected effect, and requires a
new adoption decision before execution.

## Portable artifacts

The versioned schemas, validator, public conformance keyring, exact manifest,
and 133 vectors are under
[`profiles/automation-authority/v1/`](../profiles/automation-authority/v1/).
The normative contract is
[`specs/AUTOMATION-AUTHORITY-PROFILE-v1.md`](../specs/AUTOMATION-AUTHORITY-PROFILE-v1.md).

Run the dependency-free reference checks:

```sh
node --test profiles/automation-authority/v1/tests/*.test.mjs
node profiles/automation-authority/v1/run-vectors.mjs
```

The [bounded authority model measurement](reviews/2026-11-28-kani-measurement.md) records four verified safety harnesses and the deliberate fault control within the model bounds. The [differential evidence guide](testing/automation-authority-differential.md) describes pinned tools, seeded multifaults, ordered keyring comparisons, exact replay/output checks, retained failures, error-code reachability, and the required debug/release feature matrix.
