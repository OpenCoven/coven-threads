import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { inspectHistory as inspect } from "../lib/daemon-recovery-history.mjs";

const staged = "2099-01-01T00:00:00Z", deadline = "2099-01-01T01:00:00Z";
const owner = "owner:local-ipc", hash = "ab".repeat(32), envelope = "cd".repeat(32);
const scope = { familiar_id: "fixture", channel: "mutation", files_touched: '["fixture.txt"]' };
function row(id, event_type, decision, detail, approver = null, time = staged) {
  return { ...scope, id, proposal_id: "a", event_type, decision, approver, submitted_at: time, decided_at: time,
    detail: detail === null ? null : JSON.stringify(detail) };
}
function opening() {
  return [
    row(1, "proposal_submitted", "staged:scheduled", {
      windowReplayV1: envelope, veto_deadline: [2099, 1, 1, 0, 0, 0, 0, 0, 0], earliest_close: [2099, 1, 0, 1, 0, 0, 0, 0, 0],
      classification: { proposal_id: "a", evidence_replay_hash: Array(32).fill(171), affected_surfaces: ["fixture.txt"],
        approval_path: { kind: "auto_regression", veto: { duration: { secs: 3600, nanos: 0 }, min_visible: { secs: 60, nanos: 0 } } } },
    }),
    row(2, "proposal_window_opened", "window-opened", { evidence_replay_hash_hex: hash, approval_path_label: "auto",
      deadline, earliest_close: "2099-01-01T00:01:00Z" }),
  ];
}
const intent = () => row(3, "validation_verdict", "proposal-apply-intent", {
  decision: "approve", recoveryCommitment: Array(32).fill(5), weaveHash: Array(32).fill(171),
  beforeImages: [{ target: "fixture.txt", resolved: "fixture.txt", contents: { encoding: "utf8", data: "\u0001" } }],
}, null, deadline);
const applied = () => [...opening(), intent(), row(4, "proposal_approved", "approved", {
  approval_path_label: "auto", window_close: { reason: "applied", replay_hash_matched: true },
}, null, deadline)];
function edit(r, change) {
  const detail = JSON.parse(r.detail);
  change(detail);
  r.detail = JSON.stringify(detail);
}

const clean = result => assert.deepEqual(result.findings, []);
const caught = (result, code) => assert.ok(result.findings.includes(code), JSON.stringify(result));
const success = "retired-corpus-scheduled-restart";
function familiarApply() {
  const r = applied();
  const due = "2099-01-01T02:00:00Z";
  edit(r[0], d => {
    d.classification.approval_path = { kind: "familiar_coherence", veto: {
      duration: { secs: 7200, nanos: 0 }, min_visible: { secs: 1800, nanos: 0 },
    } };
    d.veto_deadline[2] = 2;
    d.earliest_close[3] = 30;
  });
  edit(r[1], d => Object.assign(d, { approval_path_label: "familiar_review", deadline: due, earliest_close: "2099-01-01T00:30:00Z" }));
  for (const action of r.slice(2)) action.decided_at = action.submitted_at = due;
  edit(r[3], d => { d.approval_path_label = "familiar_review"; });
  return r;
}

test("an expected hold is still open, and a rowless capture is not a hold", () => {
  const held = inspect("restored-without-veto", opening());
  clean(held);
  assert.equal(held.windows[0]?.disposition, "owner-action");
  assert.equal(held.windows[0]?.terminal, null);
  caught(inspect("restored-without-veto", []), "window-count");
  caught(inspect("renamed-journey", opening()), "unclassified");
  caught(inspect("approval_tier_load_unknown", opening()), "window-count");
});

test("two reviewed duplicate fixtures remain integrity incidents", () => {
  for (const name of ["post-marker-duplicate-opening", "restore-refuse-duplicate"]) {
    const incident = inspect(name, [...opening(), { ...opening()[1], id: 3 }]);
    clean(incident);
    assert.equal(incident.windows[0]?.disposition, "contradiction");
    caught(inspect(name, opening()), "opening-count");
  }
});

