import { test } from "node:test";

import { validateAuthorizationRequest } from "../validator.mjs";
import { edit, keyring, refuses, sign, vector } from "./support/signing.mjs";

const base = vector("02-r1-narrow-recurring-permit").request;
const validate = (change) =>
  validateAuthorizationRequest(sign("request", edit(base, change)), { keyring });

const CASES = [
  ["schema_required", "a missing field", (r) => delete r.request_id],
  ["schema_enum", "an unknown risk class", (r) => (r.action.risk_class = "R9")],
  ["schema_integer", "attempt zero", (r) => (r.execution.attempt = 0)],
  ["schema_integer", "a fractional fence", (r) => (r.execution.fence_generation = 1.5)],
  [
    "schema_digest",
    "an uppercase digest",
    (r) => (r.familiar.embodiment_digest = `sha256:${"A".repeat(64)}`),
  ],
  ["schema_digest", "a digest with no prefix", (r) => (r.action.digest = "a".repeat(64))],
  [
    "schema_duplicate_item",
    "a repeated capability",
    (r) => r.requested_capabilities.push(r.requested_capabilities[0]),
  ],
  ["schema_min_items", "no scopes", (r) => (r.scopes = [])],
];

for (const [code, label, change] of CASES) {
  test(`a correctly signed request with ${label} is refused (${code})`, () => {
    validate();
    refuses(code, () => validate(change));
  });
}
