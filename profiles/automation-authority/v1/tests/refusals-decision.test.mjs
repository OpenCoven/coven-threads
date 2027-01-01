import { test } from "node:test";

import { consumeDecision, validateDecision } from "../validator.mjs";
import { edit, keyring, refuses, sign, vector } from "./support/signing.mjs";

const permit = vector("02-r1-narrow-recurring-permit").decision;
const needsApproval = vector("03-human-per-run-principal-dispatch").decision;
const validate = (decision, change) =>
  validateDecision(sign("decision", edit(decision, change)), { keyring });

test("a decision must end after it starts", () => {
  validate(permit);
  refuses("decision_invalid_interval", () =>
    validate(permit, (d) => (d.validity.not_after = d.validity.not_before)),
  );
});

test("only an approval outcome carries an approval profile, and it always does", () => {
  validate(needsApproval);
  refuses("decision_approval_profile_missing", () =>
    validate(needsApproval, (d) => (d.approval_requirement = null)),
  );
  refuses("decision_approval_profile_unexpected", () =>
    validate(permit, (d) => (d.approval_requirement = needsApproval.approval_requirement)),
  );
});

test("protected-owner approval is never recurring", () => {
  const profile = "protected_owner_per_run";
  validate(needsApproval, (d) => (d.approval_requirement.profile = profile));
  refuses("decision_recurring_approval_forbidden", () =>
    validate(needsApproval, (d) => (d.approval_requirement = { profile, recurring_allowed: true })),
  );
});

test("proposal-only and rejected decisions cannot be consumed", () => {
  consumeDecision(sign("decision", permit), null, { keyring });
  for (const name of ["04-r3-publication-proposal-only", "05-r4-without-owner-reject"]) {
    const decision = sign("decision", vector(name).decision);
    refuses("decision_not_consumable", () => consumeDecision(decision, null, { keyring }), name);
  }
});
