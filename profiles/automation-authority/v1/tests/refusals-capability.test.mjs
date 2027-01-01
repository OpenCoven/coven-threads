import { test } from "node:test";

import { validateAuthorizationRequest } from "../validator.mjs";
import { edit, keyring, refuses, sign, vector } from "./support/signing.mjs";

const base = vector("02-r1-narrow-recurring-permit").request;
const validate = (change) =>
  validateAuthorizationRequest(sign("request", edit(base, change)), { keyring });

test("a request cannot declare less risk than a capability it asks for", () => {
  validate((r) => (r.requested_capabilities = ["analysis.read", "artifact.write"]));
  for (const capability of ["state.mutate", "resource.delete"]) {
    refuses(
      "capability_risk_underclassified",
      () => validate((r) => r.requested_capabilities.push(capability)),
      capability,
    );
  }
});

test("a runtime cannot advertise a capability outside the profile", () => {
  validate((r) => r.context.runtime.capabilities.push("analysis.read"));
  refuses("capability_unknown", () =>
    validate((r) => r.context.runtime.capabilities.push("shell.execute")),
  );
});
