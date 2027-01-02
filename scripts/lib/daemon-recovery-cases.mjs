// Observations expected of the reviewed fixtures, never a list of permitted
// runtime outcomes. Positions follow the first audit row for each opened proposal.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// The inventory these fixtures were reviewed against, kept byte for byte. The
// live one in e2e/ moves with the compatibility pin; this one does not.
export const inventoryPath = new URL("./daemon-recovery-inventory-36ca01e9.json", import.meta.url);
export const inventoryDigest = "7a94c837ff01b6c26459d991d691c9545956542293eaaa0c852bd361aab46719";
const bytes = readFileSync(inventoryPath);
if (createHash("sha256").update(bytes).digest("hex") !== inventoryDigest) {
  throw new Error("unclassified inventory revision: review recovery fixtures before replay");
}
export const inventory = JSON.parse(bytes);
// The remaining named inventory entries have no retained window evidence.
// They are reported as gaps, never inferred to have succeeded.
export const cases = new Map([...inventory.common, ...inventory.unix, ...inventory.linux].map(name => [name, []]));
function expect(name, ...windows) {
  if (cases.get(name)?.length !== 0) throw new Error("unknown or repeated reviewed journey: " + name);
  cases.set(name, windows);
}
const closed = (terminal, options = {}) => ({
  terminal, disposition: "recorded", intent: ["applied", "recovery_unresolved"].includes(terminal), ...options,
});
const held = (disposition, route, options = {}) => ({ terminal: null, disposition, route, ...options });
const owner = held("owner-action", "fresh-intake");
const damaged = held("owner-action", "owner-restore");
const claim = held("ambiguous-claim", "investigate-claim");
const interrupted = held("interrupted-apply", "owner-review", { intent: true });
const malformed = held("contradiction", "invalid-intent", { injected: true });
const duplicate = held("contradiction", "duplicate-opening", { openings: 2 });
const applied = closed("applied"), vetoed = closed("vetoed"), diverged = closed("evidence_diverged");
const withAudit = { ...applied, applyAudit: true };
const failed = closed("revalidation_failed"), superseded = closed("superseded");

for (const name of ["audit-lifecycle-expired-claim-name", "audit-lifecycle-malformed-claim", "quarantined-malformed-claim"]) {
  expect(name, claim);
}
for (const name of ["audit-lifecycle-lost-claim-partial-target", "audit-lifecycle-real-claim-missing-ward-true"]) {
  expect(name, interrupted);
}
for (const name of ["audit-lifecycle-malformed-pending", "quarantined-replays-held"]) {
  expect(name, damaged);
}
for (const name of ["audit-lifecycle-unprovable-intent", "quarantined-apply-intent"]) expect(name, malformed);
expect("audit-lifecycle-orphaned-opening", held("owner-action", "pre-marker-review"));
expect("post-marker-duplicate-opening", duplicate);
expect("quarantined-applying-claim", held("interrupted-apply", "sidecar-review"));
expect("quarantined-intact-unbound", held("unproven-authority", "missing-binding"));
expect("quarantine-inventory-overflow-liveness", held("incomplete-inventory", "retry-inventory"), withAudit);
expect("untrusted-with-copy-held", held("implementation-gap", "coven-2169"));
expect("wrong-replay-bytes", held("decision-needed", "wrong-replay-bytes"));
expect("restored-without-veto", owner);
expect("lost-after-deadline", owner);
expect("restored-fresh-intake-lost-reply", held("owner-action", "finish-supersession"));
expect("restored-replacement-predates-deadline", owner, held("in-window", "independent-window"));
expect("restored-transient-read", held("interrupted-replay", "retry-read"));
for (const kind of ["control", "empty", "mismatch"]) {
  expect("final-commit-release-" + kind, held("interrupted-apply", "release-refused", { intent: true }));
}

