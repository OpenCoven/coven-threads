import { test } from "node:test";

import {
  applyLifecycleEvent,
  validateApproval,
  validateAuthorizationRequest,
  validateConsumptionSnapshot,
  validateDecision,
  validateProposal,
} from "../validator.mjs";
import { ALICE, AUDITOR, keyring, refuses, sign, vector } from "./support/signing.mjs";

const dispatch = vector("03-human-per-run-principal-dispatch");
const { proposal } = vector("09-proposal-has-no-protected-effect");

const THREADS_ONLY = [
  ["decision", dispatch.decision, (value) => validateDecision(value, { keyring })],
  ["proposal", proposal, (value) => validateProposal(value, { keyring })],
  ["event", dispatch.events[0], (value) => applyLifecycleEvent(null, value, { keyring })],
  [
    "consumption",
    dispatch.consumption_snapshot,
    (value) => validateConsumptionSnapshot(value, { keyring }),
  ],
];

for (const [kind, artifact, validate] of THREADS_ONLY) {
  test(`a principal key cannot authenticate a Threads ${kind} artifact`, () => {
    validate(sign(kind, artifact));
    refuses("integrity_role_mismatch", () => validate(sign(kind, artifact, ALICE)));
  });
}

test("an auditor key cannot sign a request or approval for the principal it names", () => {
  validateAuthorizationRequest(sign("request", dispatch.request), { keyring });
  refuses("integrity_role_mismatch", () =>
    validateAuthorizationRequest(sign("request", dispatch.request, AUDITOR), { keyring }),
  );

  validateApproval(sign("approval", dispatch.approval), { keyring });
  refuses("integrity_role_mismatch", () =>
    validateApproval(sign("approval", dispatch.approval, AUDITOR), { keyring }),
  );
});
