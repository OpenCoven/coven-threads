import assert from "node:assert/strict";
import { test } from "node:test";

import { evaluateAuthorization } from "../validator.mjs";
import { edit, keyring, sign, vector } from "./support/signing.mjs";

const evaluate = ({ request, policy }, proposalSafe) =>
  evaluateAuthorization(
    sign("request", edit(request, (r) => (r.action.proposal_safe = proposalSafe))),
    policy,
    { keyring, unsigned: true },
  );

test("an R3 action with no safe proposal form requires approval instead of degrading", () => {
  const publication = vector("04-r3-publication-proposal-only");
  assert.equal(evaluate(publication, true).outcome, "degrade_to_proposal");

  const decision = evaluate(publication, false);
  assert.equal(decision.outcome, "requires_approval");
  assert.deepEqual(decision.degraded_capabilities, []);
  assert.deepEqual(decision.approval_requirement, {
    profile: "human_per_run",
    recurring_allowed: false,
  });
});

test("an ungranted R1 action with no safe proposal form is rejected", () => {
  const { request, policy } = vector("02-r1-narrow-recurring-permit");
  const ungranted = { request, policy: { ...policy, recurring_grants: [] } };
  assert.equal(evaluate(ungranted, true).outcome, "degrade_to_proposal");
  assert.equal(evaluate(ungranted, false).outcome, "reject");
});
