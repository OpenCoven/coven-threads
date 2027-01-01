import assert from "node:assert/strict";
import { test } from "node:test";

import { evaluateAuthorization, verifyDispatch } from "../validator.mjs";
import {
  OTHER_DIGEST,
  dispatchBundle,
  keyring,
  refuses,
  sign,
  vector,
} from "./support/signing.mjs";

const { request: base, policy } = vector("02-r1-narrow-recurring-permit");
const request = sign("request", base);
const evaluate = (fields) =>
  evaluateAuthorization(request, { ...policy, ...fields }, { keyring, unsigned: true });

test("a request made under another policy or manifest is stale at evaluation", () => {
  assert.equal(evaluate({}).outcome, "permit");
  refuses("policy_stale", () => evaluate({ policy: "policy:next" }));
  refuses("policy_stale", () => evaluate({ policy_digest: OTHER_DIGEST }));
  refuses("manifest_stale", () => evaluate({ manifest: "manifest:2" }));
  refuses("manifest_stale", () => evaluate({ manifest_digest: OTHER_DIGEST }));
});

test("a familiar whose embodiment changed after authorization cannot dispatch", () => {
  const verify = (change) =>
    verifyDispatch(dispatchBundle("02-r1-narrow-recurring-permit", change), { keyring });
  assert.equal(verify().ok, true);
  refuses("dispatch_familiar_changed", () =>
    verify({ snapshot: (s) => (s.familiar_embodiment_digest = OTHER_DIGEST) }),
  );
});
