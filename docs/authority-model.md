# Authority model

Can a write proceed? Threads returns `Permit`, `DegradeToProposal` or `Reject`. Only Coven can carry a permitted request through its final checks and commit it.

A [Thread](concepts.md) binds a surface to a writer. Its strands carry commitments such as content hashes. Its channels specify which kinds of change it covers. The Weave groups those bindings under an enforcing predicate.

## Fail-closed is a conformance requirement, not a feature

The [Phase 0 design](../specs/PHASE-0-DESIGN.md) starts with RFC-0001 §5.4. Immediately before applying a proposal, Coven checks the canonical diff against the live Ward. A newly protected target stops the change even if every earlier check passed.

The [validator](../crates/coven-threads-core/src/validate.rs) rejects an unknown surface, an unbound writer or a channel the thread does not cover. The `validate_fail_closed` wrapper converts a panicking predicate into a typed rejection with a diagnostic.

## The three verdicts

Every mutation request that reaches the gate resolves to one of three outcomes: permit, degrade to a proposal, or reject. A degradation is not permission to write, and the applicable approval ceremony is separate from the verdict.

### Permit

The writer is bound to the surface, the thread holds under the request's channel, and the weave's predicate permits authority at that surface, including any required identity context. The daemon may then apply through the applicable authority path and audit the outcome. A library verdict is not itself a filesystem write.

### DegradeToProposal

The thread reports a **fray**, either from its stored tension or from a missing structural strand requirement. No write occurs on this verdict. For proposal-eligible targets, the daemon may stage a proposal in the selected daemon home’s pending state and surface the required ceremony. Proposals touching protected surfaces MUST instead be rejected; principal-authorized protected updates use a separate audited authority path.

For example, a missing hash can lead to degradation on a covered mutation channel. If the target is protected `MEMORY.md`, the proposal route still refuses it. If a separate eligible formatting change enters review, the daemon takes it through the [approval path and final Gate 4](architecture.md#the-delayed-apply-flow). Staged bytes grant no authority.

### Reject

The validator returns a typed reason, such as an unknown surface, uncovered channel, unbound writer, snapped thread, failed weave predicate, or validator panic. The daemon refuses the write and owns appending the applicable audit record. The [audit lifecycle](architecture.md#the-audit-lifecycle) describes the separate evidence required for exactly one typed close of an opened window.

## The thread tension state machine

![Holds and Frayed allow an explicit snap. Only Frayed has a repair path.](diagrams/thread-tension-state.png)

*A verified repair can restore a frayed thread. A snap ends that binding.* [Full-size diagram](diagrams/thread-tension-state.png)

[`Thread::holds_under(channel)`](../crates/coven-threads-core/src/thread.rs) reads the stored state without changing it. The first matching row supplies the answer.

| Stored tension | Channel and strands | Answer |
| --- | --- | --- |
| `Snapped` | Any, even uncovered | `Snapped` |
| `Holds` or `Frayed` | Uncovered | `NotCovered` |
| `Frayed` | Covered | `Frayed` |
| `Holds` | Covered, required kind missing | `Frayed` |
| `Holds` | Covered, all required kinds present | `Ok(())` |

### Holds

The thread has no recorded fray or snap. `Permit` still requires writer binding, channel coverage, structural strand requirements, and acceptable contextual weave coherence at the target surface.

### Frayed

A verifier records which strand failed, the channel, the reason and the time. The failure must be visible to the operator. A stored fray affects every covered channel. Repeated `fray` calls never snap the thread automatically.

To repair in place, the daemon must restore and verify the commitment under the applicable authority before recording `Holds`. A later matching hash by itself cannot clear the stored state.

### Snapped

An explicit snap ends the authority relationship. The affected surface becomes read-only. Restoring authority requires a fresh ceremony and a new thread with fresh commitments. Calling `fray` on a snapped thread cannot revive it.

Check the predicate’s scope before drawing conclusions about other surfaces. Degradation can be local to one surface. A broken weave rejects across the weave.

## How tension contributes to the verdict

Check the surface and writer first. Only an `Ok(())` answer proceeds to the contextual weave predicate. The predicate can reject the whole weave or just the requested surface.

| Condition | Verdict on mutation | Next step |
|---|---|---|
| Bound writer, covered channel, required strands present, thread holds, predicate accepts | `Permit` | Daemon checks the final binding before writing and auditing |
| Bound writer and covered channel, with a fray or missing required strand kind | `DegradeToProposal` | Daemon checks proposal eligibility and required ceremony; no direct write |
| Snapped, unbound writer, unknown surface, uncovered channel, or failed predicate | `Reject` | Resolve the named failure through the applicable authority path |

The validator computes the verdict from the request and authoritative weave state. The daemon owns effects and audit writes; neither stored tension nor a staged proposal can bypass the remaining authority checks.

## Where to go next

- What each channel demands of strands (and hence what can fray): [channels-and-strands.md](channels-and-strands.md)
- Where the verdicts flow and land in `ward.audit`: [architecture.md](architecture.md)
