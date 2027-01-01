import { test } from "node:test";

import { validateConsumptionSnapshot } from "../validator.mjs";
import { edit, keyring, refuses, sign, vector } from "./support/signing.mjs";

const base = vector("03-human-per-run-principal-dispatch").consumption_snapshot;
const validate = (change, now) =>
  validateConsumptionSnapshot(sign("consumption", edit(base, change)), { keyring, now });

test("a consumption snapshot cannot list one adoption or approval head twice", () => {
  validate();
  refuses("consumption_snapshot_duplicate", () =>
    validate((s) => s.request_adoptions.push({ ...s.request_adoptions[0] })),
  );
  refuses("consumption_snapshot_duplicate", () =>
    validate((s) => s.approval_heads.push({ ...s.approval_heads[0], usage_count: 1 })),
  );
});

test("a consumption snapshot cannot be newer than trusted time", () => {
  validate(undefined, base.recorded_at);
  refuses("consumption_snapshot_from_future", () => validate(undefined, "2026-09-03T13:05:29Z"));
});
