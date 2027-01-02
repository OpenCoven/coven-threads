import { test } from "node:test";

import { refuses, replay } from "./support/signing.mjs";

const CONSUMED = "10-single-use-approval-consumed";
const REJECTED = "11-requested-rejected";
const EXPIRED = "11-requested-expired";
const REVOKED = "11-requested-revoked";

test("a consume event binds one run and launches with it", () => {
  replay(CONSUMED);
  refuses("consumption_binding_missing", () => replay(CONSUMED, (e) => (e.consumption = null)));
  refuses("consumption_disposition_invalid", () =>
    replay(CONSUMED, (e) => (e.execution_phase = "queued")),
  );
  refuses("consumption_disposition_invalid", () =>
    replay(CONSUMED, (e) => (e.dispatch_disposition = "not_applicable")),
  );
});

test("rejection and expiry each name the occurrence that will not launch", () => {
  const cases = [
    [REJECTED, "rejection_occurrence_missing", "expired_no_launch"],
    [EXPIRED, "expiration_occurrence_missing", "rejected_no_launch"],
  ];
  for (const [name, code, otherDisposition] of cases) {
    replay(name);
    refuses(code, () => replay(name, (e) => (e.occurrence_disposition = null)));
    refuses(code, () =>
      replay(name, (e) => (e.occurrence_disposition.disposition = otherDisposition)),
    );
  }
});

test("a revocation carries neither a consumption nor a no-launch occurrence", () => {
  replay(REVOKED);
  refuses("lifecycle_consumption_unexpected", () =>
    replay(REVOKED, (e) => {
      e.consumption = {
        request_digest: e.request_digest,
        decision_digest: e.decision_digest,
        occurrence_id: "occ:2026-09-03",
        run_id: "run:01",
        attempt: 1,
        fence_generation: 4,
      };
    }),
  );
  refuses("lifecycle_occurrence_disposition_unexpected", () =>
    replay(REVOKED, (e) => {
      e.occurrence_disposition = {
        occurrence_id: "occ:2026-09-03",
        run_id: "run:01",
        disposition: "rejected_no_launch",
      };
    }),
  );
});

test("a request event cannot claim an execution phase or disposition", () => {
  const first = { length: 1 };
  replay(CONSUMED, undefined, first);
  refuses("lifecycle_disposition_invalid", () =>
    replay(CONSUMED, (e) => (e.execution_phase = "running"), first),
  );
  refuses("lifecycle_disposition_invalid", () =>
    replay(CONSUMED, (e) => (e.dispatch_disposition = "launch_authorized"), first),
  );
});