const refusal = (suffix, reason, outcome) => expect("restore-refuse-" + suffix, { ...outcome, refusal: "restore-" + reason });
refusal("applying", "artifacts-ambiguous", claim);
refusal("inventory", "artifacts-ambiguous", held("incomplete-inventory", "retry-inventory"));
refusal("duplicate", "history-invalid", duplicate);
refusal("intent", "history-invalid", malformed);
refusal("pre-marker", "history-invalid", held("unproven-authority", "marker-review"));
refusal("reservation", "history-invalid", held("reserved", "resolve-reservation"));
refusal("diverged", "evidence-diverged", held("awaiting-deadline", "deadline-diverged"));
refusal("untrusted-diverged", "evidence-diverged", held("implementation-gap", "coven-2169"));
for (const name of ["missing", "untrusted-missing", "untrusted-mismatch"]) {
  refusal(name, name.endsWith("mismatch") ? "evidence-invalid" : "evidence-missing",
    held("awaiting-deadline", "deadline-unavailable"));
}
for (const suffix of ["quarantine", "untrusted"]) expect("restore-" + suffix, { ...vetoed, restore: true });
for (const suffix of ["mixed", "untrusted"]) expect("restore-overdue-" + suffix, { ...superseded, restore: true }, vetoed);
for (const kind of ["interrupt", "untrusted"]) {
  for (const phase of ["before", "after", "race"]) {
    expect("restore-" + kind + "-" + phase, { ...diverged, restore: true, phase });
  }
}
for (const suffix of ["partial-target", "missing-ward", "upgraded-store"]) {
  expect("audit-lifecycle-owner-close-" + suffix, closed("recovery_unresolved"));
}
expect("explicit-supersession", superseded, applied);
expect("restored-supersession-apply", superseded, withAudit);
expect("restored-supersession-diverge", superseded, diverged);
expect("restored-supersession-veto", superseded, vetoed);
for (const name of ["audit-lifecycle-live-settlement", "audit-lifecycle-real-claim-missing-ward-false",
  "output-auto-veto"]) expect(name, withAudit);
for (const name of ["retired-corpus-recovery-worker-contention", "retired-corpus-scheduled-restart",
  "final-commit-release-publication"]) expect(name, applied);
for (const name of ["output-auto-refusal-true", "lost-window-owner-veto", "scheduled-window-vetoed"]) expect(name, vetoed);
for (const name of ["quarantined-diverged", "quarantined-transient-read", "recovered-deadline-divergence",
  "scheduled-window-surface-diverged"]) expect(name, diverged);
for (const name of ["post-marker-audit-only-orphan", "quarantined-not-producible", "untrusted-not-producible",
  "changed-human-path-opened-window"]) expect(name, failed);
for (const suffix of ["approval-policy-changed", "approval-policy-removed", "binding-revoked", "identity-changed",
  "identity-unavailable", "ward-unavailable"]) expect("scheduled-window-" + suffix, failed);
for (const name of ["final-commit-identity-drift", "output-auto-final-policy"]) expect(name, { ...failed, intent: true });
expect("output-auto-final-surface", { ...diverged, intent: true });
for (const mode of ["live", "restart"]) {
  for (const drift of ["active-policy", "identity-bytes", "roster-metadata", "soul-bytes"]) {
    expect("scheduled-valid-" + drift + "-" + mode, diverged, applied);
  }
}
for (const restart of ["false", "true"]) {
  for (const drift of ["before-valid", "changed-evidence", "identity-valid", "policy-valid", "probe-valid"]) {
    expect("output-auto-drift-" + restart + "-" + drift, diverged);
  }
  for (const drift of ["missing-evidence", "probe-failed", "probe-unscored"]) {
    expect("output-auto-drift-" + restart + "-" + drift, failed);
  }
}

// For the reviewed run, these are independent expectations. Losing an
// export must not be hidden by the raw replay's fallback to a snapshot.
export function captureKind(name, rules = cases) {
  const windows = rules.get(name);
  if (!windows?.length) return "none";
  if (windows[0].terminal === "recovery_unresolved") return "snapshot";
  if (windows[0].terminal || name.startsWith("final-commit-release-") ||
      name === "restored-fresh-intake-lost-reply" || name === "quarantine-inventory-overflow-liveness") return "jsonl";
  return "snapshot";
}

export function approvalPath(name) {
  return /^(changed-human-path-|explicit-supersession$|final-commit-|retired-corpus-|scheduled-)/.test(name) ?
    "familiar_review" : "auto";
}
