import { test } from "node:test";

import {
  adoptAuthorizationRequest,
  evaluateAuthorization,
  validateAuthorizationRequest,
} from "../validator.mjs";
import { edit, keyring, refuses, sign, vector } from "./support/signing.mjs";

const { request: base, policy } = vector("02-r1-narrow-recurring-permit");
const request = sign("request", base);

test("a request must expire after it was issued", () => {
  validateAuthorizationRequest(request, { keyring });
  for (const expiresAt of [base.replay.issued_at, "2026-09-03T12:59:59Z"]) {
    const value = sign("request", edit(base, (r) => (r.replay.expires_at = expiresAt)));
    refuses("request_invalid_interval", () => validateAuthorizationRequest(value, { keyring }));
  }
});

test("a request cannot be adopted at or after its expiry", () => {
  adoptAuthorizationRequest(request, null, { keyring, now: "2026-09-03T13:59:59Z" });
  for (const now of [base.replay.expires_at, "2026-09-04T00:00:00Z"]) {
    refuses("request_expired", () => adoptAuthorizationRequest(request, null, { keyring, now }));
  }
});

test("a request cannot be evaluated at or after its expiry", () => {
  evaluateAuthorization(request, { ...policy, now: "2026-09-03T13:59:59Z" }, { keyring });
  refuses("request_expired", () =>
    evaluateAuthorization(request, { ...policy, now: base.replay.expires_at }, { keyring }),
  );
});
