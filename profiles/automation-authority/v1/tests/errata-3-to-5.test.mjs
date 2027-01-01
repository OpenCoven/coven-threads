// Errata 3 to 5, decided in #174.

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  applyLifecycleEvent,
  evaluateAuthorization,
  verifyDispatch,
  verifyLifecycleChain,
} from "../validator.mjs";
import {
  OTHER_DIGEST,
  chain,
  dispatchBundle,
  edit,
  keyring,
  refuses,
  replay,
  sign,
  vector,
} from "./support/signing.mjs";

const { request: r1, policy } = vector("02-r1-narrow-recurring-permit");
const evaluate = (changeRequest, changeGrant) =>
  evaluateAuthorization(
    sign("request", edit(r1, changeRequest)),
    edit(policy, (p) => changeGrant?.(p.recurring_grants[0])),
    { keyring, unsigned: true },
  );
const elsewhere = (grant) => (grant.scopes[0].path = "reports/other.md");
const DENIED = [{ capability: "artifact.write", reason_code: "capability_not_granted" }];

for (const [label, proposalSafe, outcome] of [
  ["proposal-only", true, "degrade_to_proposal"],
  ["rejected", false, "reject"],
]) {
  test(`a ${label} decision lists no granted capability (erratum 3)`, () => {
    assert.deepEqual(evaluate().granted_capabilities, ["artifact.write"]);
    const decision = evaluate((r) => (r.action.proposal_safe = proposalSafe), elsewhere);
    assert.equal(decision.outcome, outcome);
    assert.deepEqual(decision.granted_capabilities, []);
    assert.deepEqual(decision.denied_capabilities, DENIED);
    assert.deepEqual(decision.degraded_capabilities, ["artifact.write"]);
  });
}

test("a decision awaiting approval still lists what its grant covers (erratum 3)", () => {
  const decision = evaluate((r) => (r.conditions = ["automation_imported"]));
  assert.equal(decision.outcome, "requires_approval");
  assert.deepEqual(decision.granted_capabilities, ["artifact.write"]);
  assert.deepEqual(decision.denied_capabilities, []);
});

const DISPOSITIONS = [
  "not_applicable",
  "launch_authorized",
  "cancel_before_launch",
  "request_cooperative_cancel",
  "external_effects_not_rolled_back",
  "no_launch_rejected",
  "no_launch_expired",
];

for (const [phase, allowed] of [
  ["completed", "external_effects_not_rolled_back"],
  ["not_applicable", "not_applicable"],
]) {
  test(`a revocation in phase ${phase} carries only ${allowed} (erratum 4)`, () => {
    for (const disposition of DISPOSITIONS) {
      const revoke = () =>
        replay("11-requested-revoked", (e) => {
          e.execution_phase = phase;
          e.dispatch_disposition = disposition;
        });
      if (disposition === allowed) assert.equal(revoke().state, "revoked");
      else refuses("revocation_disposition_invalid", revoke, `${phase} ${disposition}`);
    }
  });
}

// The request the approval in both vectors was made for.
const { request } = vector("03-r2-requires-approval");

for (const [name, state] of [
  ["11-requested-rejected", "rejected"],
  ["11-requested-expired", "expired"],
]) {
  const before = (changeLast, options) =>
    replay(name, changeLast, { withApproval: false, ...options });

  test(`${state} before approval names the request's own run (erratum 5)`, () => {
    assert.equal(before(undefined, { request }).state, state);
    for (const field of ["occurrence_id", "run_id"]) {
      refuses(
        "lifecycle_occurrence_mismatch",
        () => before((e) => (e.occurrence_disposition[field] = "other:1"), { request }),
        field,
      );
    }
  });

  test(`${state} before approval needs the request it ends (erratum 5)`, () => {
    refuses("lifecycle_request_missing", () => before());
    refuses("lifecycle_request_missing", () => before(undefined, { request: null }));
    const other = edit(request, (r) => (r.execution.run_id = "run:other"));
    refuses("lifecycle_request_mismatch", () => before(undefined, { request: other }));
  });

  test(`${state} before approval accepts the single-use approval in its place (erratum 5)`, () => {
    assert.equal(replay(name).state, state);
  });
}

test("only a single-use approval of the same request stands in for it (erratum 5)", () => {
  const base = vector("11-requested-rejected");
  const approval = sign("approval", base.approval);
  const [first, reject] = chain(base.events, approval);
  const state = applyLifecycleEvent(null, first, { approval, keyring });
  const apply = (given) => applyLifecycleEvent(state, reject, { approval: given, keyring });
  assert.equal(apply(approval).state, "rejected");
  refuses("lifecycle_request_missing", () =>
    apply(edit(approval, (a) => (a.request_digest = OTHER_DIGEST))),
  );
  const { approval: recurring } = vector("10-recurring-approval-reuses-bounded-authority");
  refuses("lifecycle_request_missing", () => apply(recurring));
});

test("a whole chain is checked against the request it is given (erratum 5)", () => {
  const base = vector("11-requested-rejected");
  const approval = sign("approval", base.approval);
  const events = chain(base.events, approval);
  const verify = (given) => verifyLifecycleChain(events, { approval, request: given, keyring });
  assert.equal(verify(request).state, "rejected");
  refuses("lifecycle_request_mismatch", () =>
    verify(edit(request, (r) => (r.execution.attempt = 2))),
  );
});

test("dispatch checks a chain against the request its approval was made for (erratum 5)", () => {
  // A recurring approval names no run, so only its own request can.
  const bundle = dispatchBundle("10-recurring-approval-reuses-bounded-authority");
  assert.equal(verifyDispatch(bundle, { keyring }).ok, true);
  const { execution } = bundle.approval_authorization_request;
  const reject = {
    ...vector("11-requested-rejected").events.at(-1),
    approval_id: bundle.approval.approval_id,
    occurrence_disposition: {
      occurrence_id: execution.occurrence_id,
      run_id: execution.run_id,
      disposition: "rejected_no_launch",
    },
  };
  const rejected = (changeLast) => ({
    ...bundle,
    lifecycle_events: chain([bundle.lifecycle_events[0], reject], bundle.approval, changeLast),
  });
  refuses("approval_lifecycle_head_mismatch", () => verifyDispatch(rejected(), { keyring }));
  refuses("lifecycle_occurrence_mismatch", () =>
    verifyDispatch(
      rejected((e) => (e.occurrence_disposition.run_id = "run:other")),
      { keyring },
    ),
  );
});
