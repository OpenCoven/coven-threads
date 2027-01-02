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

for (const [name, state] of [
  ["11-requested-rejected", "rejected"],
  ["11-requested-expired", "expired"],
]) {
  const { request } = vector(name);
  const before = (changeLast, options) =>
    replay(name, changeLast, { withApproval: false, ...options });

  test(`${state} before approval names the request's own run (erratum 5)`, () => {
    assert.equal(before().state, state);
    for (const field of ["occurrence_id", "run_id"]) {
      refuses(
        "lifecycle_occurrence_mismatch",
        () => before((e) => (e.occurrence_disposition[field] = "other:1")),
        field,
      );
    }
  });

  test(`${state} before approval needs the request it ends (erratum 5)`, () => {
    refuses("lifecycle_request_missing", () => before(undefined, { request: null }));
    const other = edit(request, (r) => (r.execution.run_id = "run:other"));
    refuses("lifecycle_request_mismatch", () => before(undefined, { request: other }));
  });

  test(`${state} before approval takes no approval in place of the request (erratum 5)`, () => {
    const base = vector(name);
    const own = sign("approval", base.approval);
    const forged = { occurrence_id: "occ:forged", run_id: "run:forged" };
    const nameForged = (e) => Object.assign(e.occurrence_disposition, forged);
    const { approval: recurring } = vector("10-recurring-approval-reuses-bounded-authority");
    for (const [label, approval, change] of [
      ["the request's own approval", own],
      ["a recurring approval of it", { ...recurring, request_digest: own.request_digest }],
      [
        "an unsigned object",
        { use: { kind: "single_use" }, request_digest: own.request_digest, ...forged },
        nameForged,
      ],
      ["a signed approval of another run", sign("approval", { ...own, ...forged }), nameForged],
    ]) {
      const [first, last] = chain(base.events, own, change);
      const start = applyLifecycleEvent(null, first, { keyring });
      const end = (given) => applyLifecycleEvent(start, last, { approval, request: given, keyring });
      refuses("lifecycle_request_missing", () => end(undefined), label);
      if (change) refuses("lifecycle_occurrence_mismatch", () => end(request), label);
      else assert.equal(end(request).state, state, label);
    }
  });
}

test("a signed approval of another run cannot carry a whole chain (erratum 5)", () => {
  const base = vector("11-requested-rejected");
  const approval = sign("approval", edit(base.approval, (a) => (a.run_id = "run:forged")));
  const events = chain(base.events, approval, (e) => (e.occurrence_disposition.run_id = "run:forged"));
  const verify = (request) => verifyLifecycleChain(events, { approval, request, keyring });
  refuses("lifecycle_request_missing", () => verify());
  refuses("lifecycle_occurrence_mismatch", () => verify(base.request));
});

test("a request that is given must be the one every event binds (erratum 5)", () => {
  const { request } = vector("11-requested-rejected");
  const other = edit(request, (r) => (r.execution.attempt = 2));
  for (const name of [
    "10-single-use-approval-consumed",
    "11-requested-rejected",
    "11-requested-revoked",
    "16-revocation-queued",
  ]) {
    const base = vector(name);
    const approval = sign("approval", base.approval);
    let state = null;
    for (const event of chain(base.events, approval)) {
      // The events before this one were given the right request, so only this
      // one can refuse the wrong one.
      const apply = (given) =>
        applyLifecycleEvent(state, event, { approval, request: given, keyring });
      for (const [index, wrong] of [other, { hello: 1 }, [], "request", 0, false].entries()) {
        refuses(
          "lifecycle_request_mismatch",
          () => apply(wrong),
          `${name}, event ${event.sequence}, wrong request ${index}`,
        );
      }
      state = apply(request);
    }
  }
});

test("an approved single-use approval names the run its expiry ends", () => {
  const base = vector("11-requested-expired");
  const approval = sign("approval", base.approval);
  const [request, approve] = vector("16-revocation-queued").events;
  const expire = {
    ...base.events.at(-1),
    sequence: 3,
    from_state: "approved",
    approval_digest: approve.approval_digest,
  };
  const expired = (changeLast) =>
    verifyLifecycleChain(chain([request, approve, expire], approval, changeLast), {
      approval,
      keyring,
    });
  assert.equal(expired().state, "expired");
  refuses("lifecycle_occurrence_mismatch", () =>
    expired((e) => (e.occurrence_disposition.run_id = "run:other")),
  );
});

test("dispatch checks a chain against the request its approval was made for (erratum 5)", () => {
  // A recurring approval answers the grant request, and a single-use one the
  // dispatch's own. The head mismatch shows that the whole chain was accepted.
  for (const [name, answered] of [
    ["10-recurring-approval-reuses-bounded-authority", "approval_authorization_request"],
    ["03-human-per-run-principal-dispatch", "request"],
  ]) {
    const bundle = dispatchBundle(name);
    assert.equal(verifyDispatch(bundle, { keyring }).ok, true, name);
    const { execution } = bundle[answered];
    const reject = {
      ...vector("11-requested-rejected").events.at(-1),
      approval_id: bundle.approval.approval_id,
      occurrence_disposition: {
        occurrence_id: execution.occurrence_id,
        run_id: execution.run_id,
        disposition: "rejected_no_launch",
      },
    };
    const dispatch = (changeLast) =>
      verifyDispatch(
        {
          ...bundle,
          lifecycle_events: chain([bundle.lifecycle_events[0], reject], bundle.approval, changeLast),
        },
        { keyring },
      );
    refuses("approval_lifecycle_head_mismatch", () => dispatch(), name);
    refuses(
      "lifecycle_occurrence_mismatch",
      () => dispatch((e) => (e.occurrence_disposition.run_id = "run:other")),
      name,
    );
  }
});