for (const [name, code, mutate] of [
  ["lost terminal", "terminal", r => r.pop()],
  ["duplicate close", "terminal", r => r.push({ ...r[3], id: 5 })],
  ["close before opening", "order", r => { r[1].id = 5; }],
  ["late submission", "order", r => { r[0].id = 5; }],
  ["incorrect approval label", "close-contract", r => edit(r[3], d => { d.approval_path_label = "other"; })],
  ["missing before-image", "intent", r => edit(r[2], d => { delete d.beforeImages[0].contents; })],
  ["wrong resolved destination", "intent", r => edit(r[2], d => { d.beforeImages[0].resolved = "other"; })],
  ["invalid live Ward", "intent", r => edit(r[2], d => { d.weaveHash = []; })],
  ["late opening", "deadline", r => { r[1].decided_at = deadline; }],
  ["wrong submission decision time", "deadline", r => { r[0].decided_at = deadline; }],
  ["unattributed apply approver", "close-contract", r => { r[3].approver = owner; }],
  ["different intent target", "intent", r => edit(r[2], d => { d.beforeImages[0].target = "other"; })],
  ["wrong submission", "submission", r => edit(r[0], d => { d.classification.proposal_id = "b"; })],
  ["wrong hash", "binding", r => edit(r[1], d => { d.evidence_replay_hash_hex = envelope; })],
  ["wrong surface", "scope", r => { r[1].files_touched = '["other"]'; }],
  ["repeated open", "opening-count", r => r.push({ ...r[1], id: 6 })],
  ["orphan close", "orphan", r => { r[3].proposal_id = "b"; }],
  ["unattributed intent", "orphan", r => { r[2].proposal_id = null; }],
  ["malformed commitment", "intent", r => edit(r[2], d => { d.recoveryCommitment[3] = -1; })],
  ["lost intent", "intent", r => r.splice(2, 1)],
  ["two intents", "intent", r => r.push({ ...r[2], id: 6 })],
  ["late intent", "intent", r => { r[2].id = 6; }],
  ["stale approval", "deadline", r => { r[3].decided_at = staged; }],
  ["changed deadline", "deadline", r => edit(r[1], d => { d.deadline = staged; })],
  ["wrong replay verdict", "close-contract", r => edit(r[3], d => { d.window_close.replay_hash_matched = false; })],
]) test(name, () => {
  const r = familiarApply();
  clean(inspect(success, r));
  mutate(r);
  caught(inspect(success, r), code);
});

function restored() {
  return [...opening(), row(3, "validation_verdict", "proposal-restore", {
    evidenceReplayHash: hash, envelopeSha256: envelope, rationale: "Review",
  }, owner), row(4, "proposal_vetoed", "vetoed", { reason: "vetoed", replay_hash_matched: null }, owner)];
}
const restore = "restore-quarantine";
test("restoration is never a close, and a refusal may not have a receipt", () => {
  const rows = restored().slice(0, 3);
  const result = inspect(restore, rows);
  caught(result, "terminal");
  assert.equal(result.windows[0].terminal, null);
  caught(inspect("restore-refuse-diverged", rows), "restore-count");
  clean(inspect("restore-refuse-diverged", opening()));
});
for (const [name, code, mutate] of [
  ["missing", "restore-count", r => r.splice(2, 1)],
  ["repeated", "restore-count", r => r.push({ ...r[2], id: 6 })],
  ["misattributed", "orphan", r => { r[2].proposal_id = "b"; }],
  ["after close", "restore-order", r => { r[2].id = 5; }],
  ["wrong actor", "restore-detail", r => { r[2].approver = null; }],
  ["wrong scope", "scope", r => { r[2].channel = "other"; }],
  ["unrelated validation", "unexpected-row", r => r.push(row(5, "validation_verdict", "other", {}))],
  ["other envelope", "restore-detail", r => edit(r[2], d => { d.envelopeSha256 = hash; })],
  ["other opening", "restore-detail", r => edit(r[2], d => { d.evidenceReplayHash = envelope; })],
  ["ambiguous", "restore-detail", r => edit(r[2], d => { d.extra = true; })],
  ["blank", "restore-detail", r => edit(r[2], d => { d.rationale = " "; })],
  ["over byte limit", "restore-detail", r => edit(r[2], d => { d.rationale = "é".repeat(2049); })],
]) test("restore receipt " + name, () => {
  const r = restored();
  clean(inspect(restore, r));
  mutate(r);
  caught(inspect(restore, r), code);
});

