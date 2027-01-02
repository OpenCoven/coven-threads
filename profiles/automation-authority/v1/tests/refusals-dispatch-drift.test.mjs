import assert from "node:assert/strict";
import { test } from "node:test";

import { verifyDispatch } from "../validator.mjs";
import { OTHER_DIGEST, dispatchBundle, keyring, refuses } from "./support/signing.mjs";

const APPROVED = "03-human-per-run-principal-dispatch";
const verify = (fields) =>
  verifyDispatch(dispatchBundle(APPROVED, { snapshot: (s) => Object.assign(s, fields) }), {
    keyring,
  });

test("dispatch refuses a snapshot for another automation, definition, occurrence, run or attempt", () => {
  assert.equal(verify({}).ok, true);
  const drift = [
    ["dispatch_automation_mismatch", { automation_id: "automation:other" }],
    ["dispatch_definition_changed", { definition_revision: 8 }],
    ["dispatch_definition_changed", { definition_digest: OTHER_DIGEST }],
    ["dispatch_occurrence_mismatch", { occurrence_id: "occ:other" }],
    ["dispatch_run_mismatch", { run_id: "run:other" }],
    ["dispatch_attempt_mismatch", { attempt: 2 }],
  ];
  for (const [code, fields] of drift) refuses(code, () => verify(fields), JSON.stringify(fields));
});

test("the dispatch binding digest commits to the request, decision and snapshot", () => {
  const binding = (change) =>
    verifyDispatch(dispatchBundle(APPROVED, change), { keyring }).dispatch_binding_digest;
  const original = binding();
  assert.match(original, /^sha256:[0-9a-f]{64}$/);
  assert.equal(binding(), original);
  assert.notEqual(binding({ snapshot: (s) => (s.now = "2026-09-03T13:07:00Z") }), original);
  assert.notEqual(
    binding({ request: (r) => (r.principal.authorization_proof_ref = "proof:other") }),
    original,
  );
});
