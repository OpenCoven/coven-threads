import { test } from "node:test";

import { applyLifecycleEvent } from "../validator.mjs";
import { OTHER_DIGEST, chain, keyring, refuses, replay, sign, vector } from "./support/signing.mjs";

const CONSUMED = "10-single-use-approval-consumed";
const REJECTED = "11-requested-rejected";
const approved = { length: 2 };

test("an approve event needs the exact approval it records", () => {
  replay(CONSUMED, undefined, approved);
  refuses("lifecycle_approval_missing", () =>
    replay(CONSUMED, undefined, { ...approved, withApproval: false }),
  );
  refuses("lifecycle_approval_mismatch", () =>
    replay(CONSUMED, (e) => (e.approval_digest = OTHER_DIGEST), approved),
  );
});

test("a request event cannot claim approval evidence that does not exist yet", () => {
  replay(CONSUMED, undefined, { length: 1 });
  refuses("lifecycle_approval_premature", () =>
    replay(CONSUMED, (e) => (e.approval_digest = OTHER_DIGEST), { length: 1 }),
  );
});

test("an event must extend the current head of its own approval", () => {
  replay(REJECTED);
  refuses("lifecycle_subject_mismatch", () =>
    replay(REJECTED, (e) => (e.approval_id = "approval:other")),
  );
  refuses("lifecycle_chain_mismatch", () =>
    replay(REJECTED, (e) => (e.previous_event_digest = OTHER_DIGEST)),
  );
});

test("a first event cannot claim the approval was already requested", () => {
  const base = vector(REJECTED);
  const approval = sign("approval", base.approval);
  const [rejectFirst] = chain([{ ...base.events.at(-1), sequence: 1 }], approval);
  refuses("lifecycle_state_forged", () =>
    applyLifecycleEvent(null, rejectFirst, { approval, request: base.request, keyring }),
  );
});

test("a single-use approval stays bound to its own occurrence and run", () => {
  refuses("lifecycle_occurrence_mismatch", () =>
    replay(REJECTED, (e) => (e.occurrence_disposition.run_id = "run:other")),
  );
  replay(CONSUMED);
  for (const [field, value] of [
    ["occurrence_id", "occ:other"],
    ["run_id", "run:other"],
    ["attempt", 2],
    ["fence_generation", 5],
  ]) {
    refuses(
      "approval_consumption_mismatch",
      () => replay(CONSUMED, (e) => (e.consumption[field] = value)),
      field,
    );
  }
});