function supersession() {
  const replacement = restored().filter(r => r.id !== 3);
  for (const r of replacement) {
    r.id += 2;
    r.proposal_id = "b";
    r.submitted_at = r.decided_at = deadline;
  }
  edit(replacement[0], d => {
    d.classification.proposal_id = "b";
    d.veto_deadline[2] = 2;
    d.earliest_close[2] = 1;
  });
  edit(replacement[1], d => { d.deadline = "2099-01-01T02:00:00Z"; d.earliest_close = "2099-01-01T01:01:00Z"; });
  return [...opening(), ...replacement.slice(0, 2), row(5, "proposal_rejected", "superseded", {
    reason: "superseded", replacementProposalId: "b", replacementProposalRevision: hash, rationale: "replace", replay_hash_matched: null,
  }, owner, deadline), replacement[2]];
}
for (const [name, mutate] of [
  ["self", r => edit(r[4], d => { d.replacementProposalId = "a"; })],
  ["missing revision", r => edit(r[4], d => { delete d.replacementProposalRevision; })],
  ["stale replacement", r => { r[2].submitted_at = staged; }],
  ["different scope", r => { r[2].channel = "elsewhere"; }],
  ["no owner", r => { r[4].approver = null; }],
  ["no replacement opening", r => r.splice(3, 1)],
]) test("supersession rejects " + name, () => {
  const r = supersession();
  clean(inspect("restored-supersession-veto", r));
  mutate(r);
  caught(inspect("restored-supersession-veto", r), "replacement");
});

function attested() {
  const proof = createHash("sha256").update(JSON.stringify(["coven:owner-close-outcome-unknown:v1", "a", owner, "uncertain"])).digest("hex");
  const rows = [...opening(), intent(), row(4, "proposal_outcome_unresolved", "recovery_unresolved", {
    reason: "recovery_unresolved", rationale: "uncertain", replay_hash_matched: null,
    attestation: { method: "owner_command", owner_principal: owner, proposal_id: "a", evidence_sha256: proof,
      opening_evidence_replay_hash: hash, eligibility: "interrupted_apply", staged_at: staged,
      apply_intent_present: true, applying_sidecar_retained: false, store_marker_audit_id: 0 },
  }, owner, deadline)];
  return rows.map(r => ({ ...r, ward_hash: { blob_hex: hash } }));
}
for (const [name, mutate] of [
  ["other request", r => edit(r[3], d => { d.rationale = "changed"; })],
  ["late staging", r => edit(r[3], d => { d.attestation.staged_at = deadline; })],
  ["wrong marker", r => edit(r[3], d => { d.attestation.eligibility = "pre_marker_history"; })],
  ["missing intent", r => r.splice(2, 1)],
  ["unrecorded writer", r => { r[3].approver = "other"; }],
  ["different intent live digest and reported weave", r => edit(r[2], d => { d.weaveHash[0]++; })],
  ["other Ward", r => { r[3].ward_hash.blob_hex = envelope; }],
  ["apply evidence", r => r.push(row(5, "apply_audit", "applied", {}))],
]) test("owner close rejects " + name, () => {
  const r = attested(), name = "audit-lifecycle-owner-close-partial-target";
  clean(inspect(name, r));
  mutate(r);
  caught(inspect(name, r), "attestation");
});

test("H6 binds the intent to the same surfaces and channel, independent of its live Ward digest", () => {
  const r = attested();
  r[2].ward_hash.blob_hex = envelope;
  edit(r[2], d => { d.weaveHash = Array(32).fill(205); });
  clean(inspect("audit-lifecycle-owner-close-partial-target", r));
  r[2].channel = "different";
  caught(inspect("audit-lifecycle-owner-close-partial-target", r), "scope");
});

import { checkCaptures } from "../lib/daemon-recovery-captures.mjs";
const encode = rows => rows.map(r => Object.fromEntries(Object.entries(r).map(([key, value]) => [key,
  typeof value === "string" ? { text_hex: Buffer.from(value).toString("hex") } :
    typeof value === "number" ? { integer: value } : value])));
