import assert from "node:assert/strict";
import { test } from "node:test";

import { authorizeEvidenceRead } from "../validator.mjs";
import { BOB, edit, keyring, refuses, sign, vector } from "./support/signing.mjs";

const { read, evidence, now } = vector("18-authorized-evidence-read");
const authorize = ({ token = sign("read", read), fields = {}, at = now } = {}) =>
  authorizeEvidenceRead(token, { ...evidence, ...fields }, { keyring, now: at });

test("an evidence read covers only its subject, sensitivity and retention classes", () => {
  assert.equal(authorize().ok, true);
  const denied = [
    ["evidence_subject_mismatch", { principal_id: "principal:bob" }],
    ["evidence_subject_mismatch", { automation_id: "automation:other" }],
    ["evidence_sensitivity_denied", { sensitivity: "confidential" }],
    ["evidence_retention_denied", { retention: "authority_evidence_1y" }],
  ];
  for (const [code, fields] of denied) {
    refuses(code, () => authorize({ fields }), JSON.stringify(fields));
  }
});

test("an evidence read is signed by the principal who asks", () => {
  refuses("evidence_reader_mismatch", () => authorize({ token: sign("read", read, BOB) }));
});

test("an evidence read needs a real interval and trusted time", () => {
  const instant = sign("read", edit(read, (r) => (r.expires_at = r.issued_at)));
  refuses("evidence_read_invalid_interval", () => authorize({ token: instant }));
  refuses("evidence_read_time_required", () => authorize({ at: null }));
});
