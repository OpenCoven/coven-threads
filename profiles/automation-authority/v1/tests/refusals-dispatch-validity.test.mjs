import assert from "node:assert/strict";
import { test } from "node:test";

import { verifyDispatch } from "../validator.mjs";
import { dispatchBundle, keyring, refuses } from "./support/signing.mjs";

const PERMIT = "02-r1-narrow-recurring-permit";
const APPROVED = "03-human-per-run-principal-dispatch";
const verify = (name, change) => verifyDispatch(dispatchBundle(name, change), { keyring });

test("an expired request cannot dispatch", () => {
  assert.equal(verify(PERMIT, { snapshot: (s) => (s.now = "2026-09-03T13:59:59Z") }).ok, true);
  refuses("request_expired", () =>
    verify(PERMIT, { snapshot: (s) => (s.now = "2026-09-03T14:00:00Z") }),
  );
});

test("an approval granted under another policy or manifest cannot dispatch", () => {
  assert.equal(verify(APPROVED).ok, true);
  for (const field of ["policy", "manifest"]) {
    refuses(
      "approval_policy_changed",
      () => verify(APPROVED, { approval: (a) => (a.versions[field] = `${field}:other`) }),
      field,
    );
  }
});