const state = (rows, copies) => ({ audit_all_columns: encode(rows), window_replay_copies: copies, target_bytes: [1] });
const intake = () => ({ provenance: "supported_owner_ipc_daemon_intake", response: { status: 202, body: { proposalId: "a" } },
  pending_document: { materialized_diff: { surfaces: [{ before: [1], after: [2] }] }, classification: JSON.parse(opening()[0].detail).classification } });
function census(rows, classification, pending = 0) {
  const done = classification === "typed_terminal_recorded";
  return { complete: true, throughAuditId: rows.at(-1).id, windows: [{
    proposalId: "a", openingRows: [2], terminalRows: done ? [4] : [], classification,
    restoreRows: rows.filter(r => r.decision === "proposal-restore").map(r => r.id),
    applyIntentRows: rows.filter(r => r.decision === "proposal-apply-intent").map(r => r.id),
    closeReason: done ? JSON.parse(rows.at(-1).detail).reason : null,
    artifacts: { pending, claims: 0, quarantine: Number(classification === "quarantined_opening"), untrusted: 0 },
  }] };
}
function snapshot(rows, copies, classification, pending) {
  const after = { logical_state: state(rows, copies) };
  return { before: structuredClone(after), after, exit_code: 0, stdout: JSON.stringify(census(rows, classification, pending)) };
}

function verifyStages(name, rows, captures, code, change) {
  const run = () => checkCaptures(name, rows, captures, "linux");
  assert.deepEqual(run(), []);
  change(captures);
  assert.ok(run().includes(code), JSON.stringify(run()));
}
for (const [name, code, mutate] of [
  ["wrong proposal", "refusal", c => { c.request.path = "/other"; }],
  ["lost response", "refusal", c => { delete c.response; }],
  ["write reported", "refusal", c => { c.response.body.writeApplied = true; }],
  ["different reason", "refusal", c => { c.stages.refused.why = "restore-history-invalid"; }],
  ["wrong status", "refusal", c => { c.response.status = 200; }],
  ["unexpected copy", "replay-copy", c => { c.stages.refused.state.window_replay_copies.push(["a", 1, envelope, false]); }],
  ["missing state", "snapshot", c => { delete c.stages.refused.state; }],
]) test("restore refusal " + name, () => {
  const rows = opening(), why = "restore-evidence-missing";
  verifyStages("restore-refuse-missing", rows, {
    request: { method: "POST", path: "/api/v1/threads/proposals/a/restore" },
    response: { status: 409, body: { blocked: true, writeApplied: false, why } },
    stages: { intake: intake(), refused: { why, state: state(rows, []) } },
  }, code, mutate);
});

function wrong() {
  const after = () => snapshot(opening(), [["a", 1, hash, false]], "orphaned_opening");
  return { request: { method: "POST", path: "/api/v1/internal/threads/test-clock/tick" },
    response: { status: 200, body: { source: "deterministic_fixture", now: "2099-01-01T02:00:00Z", processed: 0, ok: true } },
    stages: { intake: intake(), "first-restart": after(), "second-restart": after() } };
}
for (const [name, code, mutate] of [
  ["early tick", "tick", c => { c.response.body.now = staged; }],
  ["processed tick", "tick", c => { c.response.body.processed = 1; }],
  ["missing second restart", "snapshot", c => { delete c.stages["second-restart"]; }],
  ["copy now matches", "replay-copy", c => { c.stages["first-restart"].after.logical_state.window_replay_copies[0][2] = envelope; }],
  ["association changed", "replay-copy", c => { c.stages["second-restart"].after.logical_state.window_replay_copies[0][1] = 2; }],
  ["target changed across both restarts", "target", c => {
    for (const label of ["first-restart", "second-restart"]) {
      for (const side of ["before", "after"]) c.stages[label][side].logical_state.target_bytes = [2];
    }
  }],
  ["census mutation", "snapshot", c => { c.stages["first-restart"].before.logical_state.target_bytes = []; }],
  ["stale census", "census", c => { c.stages["second-restart"].stdout = "{}"; }],
  ["quarantine is not an orphan", "census", c => {
    const stage = c.stages["second-restart"], v = JSON.parse(stage.stdout);
    v.windows[0].artifacts.quarantine = 1;
    stage.stdout = JSON.stringify(v);
  }],
  ["stale intake", "intake", c => { c.stages.intake.pending_document.classification.evidence_replay_hash[0] = 0; }],
  ["intake swapped", "intake", c => { c.stages.intake.response.body.proposalId = "b"; }],
]) test("wrong-replay-bytes detects " + name, () => verifyStages("wrong-replay-bytes", opening(), wrong(), code, mutate));

