import assert from "node:assert/strict";
import { test } from "node:test";

import { evaluateAuthorization } from "../validator.mjs";
import { OTHER_DIGEST, edit, keyring, refuses, sign, vector } from "./support/signing.mjs";

const { request: base, policy } = vector("02-r1-narrow-recurring-permit");
const request = sign("request", base);
const evaluate = (fields) =>
  evaluateAuthorization(
    request,
    edit(policy, (p) => Object.assign(p.recurring_grants[0], fields)),
    { keyring, unsigned: true },
  );

const MISMATCHES = {
  "another principal": { principal_id: "principal:bob" },
  "another familiar": { familiar_id: "familiar:echo" },
  "another automation": { automation_id: "automation:other" },
  "another definition digest": { definition_digest: OTHER_DIGEST },
  "another action type": { action_type: "analysis.read" },
  "another risk class": { risk_classes: ["R0"] },
  "an expiry that has just passed": { expires_at: policy.now },
  "no uses left": { max_uses: 3, uses: 3 },
};

for (const [label, fields] of Object.entries(MISMATCHES)) {
  test(`a recurring grant with ${label} gives no permit`, () => {
    assert.equal(evaluate().outcome, "permit");
    const decision = evaluate(fields);
    assert.equal(decision.outcome, "degrade_to_proposal");
    assert.deepEqual(decision.granted_capabilities, []);
    assert.deepEqual(decision.scopes, []);
  });
}

test("a recurring grant for another scope gives no permit", () => {
  const scopes = [{ ...base.scopes[0], path: "reports/other.md" }];
  const decision = evaluate({ scopes });
  assert.equal(decision.outcome, "degrade_to_proposal");
  assert.deepEqual(decision.scopes, []);
});

test("a recurring grant used more often than its bound is refused outright", () => {
  refuses("recurring_grant_usage_invalid", () => evaluate({ max_uses: 3, uses: 4 }));
});
