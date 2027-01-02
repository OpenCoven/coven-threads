import assert from "node:assert/strict";
import { test } from "node:test";

import { verifyDispatch } from "../validator.mjs";
import { dispatchBundle, keyring, refuses } from "./support/signing.mjs";

const PERMIT = "02-r1-narrow-recurring-permit";
const APPROVED = "03-human-per-run-principal-dispatch";
const verify = (bundle) => verifyDispatch(bundle, { keyring });

test("a rejected or proposal-only decision cannot dispatch", () => {
  const rejected = dispatchBundle("05-r4-without-owner-reject");
  assert.equal(rejected.decision.outcome, "reject");
  refuses("dispatch_rejected", () => verify(rejected));

  const proposal = dispatchBundle("04-r3-publication-proposal-only");
  assert.equal(proposal.decision.outcome, "degrade_to_proposal");
  refuses("proposal_dispatch_forbidden", () => verify(proposal));
});

test("a decision that requires approval cannot dispatch without one", () => {
  const bundle = dispatchBundle(APPROVED);
  assert.equal(verify(bundle).ok, true);
  refuses("approval_required", () =>
    verify({ ...bundle, approval: null, lifecycle_events: [] }),
  );
});

test("a permit cannot carry approval authority it does not need", () => {
  const bundle = dispatchBundle(PERMIT);
  assert.equal(verify(bundle).ok, true);
  const approved = dispatchBundle(APPROVED);
  const extras = {
    approval: approved.approval,
    approval_authorization_request: approved.request,
    approval_authorization_decision: approved.decision,
    lifecycle_events: approved.lifecycle_events,
    snapshot: {
      ...bundle.snapshot,
      approval_authorization_policy_snapshot: bundle.snapshot.policy_snapshot,
    },
  };
  for (const [field, value] of Object.entries(extras)) {
    refuses("approval_unexpected", () => verify({ ...bundle, [field]: value }), field);
  }
});