for (const phase of ["before", "after"]) {
  const name = "restore-interrupt-" + phase;
  function interruption() {
    const rows = restored();
    rows[3] = row(4, "proposal_rejected", "evidence_diverged", { reason: "evidence_diverged", replay_hash_matched: false }, null, deadline);
    const done = () => {
      const s = snapshot(rows, [], "typed_terminal_recorded");
      for (const side of ["before", "after"]) s[side].logical_state.target_bytes = [1, 32];
      return s;
    };
    const committed = phase === "after";
    return { rows, captures: { census: census(rows, "typed_terminal_recorded"), stages: {
      intake: intake(), interrupted: snapshot(rows.slice(0, committed ? 3 : 2), [["a", 1, envelope, committed]], "quarantined_opening"),
      deadline: snapshot(rows.slice(0, 3), [["a", 1, envelope, true]], "open_unverified", 1),
      diverged: done(), restart: done(),
    } } };
  }
  for (const [label, code, mutate] of [
    ["publication at interruption", "interruption", c => {
      const s = c.stages.interrupted, j = JSON.parse(s.stdout);
      j.windows[0].artifacts.pending = 1;
      s.stdout = JSON.stringify(j);
    }],
    ["visibility gap forgotten", "replay-copy", c => { c.stages.deadline.after.logical_state.window_replay_copies[0][3] = false; }],
    ["changed receipt on retry", "snapshot", c => { c.stages.deadline.after.logical_state.audit_all_columns[2].detail.text_hex = "7b7d"; }],
    ["truncated final", "census", c => { c.census.windows[0].terminalRows = []; }],
    ["lost restart proof", "snapshot", c => { delete c.stages.restart; }],
    ["wrong commit phase", "interruption", c => { c.stages.interrupted = c.stages.deadline; }],
  ]) test(name + " rejects " + label, () => {
    const { rows, captures } = interruption();
    verifyStages(name, rows, captures, code, mutate);
  });
}

test("owner repeat points to the same terminal and the held bytes survive", () => {
  const rows = attested(), held = () => snapshot(rows.slice(0, 3), [["a", 1, envelope, false]], "unprovable_apply");
  const replies = [false, true].map(idempotent => ({ status: 200, body: { auditId: 4, decision: "recovery_unresolved",
    eventType: "proposal_outcome_unresolved", idempotent, ok: true, outcome: "unknown_may_have_been_written", proposalId: "a" } }));
  const captures = { stages: { intake: intake(), "owner-close-held": held(), "owner-close-held-after-restart": held(),
    "owner-close-non-owner": { transport: "tcp", http_status: "403" },
    "owner-close": { replies, provenance: "supported_owner_ipc_daemon_intake_and_real_scheduler_interruption",
      target_sha256: createHash("sha256").update(Buffer.from([1])).digest("hex"),
      intent_rows: encode(rows.slice(2, 3)), close_rows: encode(rows.slice(3)), state: state(rows, []) }, "owner-closed": snapshot(rows, [], "typed_terminal_recorded") } };
  const verify = (code, mutate) => verifyStages("audit-lifecycle-owner-close-partial-target", rows, structuredClone(captures), code, mutate);
  const reversed = structuredClone(captures);
  reversed.stages["owner-close"].replies.reverse();
  assert.deepEqual(checkCaptures("audit-lifecycle-owner-close-partial-target", rows, reversed, "linux"), []);
  verify("owner-retry", c => { c.stages["owner-close"].replies[1].body.idempotent = false; });
  verify("owner-retry", c => { c.stages["owner-close"].replies[1].body.auditId++; });
  verify("owner-state", c => { c.stages["owner-closed"].after.logical_state.target_bytes = [2]; });
  verify("transport", c => { delete c.stages["owner-close-non-owner"]; });
  verify("owner-state", c => { c.stages["owner-close"].target_sha256 = hash; });
  verify("before-image", c => { c.stages.intake.pending_document.materialized_diff.surfaces[0].before = [0]; });
  verify("owner-state", c => { c.stages["owner-close"].intent_rows = []; });
  verify("owner-state", c => { c.stages["owner-close"].close_rows = []; });
  verify("provenance", c => { c.stages["owner-close"].provenance = "synthetic"; });
});

