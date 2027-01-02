import { test } from "node:test";

import { signArtifact, validateAuthorizationRequest, validateKeyring } from "../validator.mjs";
import { ALICE, BOB, keyring, refuses, sign, vector } from "./support/signing.mjs";

const request = sign("request", vector("02-r1-narrow-recurring-permit").request);

test("a signature verifies only against a known key that carries a public key", () => {
  validateAuthorizationRequest(request, { keyring });

  const absent = new Map(keyring);
  absent.delete(ALICE);
  refuses("integrity_key_unknown", () =>
    validateAuthorizationRequest(request, { keyring: absent }),
  );

  const unusable = new Map(keyring);
  unusable.set(ALICE, { role: "principal", principal_id: "principal:alice" });
  refuses("integrity_key_unknown", () =>
    validateAuthorizationRequest(request, { keyring: unusable }),
  );
});

test("a keyring refuses a role outside the profile", () => {
  validateKeyring(keyring);
  const widened = new Map(keyring);
  widened.set("key:root", { ...keyring.get(ALICE), role: "root" });
  refuses("integrity_role_unknown", () => validateKeyring(widened));
});

test("a well-formed signature by a different key is refused", () => {
  const { integrity, ...body } = request;
  const forged = signArtifact(body, "opencoven:automation-request:v1", {
    key_id: integrity.key_id,
    private_key: keyring.get(BOB).private_key,
  });
  refuses("integrity_signature_invalid", () =>
    validateAuthorizationRequest(forged, { keyring }),
  );
});
