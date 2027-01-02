import { test } from "node:test";

import {
  validateApproval,
  validateAuthorizationRequest,
  validateDecision,
} from "../validator.mjs";
import { edit, keyring, refuses, sign, vector } from "./support/signing.mjs";

const { request, decision } = vector("02-r1-narrow-recurring-permit");
const { approval } = vector("03-human-per-run-principal-dispatch");
const validateRequest = (change) =>
  validateAuthorizationRequest(sign("request", edit(request, change)), { keyring });
const validate = (change) =>
  validateDecision(sign("decision", edit(decision, change)), { keyring });

test("an artifact that names another signature algorithm is refused", () => {
  const signed = sign("request", request);
  validateAuthorizationRequest(signed, { keyring });
  refuses("integrity_algorithm_unknown", () =>
    validateAuthorizationRequest(
      edit(signed, (r) => (r.integrity.alg = "none")),
      { keyring },
    ),
  );
});

test("a request, decision or approval for another profile version is refused", () => {
  validateRequest();
  validate();
  refuses("profile_version_unknown", () => validateRequest((r) => (r.versions.profile = "2.0.0")));
  refuses("profile_version_unknown", () => validate((d) => (d.versions.profile = "2.0.0")));
  refuses("profile_version_unknown", () =>
    validate((d) => (d.producer.verifier_profile = "automation-authority/2.0.0")),
  );
  validateApproval(sign("approval", approval), { keyring });
  const other = sign("approval", edit(approval, (a) => (a.versions.profile = "2.0.0")));
  refuses("profile_version_unknown", () => validateApproval(other, { keyring }));
});

test("a decision names Threads as its producer and permits one dispatch", () => {
  refuses("decision_producer_forged", () => validate((d) => (d.producer.id = "coven-cave")));
  refuses("decision_replay_policy_invalid", () => validate((d) => (d.replay.dispatches = 2)));
});