test("duplicate fixtures still require identical opening evidence", () => {
  const second = { ...opening()[1], id: 3 };
  edit(second, d => { d.deadline = staged; });
  caught(inspect("post-marker-duplicate-opening", [...opening(), second]), "duplicate-detail");
});

test("a retained apply row may neither disappear nor repeat", () => {
  const r = applied(), name = "audit-lifecycle-live-settlement";
  r[3].id = 6;
  caught(inspect(name, r), "apply");
  const audit = row(4, "apply_audit", "applied", {}, null, deadline);
  r.splice(3, 0, audit);
  clean(inspect(name, r));
  r.splice(4, 0, { ...audit, id: 5 });
  caught(inspect(name, r), "apply");
});

test("a refusal cannot silently gain an apply, even in another proposal", () => {
  caught(inspect("restore-refuse-missing", [...opening(), row(3, "apply_audit", "applied", {})]), "apply");
  caught(inspect("restore-refuse-missing", [...opening(), { ...row(3, "apply_audit", "applied", {}), proposal_id: "b" }]), "orphan");
});

test("a diverged target with untrusted names is the pinned #2169 gap, not a replayable owner hold", () => {
  const name = "untrusted-with-copy-held", rows = opening();
  const stages = { intake: intake(), corruption: {
    mutation_provenance: "synthetic_corruption_while_owned_daemon_stopped",
    opening_provenance: "supported_owner_ipc_daemon_intake", state: state(rows, []) } };
  for (const label of ["quarantined", "before-deadline", "deadline", "after-first-restart", "after-second-restart"]) {
    const s = snapshot(rows, [["a", 1, envelope, false]], "untrusted_artifacts");
    const report = JSON.parse(s.stdout);
    report.windows[0].artifacts.untrusted = 1;
    s.stdout = JSON.stringify(report);
    for (const side of ["before", "after"]) s[side].logical_state.target_bytes = [1, 32];
    stages[label] = s;
  }
  assert.equal(inspect(name, rows).windows[0].route, "coven-2169");
  verifyStages(name, rows, structuredClone({ stages }), "provenance", c => { delete c.stages.corruption; });
  verifyStages(name, rows, { stages }, "target", c => {
    for (const side of ["before", "after"]) c.stages.deadline[side].logical_state.target_bytes = [1];
  });
});

test("a refusal after a successful restore and veto is a different observation", () => {
  const rows = restored(), why = "restore-history-invalid";
  const captures = {
    request: { method: "POST", path: "/api/v1/threads/proposals/a/restore" },
    response: { status: 409, body: { blocked: true, why, writeApplied: false } },
    stages: { intake: intake(), restored: snapshot(rows.slice(0, 3), [["a", 1, envelope, true]], "open_unverified", 1),
      closed: snapshot(rows, [], "typed_terminal_recorded"), "restore-non-owner": { transport: "tcp", http_status: "403" } },
  };
  verifyStages(restore, rows, captures, "refusal", c => { c.response.status = 200; });
});

test("recovery requires the replacement rejection to name both proposals", () => {
  const r = supersession().slice(0, 4);
  r[2].submitted_at = "2099-01-01T00:58:20Z";
  const response = { status: 409, body: { why: "proposal-replacement-fresh-window-required",
    proposalId: "a", replacementProposalId: "b", blocked: true } };
  const stale = snapshot(r, [], "open_unverified", 1);
  const report = JSON.parse(stale.stdout);
  report.windows.push({ ...report.windows[0], proposalId: "b", openingRows: [4] });
  stale.stdout = JSON.stringify(report);
  verifyStages("restored-replacement-predates-deadline", r, { response, stages: { intake: intake(), "stale-replacement": stale } },
    "replacement", c => { c.response.body.replacementProposalId = "c"; });
});

