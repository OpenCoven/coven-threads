import { test } from "node:test";

import { validateApproval } from "../validator.mjs";
import { BOB, edit, keyring, refuses, sign, vector } from "./support/signing.mjs";

const single = vector("03-human-per-run-principal-dispatch").approval;
const recurring = vector("10-recurring-approval-reuses-bounded-authority").approval;
const validate = (approval, change) =>
  validateApproval(sign("approval", edit(approval, change)), { keyring });

test("an approval must expire after it was issued", () => {
  validate(single);
  refuses("approval_invalid_interval", () =>
    validate(single, (a) => (a.expires_at = a.issued_at)),
  );
});

test("an approval names the principal and key that signed it", () => {
  refuses("approval_principal_mismatch", () =>
    validate(single, (a) => (a.approving_principal.id = "principal:bob")),
  );
  refuses("approval_key_mismatch", () =>
    validate(single, (a) => (a.approving_principal.key_ref = BOB)),
  );
});

test("a recurring approval is bounded to 366 uses and a specific occurrence prefix", () => {
  validate(recurring, (a) => Object.assign(a.use, { max_uses: 366, occurrence_prefix: "occ:day:" }));
  refuses("approval_use_too_broad", () => validate(recurring, (a) => (a.use.max_uses = 367)));
  for (const prefix of ["occ:day", "occ:daily:*"]) {
    refuses(
      "approval_use_too_broad",
      () => validate(recurring, (a) => (a.use.occurrence_prefix = prefix)),
      prefix,
    );
  }
});

test("a recurring approval leaves every per-run field null", () => {
  validate(recurring);
  for (const field of ["occurrence_id", "run_id", "attempt", "fence_generation"]) {
    refuses(
      "approval_recurring_shape_invalid",
      () => validate(recurring, (a) => (a[field] = single[field])),
      field,
    );
  }
});

test("an approval of an unknown use kind is refused", () => {
  refuses("approval_use_unknown", () => validate(single, (a) => (a.use = { kind: "standing" })));
});
