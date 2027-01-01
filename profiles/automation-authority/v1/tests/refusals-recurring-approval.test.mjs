import assert from "node:assert/strict";
import { test } from "node:test";

import { verifyDispatch } from "../validator.mjs";
import { dispatchBundle, keyring, refuses, replay } from "./support/signing.mjs";

const RECURRING = "10-recurring-approval-reuses-bounded-authority";
const SINGLE = "03-human-per-run-principal-dispatch";
const verify = (change) => verifyDispatch(dispatchBundle(RECURRING, change), { keyring });

test("a recurring approval needs a decision that allows recurring use", () => {
  assert.equal(verify().ok, true);
  refuses("approval_recurring_not_allowed", () =>
    verify({ policy: (p) => (p.recurring_approval_allowed = false) }),
  );
});

test("a recurring approval cannot outgrow the decision that granted it", () => {
  const MISMATCH = "approval_recurring_authorization_mismatch";
  const changes = {
    "a grant decision that forbids recurring use": {
      grantPolicy: (p) => (p.recurring_approval_allowed = false),
    },
    "an R3 grant decision": { grantRequest: (r) => (r.action.risk_class = "R3") },
    "another project": { approval: (a) => (a.project_id = "project:other") },
    "another scope": {
      approval: (a) => (a.scopes[0].path = "state/other.sqlite"),
    },
    "another policy": { approval: (a) => (a.versions.policy = "policy:other") },
  };
  for (const [label, change] of Object.entries(changes)) refuses(MISMATCH, () => verify(change), label);
});

test("a single-use approval cannot carry a recurring grant", () => {
  const bundle = dispatchBundle(SINGLE);
  assert.equal(verifyDispatch(bundle, { keyring }).ok, true);
  refuses("approval_recurring_authorization_unexpected", () =>
    verifyDispatch({ ...bundle, approval_authorization_request: bundle.request }, { keyring }),
  );
});

test("a recurring approval covers only occurrences under its prefix", () => {
  refuses("approval_occurrence_out_of_scope", () =>
    verify({ request: (r) => (r.execution.occurrence_id = "occ:weekly:0001") }),
  );
  replay(RECURRING);
  refuses("approval_occurrence_out_of_scope", () =>
    replay(RECURRING, (e) => (e.consumption.occurrence_id = "occ:weekly:0001")),
  );
});