test("lost intake reply needs a distinct, fresh, bound submission and the same 202 retry", () => {
  const name = "restored-fresh-intake-lost-reply", rows = supersession().slice(0, 3);
  const retry = { original: "a", replacement: "b", visibility_interrupted: true,
    retry: { idempotent: true, disposition: "submitted", proposalId: "b", ok: true } };
  const captures = { stages: { intake: intake(), retry }, response: { status: 202, body: structuredClone(retry.retry) } };
  clean(inspect(name, rows));
  verifyStages(name, rows, captures, "replacement-retry", c => { c.response.body.proposalId = "c"; });
  for (const mutate of [
    r => { r.submitted_at = staged; }, r => { r.channel = "other"; },
    r => edit(r, d => { d.classification.proposal_id = "c"; }),
    r => edit(r, d => { delete d.windowReplayV1; }),
  ]) {
    const changed = structuredClone(rows);
    mutate(changed[2]);
    caught(inspect(name, changed), "replacement");
  }
});

test("supersession preserves both open histories across the non-owner refusal", () => {
  const rows = supersession(), copies = [["a", 1, envelope, true]];
  const terminal = snapshot(rows, [], "typed_terminal_recorded");
  const report = JSON.parse(terminal.stdout);
  Object.assign(report.windows[0], { terminalRows: [5], closeReason: "superseded" });
  report.windows.push({ ...report.windows[0], proposalId: "b", openingRows: [4], terminalRows: [6], closeReason: "vetoed" });
  terminal.stdout = JSON.stringify(report);
  const unauthenticated = snapshot(rows.slice(0, 4), [...copies, ["b", 3, envelope, false]], "open_unverified", 1);
  const open = JSON.parse(unauthenticated.stdout);
  open.windows.push({ ...open.windows[0], proposalId: "b", openingRows: [4] });
  unauthenticated.stdout = JSON.stringify(open);
  const stages = { intake: intake(), held: snapshot(rows.slice(0, 2), copies, "open_unverified", 1),
    "original-terminal": terminal, "replacement-terminal": terminal, unauthenticated,
    "unauthenticated-transport": { transport: "tcp", http_status: "403" } };
  const name = "restored-supersession-veto";
  verifyStages(name, rows, structuredClone({ stages }), "transport", c => { c.stages["unauthenticated-transport"].http_status = "200"; });
  verifyStages(name, rows, structuredClone({ stages }), "snapshot", c => { delete c.stages.unauthenticated; });
  const verify = () => checkCaptures(name, rows, { stages }, "windows");
  assert.ok(verify().includes("transport"));
  stages["unauthenticated-transport"] = { transport: "tcp", connection: "refused", owner_pipe_revision_matches: true };
  assert.deepEqual(verify(), []);
});

test("a held real claim cannot be inferred from a synthetic corruption", () => {
  const rows = [...opening(), intent()], name = "audit-lifecycle-real-claim-missing-ward-true";
  const held = () => snapshot(rows, [["a", 1, envelope, false]], "unprovable_apply");
  const stages = { intake: intake(), "crash-left-claim": held(), "real-claim-second-restart": held(),
    "replayed-claim": held(), "real-claim": { opening_provenance: "supported_owner_ipc_daemon_intake",
      claim_and_intent_provenance: "daemon_scheduler_at_deadline_before_final_commit",
      interruption: "owned_process_termination_at_existing_test_pause_not_physical_power_loss", state: state(rows, []) } };
  verifyStages(name, rows, { stages }, "provenance", c => { c.stages["real-claim"].claim_and_intent_provenance = "injected"; });
});

test("release refusal requires the pending evidence even if the output text matches", () => {
  const rows = [...opening(), intent()];
  const captures = { stages: {}, release: "capability is invalid", census: census(rows, "unprovable_apply", 1) };
  verifyStages("final-commit-release-control", rows, captures, "census", c => { c.census.windows[0].artifacts.pending = 0; });
});

test("a valid auto path is still a regression for a familiar review fixture", () => {
  caught(inspect("retired-corpus-scheduled-restart", applied()), "approval-path");
});

import { profile } from "../lib/daemon-transitions.mjs";
const revised = profile("3b86e014b447ed615bc728d3bced9889d7682ad7", "linux").rules;
const interruptionName = "restore-untrusted-interrupt-diverged";
function divergedAfterCrash() {
  const rows = restored().slice(0, 3);
  rows.push(row(4, "proposal_rejected", "evidence_diverged", { reason: "evidence_diverged", replay_hash_matched: false }, null, deadline));
  rows[2].detail = JSON.stringify({ envelopeSha256: envelope, evidenceReplayHash: hash, rationale: "Review the verified original" });
  const stages = { intake: intake() };
  for (const stage of ["interrupted", "deadline", "after-restart"]) {
    const held = stage === "interrupted";
    const s = held ? snapshot(rows.slice(0, 3), [["a", 1, envelope, true]], "untrusted_artifacts") :
      snapshot(rows, [], "typed_terminal_recorded");
    const report = JSON.parse(s.stdout);
    report.windows[0].artifacts.untrusted = 1;
    s.stdout = JSON.stringify(report);
    for (const side of ["before", "after"]) s[side].logical_state.target_bytes = [1, 32];
    for (const side of ["before","after"]) {
      for (const r of s[side].logical_state.audit_all_columns) r.ward_hash = { blob_hex: hash };
    }
    stages[stage] = s;
  }
  return { rows, stages };
}

test("interrupted publication has a receipt before its only rejection", () => {
  const { rows } = divergedAfterCrash();
  caught(inspect(interruptionName, rows), "unclassified");
  clean(inspect(interruptionName, rows, revised));
  caught(inspect(interruptionName, rows.slice(0,3), revised), "terminal");
  caught(inspect("untrusted-diverged", opening(), revised), "terminal");
  caught(inspect("quarantined-replays-held", [...opening(),rows[3]], revised), "terminal");
});

for (const [label, code, change] of [
  ["receipt Ward", "ward", s => {
    for (const side of ["before","after"]) s.interrupted[side].logical_state.audit_all_columns[2].ward_hash = { blob_hex: envelope };
  }],
  ["snapshot Ward", "ward", s => {
    for (const side of ["before","after"]) for (const r of s.deadline[side].logical_state.audit_all_columns) r.ward_hash = { blob_hex: envelope };
  }],
  ["lost restart", "snapshot", s => { delete s["after-restart"]; }],
  ["reordered views", "snapshot", s => { [s.interrupted,s.deadline] = [s.deadline,s.interrupted]; }],
  ["lost artifact", "inventory", s => { s.deadline.stdout = s.deadline.stdout.replace('"untrusted":1', '"untrusted":0'); }],
  ["published bytes", "target", s => { s.interrupted.after.logical_state.target_bytes = [1]; }],
  ["stale replay", "replay-copy", s => { s.deadline.after.logical_state.window_replay_copies = [["a",1,envelope,true]]; }],
  ["lost flag", "replay-copy", s => { s.interrupted.after.logical_state.window_replay_copies[0][3] = false; }],
]) test("interrupted divergence rejects " + label, () => {
  const { rows, stages } = divergedAfterCrash();
  const run = () => checkCaptures(interruptionName, rows, { stages }, "linux", revised);
  assert.deepEqual(run(), []);
  change(stages);
  assert.ok(run().includes(code), JSON.stringify(run()));
});

test("a restore receipt has the exact detail bytes of the reviewed producer", () => {
  for (const detail of [s => s + " ", s => '{"rationale":"extra",' + s.slice(1), s => s.replace("Review the verified original","different")]) {
    const { rows } = divergedAfterCrash();
    rows[2].detail = detail(rows[2].detail);
    caught(inspect(interruptionName, rows, revised), "restore-detail");
  }
});

test("final census cannot contradict the retained inventory", () => {
  const { rows, stages } = divergedAfterCrash();
  const end = JSON.parse(stages.deadline.stdout);
  end.windows[0].artifacts.pending = 1;
  assert.ok(checkCaptures(interruptionName,rows,{ stages,census:end },"linux",revised).includes("inventory"));
});
