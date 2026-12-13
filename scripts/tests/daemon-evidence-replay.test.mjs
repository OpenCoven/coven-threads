import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { replayEvidence } from "../lib/daemon-evidence-replay.mjs";

const COVEN = "c".repeat(40), THREADS = "d".repeat(40);
const CLI = fileURLToPath(new URL("../replay-daemon-evidence.mjs", import.meta.url));
const replayHash = Array.from({ length: 32 }, (_, index) => index);
const replayHex = Buffer.from(replayHash).toString("hex");

function temporary(t) {
  const root = mkdtempSync(join(tmpdir(), "threads-evidence-replay-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

const opened = (id, proposal, extra = {}) => ({ id, event_type: "proposal_window_opened", decision: "window-opened", proposal_id: proposal,
  approver: null, detail: JSON.stringify({ approval_path_label: "auto", evidence_replay_hash_hex: replayHex }), ...extra });
const submitted = (id, proposal, hash = replayHash) => ({ id, event_type: "proposal_submitted", decision: "staged:scheduled", proposal_id: proposal,
  approver: null, detail: JSON.stringify({ classification: { evidence_replay_hash: hash } }) });
const rejected = (id, proposal, reason = "superseded", matched = null) => ({ id, event_type: "proposal_rejected", decision: reason, proposal_id: proposal,
  approver: null, detail: JSON.stringify({ reason, replay_hash_matched: matched, rationale: null }) });
const approved = (id, proposal) => ({ id, event_type: "proposal_approved", decision: "approved", proposal_id: proposal,
  approver: null, detail: JSON.stringify({ window_close: { reason: "applied", replay_hash_matched: true, rationale: null } }) });
const intent = (id, proposal) => ({ id, event_type: "validation_verdict", decision: "proposal-apply-intent", proposal_id: proposal,
  approver: null, detail: JSON.stringify({ recoveryCommitment: replayHash, beforeImages: [] }) });
const ownerClose = (id, proposal) => ({ id, event_type: "proposal_outcome_unresolved", decision: "recovery_unresolved", proposal_id: proposal,
  approver: "owner:synthetic", detail: JSON.stringify({ reason: "recovery_unresolved", replay_hash_matched: null, rationale: "synthetic reason",
    attestation: { proposal_id: proposal, owner_principal: "owner:synthetic", method: "owner_command", opening_evidence_replay_hash: replayHex } }) });

function journey(root, scenario, { rows, manifest = {}, response, files = {} } = {}) {
  const dir = join(root, scenario);
  mkdirSync(join(dir, "state"), { recursive: true });
  writeFileSync(join(dir, "manifest.json"), JSON.stringify({ scenario, result: "passed", platform: "linux",
    coven_commit: COVEN, threads_commit: THREADS, coven_dirty: false, threads_dirty: false, ...manifest }));
  if (rows) writeFileSync(join(dir, "state/ward-audit.jsonl"), rows.map(row => JSON.stringify(row) + "\n").join(""));
  if (response) writeFileSync(join(dir, "response.json"), JSON.stringify(response));
  for (const [name, value] of Object.entries(files)) writeFileSync(join(dir, name), JSON.stringify(value));
  return dir;
}

const hexed = row => Object.fromEntries(Object.entries(row).map(([key, value]) =>
  [key, value === null ? null : typeof value === "number" ? { integer: value } : { text_hex: Buffer.from(value).toString("hex") }]));

test("counts opened windows, typed closes by reason, and the commits in the manifests", t => {
  const root = temporary(t);
  journey(root, "closes", { rows: [submitted(1, "a"), opened(2, "a"), rejected(3, "a"), submitted(4, "b"), opened(5, "b"), intent(6, "b"), approved(7, "b")] });
  journey(root, "no-rows");
  const { summary } = replayEvidence(root);
  assert.equal(summary.journeys, 2);
  assert.deepEqual(summary.platforms, { linux: 2 });
  assert.deepEqual(summary.coven_commits, { [COVEN]: 2 });
  assert.deepEqual(summary.threads_commits, { [THREADS]: 2 });
  assert.equal(summary.windows_opened, 2);
  assert.deepEqual(summary.terminals_per_window, { 1: 2 });
  assert.deepEqual(summary.closes_by_reason, { applied: 1, superseded: 1 });
  assert.deepEqual(summary.close_contract_failures, []);
  assert.deepEqual(summary.applied_without_intent, []);
  assert.deepEqual(summary.hash_binding_failures, []);
});

test("keeps the retention limit visible: journeys without rows are named, never counted as clean", t => {
  const root = temporary(t);
  journey(root, "asserted", { rows: [submitted(1, "a"), opened(2, "a"), rejected(3, "a")] });
  journey(root, "unasserted");
  const { summary, limits } = replayEvidence(root);
  assert.equal(summary.journeys_with_audit_rows, 1);
  assert.deepEqual(summary.journeys_without_audit_rows, ["unasserted"]);
  assert.match(limits.join(" "), /only where.*asserted/);
  assert.match(limits.join(" "), /qualifies nothing/);
});

test("reports windows with no terminal and with several terminals", t => {
  const root = temporary(t);
  journey(root, "open", { rows: [submitted(1, "a"), opened(2, "a")] });
  journey(root, "twice", { rows: [submitted(1, "b"), opened(2, "b"), rejected(3, "b"), approved(4, "b")] });
  const { summary } = replayEvidence(root);
  assert.deepEqual(summary.terminals_per_window, { 0: 1, 2: 1 });
  assert.deepEqual(summary.zero_terminal, [{ scenario: "open", proposal: "a" }]);
  assert.deepEqual(summary.multi_terminal, [{ scenario: "twice", proposal: "b" }]);
  assert.deepEqual(summary.closes_by_reason, {}, "a window with two terminals has no single close reason");
});

test("reports repeated openings, missing submissions and closes before the opening", t => {
  const root = temporary(t);
  journey(root, "shape", { rows: [submitted(1, "a"), opened(2, "a"), opened(3, "a"), opened(4, "b"), rejected(5, "c"), submitted(6, "c"), opened(7, "c")] });
  const { summary } = replayEvidence(root);
  assert.deepEqual(summary.multi_opening, [{ scenario: "shape", proposal: "a" }]);
  assert.deepEqual(summary.not_one_submission, [{ scenario: "shape", proposal: "b" }]);
  assert.deepEqual(summary.terminal_before_opening, [{ scenario: "shape", proposal: "c" }]);
});

test("binds the submission's 32-byte replay hash to every opening", t => {
  const root = temporary(t);
  const other = opened(4, "a"); other.detail = JSON.stringify({ evidence_replay_hash_hex: "00".repeat(32) });
  journey(root, "second-opening-differs", { rows: [submitted(1, "a"), opened(2, "a"), other] });
  const short = opened(2, "b"); short.detail = JSON.stringify({ evidence_replay_hash_hex: replayHex.slice(0, 62) });
  journey(root, "short-hash", { rows: [submitted(1, "b", replayHash.slice(0, 31)), short] });
  journey(root, "two-submissions", { rows: [submitted(1, "e"), submitted(2, "e"), opened(3, "e")] });
  journey(root, "bad-byte", { rows: [submitted(1, "c", [256, ...replayHash.slice(1)]), opened(2, "c")] });
  journey(root, "good", { rows: [submitted(1, "d"), opened(2, "d")] });
  const { summary } = replayEvidence(root);
  assert.deepEqual(summary.hash_binding_failures.map(item => item.scenario), ["bad-byte", "second-opening-differs", "short-hash", "two-submissions"]);
});

for (const [name, change] of Object.entries({
  "wrong event family": row => { row.event_type = "proposal_vetoed"; },
  "replay result on an untested close": row => { row.detail = JSON.stringify({ reason: "superseded", replay_hash_matched: true }); },
  "unknown reason": row => { row.detail = JSON.stringify({ reason: "timed_out", replay_hash_matched: null }); row.decision = "timed_out"; },
  "decision that names another reason": row => { row.decision = "evidence_diverged"; },
  "unparsable detail": row => { row.detail = "{"; },
  "a rationale that is not text": row => { row.detail = JSON.stringify({ reason: "superseded", replay_hash_matched: null, rationale: 5 }); },
})) test(`close contract failure: ${name}`, t => {
  const root = temporary(t), close = rejected(3, "a");
  change(close);
  journey(root, "close", { rows: [submitted(1, "a"), opened(2, "a"), close] });
  assert.deepEqual(replayEvidence(root).summary.close_contract_failures, [{ scenario: "close", proposal: "a" }]);
});

const attest = (row, change) => { const close = JSON.parse(row.detail); change(close); row.detail = JSON.stringify(close); };
for (const [name, change] of Object.entries({
  "another proposal": row => attest(row, close => { close.attestation.proposal_id = "a"; }),
  "a blank rationale": row => attest(row, close => { close.rationale = " \t"; }),
  "no rationale": row => attest(row, close => { delete close.rationale; }),
  "another opening hash": row => attest(row, close => { close.attestation.opening_evidence_replay_hash = "00".repeat(32); }),
  "no approver": row => { row.approver = null; },
  "a blank approver": row => { row.approver = " "; row.detail = row.detail.replace("owner:synthetic", " "); },
  "another approver": row => { row.approver = "owner:other"; },
  "no owner command": row => { row.detail = row.detail.replace("owner_command", "agent_command"); },
})) test(`an owner-attested close needs its owner attestation: ${name}`, t => {
  const root = temporary(t), bad = ownerClose(3, "b");
  change(bad);
  journey(root, "attested", { rows: [submitted(1, "a"), opened(2, "a"), ownerClose(3, "a")] });
  journey(root, "unattested", { rows: [submitted(1, "b"), opened(2, "b"), bad] });
  const { summary } = replayEvidence(root);
  assert.equal(summary.closes_by_reason.recovery_unresolved, 2);
  assert.deepEqual(summary.close_contract_failures, [{ scenario: "unattested", proposal: "b" }]);
});

test("reports an applied close with no earlier apply intent", t => {
  const root = temporary(t);
  journey(root, "late-intent", { rows: [submitted(1, "a"), opened(2, "a"), approved(3, "a"), intent(4, "a")] });
  const weak = intent(3, "b"); weak.detail = JSON.stringify({ recoveryCommitment: [1], beforeImages: [] });
  journey(root, "short-commitment", { rows: [submitted(1, "b"), opened(2, "b"), weak, approved(4, "b")] });
  assert.deepEqual(replayEvidence(root).summary.applied_without_intent,
    [{ scenario: "late-intent", proposal: "a" }, { scenario: "short-commitment", proposal: "b" }]);
});

test("reads hex-encoded lifecycle snapshots and uses the most advanced store state", t => {
  const root = temporary(t);
  const before = [submitted(1, "a"), opened(2, "a")], after = [...before, rejected(3, "a")];
  journey(root, "lifecycle", { files: {
    "audit-lifecycle-z-before.json": { state: { audit_all_columns: before.map(hexed) } },
    "audit-lifecycle-a-after.json": { after: { logical_state: { audit_all_columns: after.map(hexed) } } },
  } });
  const { summary, journeys } = replayEvidence(root);
  assert.deepEqual(summary.closes_by_reason, { superseded: 1 });
  assert.equal(journeys[0].source, "audit-lifecycle-a-after.json#/after/logical_state");
});

test("refuses two different store states that are equally advanced", t => {
  const root = temporary(t);
  journey(root, "lifecycle", { files: {
    "audit-lifecycle-a.json": { state: { audit_all_columns: [submitted(1, "a"), opened(2, "a")].map(hexed) } },
    "audit-lifecycle-b.json": { state: { audit_all_columns: [submitted(1, "a"), opened(2, "b")].map(hexed) } },
  } });
  assert.throws(() => replayEvidence(root), /equally advanced/);
});

test("lists every tier-load result with its status and error code", t => {
  const root = temporary(t);
  journey(root, "approval_tier_load_auto_as_human", { response: { status: 500, body: { error: { code: "ward_config_invalid" } } } });
  journey(root, "approval_tier_load_auto", { response: { status: 200, body: {} } });
  journey(root, "approval_tier_load_lost");
  assert.deepEqual(replayEvidence(root).summary.tier_load, [
    { scenario: "approval_tier_load_auto", status: 200, error_code: null },
    { scenario: "approval_tier_load_auto_as_human", status: 500, error_code: "ward_config_invalid" },
    { scenario: "approval_tier_load_lost", status: null, error_code: null },
  ]);
});

test("names failed journeys and unknown audit events", t => {
  const root = temporary(t);
  journey(root, "failed", { manifest: { result: "failed" }, rows: [{ id: 1, event_type: "proposal_expired", decision: "x", proposal_id: "a", detail: null }] });
  const { summary } = replayEvidence(root);
  assert.deepEqual(summary.not_passed, ["failed"]);
  assert.deepEqual(summary.unknown_events, ["proposal_expired"]);
});

for (const [name, build, message] of [
  ["an empty folder", () => {}, /no journeys/],
  ["a folder without a manifest", root => mkdirSync(join(root, "stray")), /manifest/],
  ["a duplicate scenario", root => { journey(root, "one"); journey(root, "two", { manifest: { scenario: "one" } }); }, /duplicate scenario/],
  ["duplicate audit ids", root => journey(root, "ids", { rows: [submitted(1, "a"), opened(1, "a")] }), /audit row/],
  ["a row without an event type", root => journey(root, "event", { rows: [{ id: 1 }] }), /audit row/],
  ["an unknown column encoding", root => journey(root, "enc", { files: { "audit-lifecycle-a.json": { state: { audit_all_columns: [{ id: { float_bits: 1 } }] } } } }), /column encoding/],
  ["text that is not UTF-8", root => journey(root, "utf", { files: { "audit-lifecycle-a.json": { state: { audit_all_columns: [{ id: { integer: 1 }, event_type: { text_hex: "ff" } }] } } } }), /column encoding/],
  ["a truncated audit file", root => { const dir = journey(root, "cut"); writeFileSync(join(dir, "state/ward-audit.jsonl"), '{"id":1,'); }, /JSON/],
]) test(`refuses ${name}`, t => {
  const root = temporary(t);
  build(root);
  assert.throws(() => replayEvidence(root), message);
});

test("refuses a symbolic link in place of evidence", { skip: process.platform === "win32" }, t => {
  const root = temporary(t), dir = journey(root, "link");
  symlinkSync(join(dir, "manifest.json"), join(dir, "state/ward-audit.jsonl"));
  assert.throws(() => replayEvidence(root), /regular/);
});

test("accepts an artifact root that keeps journeys in a subfolder", t => {
  const root = temporary(t);
  mkdirSync(join(root, "journeys"));
  writeFileSync(join(root, "reliability.json"), "{}");
  journey(join(root, "journeys"), "nested", { rows: [submitted(1, "a"), opened(2, "a"), rejected(3, "a")] });
  assert.equal(replayEvidence(root).summary.windows_opened, 1);
});

const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });

test("the command prints a readable report, or JSON, and never the retained rows", t => {
  const root = temporary(t);
  journey(root, "private-detail", { rows: [submitted(1, "a"), opened(2, "a"), { ...rejected(3, "a"), files_touched: "SECRET-PATH" }] });
  const text = run(root), json = run(root, "--json");
  assert.equal(text.status, 0, text.stderr);
  assert.match(text.stdout, /Windows opened: 1/);
  assert.match(text.stdout, /superseded: 1/);
  assert.match(text.stdout, /qualifies nothing/);
  assert.equal(JSON.parse(json.stdout).summary.windows_opened, 1);
  assert.doesNotMatch(text.stdout + json.stdout, /SECRET-PATH/);
});

test("the command reads an archive only against its expected digest", t => {
  const root = temporary(t), source = join(root, "source"), archive = join(root, "evidence.zip");
  mkdirSync(source);
  journey(source, "zipped", { rows: [submitted(1, "a"), opened(2, "a"), rejected(3, "a")] });
  const zip = spawnSync("python3", ["-I", "-c", "import pathlib,sys,zipfile\nr=pathlib.Path(sys.argv[1])\nwith zipfile.ZipFile(sys.argv[2],'w') as z:\n  [z.write(p,p.relative_to(r).as_posix()) for p in sorted(r.rglob('*')) if p.is_file()]", source, archive]);
  assert.equal(zip.status, 0);
  const digest = createHash("sha256").update(readFileSync(archive)).digest("hex");
  const good = run("--archive", archive, digest, "--json"), bad = run("--archive", archive, "0".repeat(64));
  assert.equal(good.status, 0, good.stderr);
  assert.equal(JSON.parse(good.stdout).summary.windows_opened, 1);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /digest/);
  assert.equal(bad.stdout, "");
});

test("the command refuses unclear arguments", () => {
  for (const args of [[], ["a", "b"], ["--archive", "x.zip"], ["--unknown"]]) assert.equal(run(...args).status, 2, args.join(" "));
});

test("an expired-proposal record breaks the close contract", t => {
  const root = temporary(t);
  journey(root, "expired", { rows: [submitted(1, "a"), opened(2, "a"), { ...intent(3, "a"), decision: "proposal-expired" }, rejected(4, "a")] });
  assert.deepEqual(replayEvidence(root).summary.close_contract_failures, [{ scenario: "expired", proposal: "a" }]);
});

test("reports a submission after the opening and an apply intent before it", t => {
  const root = temporary(t);
  journey(root, "late-submission", { rows: [opened(1, "a"), submitted(2, "a"), rejected(3, "a")] });
  journey(root, "early-intent", { rows: [submitted(1, "b"), intent(2, "b"), opened(3, "b"), approved(4, "b")] });
  const { summary } = replayEvidence(root);
  assert.deepEqual(summary.submission_after_opening, [{ scenario: "late-submission", proposal: "a" }]);
  assert.deepEqual(summary.applied_without_intent, [{ scenario: "early-intent", proposal: "b" }]);
});

test("reports terminals with no opening and window rows with no proposal", t => {
  const root = temporary(t);
  journey(root, "stray", { rows: [submitted(1, "a"), opened(2, "a"), rejected(3, "a"), rejected(4, "b"), { ...rejected(5, "a"), proposal_id: null }, { ...opened(6, "a"), proposal_id: "" }] });
  const { summary } = replayEvidence(root);
  assert.deepEqual(summary.terminals_without_opening, [{ scenario: "stray", proposal: "b" }]);
  assert.deepEqual(summary.unattributed_rows, [{ scenario: "stray", audit_id: 5 }, { scenario: "stray", audit_id: 6 }]);
  assert.deepEqual(summary.terminals_per_window, { 1: 1 });
});

test("names journeys whose store could not be captured, or whose captures show an open window", t => {
  const root = temporary(t);
  const failed = journey(root, "capture-failed", { manifest: { result: "failed" } });
  writeFileSync(join(failed, "state/ward-audit.jsonl"), "<capture-error: synthetic>\n");
  const empty = journey(root, "empty-audit");
  writeFileSync(join(empty, "state/ward-audit.jsonl"), "");
  journey(root, "held", { files: { "audit-lifecycle-intake.json": { pending_document: { lifecycle: { state: "veto_window_open" } } } } });
  const { summary } = replayEvidence(root);
  assert.deepEqual(summary.not_passed, ["capture-failed"]);
  assert.deepEqual(summary.audit_capture_unavailable, ["capture-failed"]);
  assert.deepEqual(summary.journeys_without_audit_rows, ["capture-failed", "empty-audit", "held"]);
  assert.deepEqual(summary.open_window_without_rows, ["held"]);
});

test("reads null and REAL columns from lifecycle snapshots", t => {
  const root = temporary(t);
  const rows = [submitted(1, "a"), opened(2, "a"), rejected(3, "a")].map(hexed).map(row => ({ ...row, tier: { real_bits: 4607182418800017408 } }));
  journey(root, "columns", { files: { "audit-lifecycle-a.json": { state: { audit_all_columns: rows } } } });
  assert.deepEqual(replayEvidence(root).summary.closes_by_reason, { superseded: 1 });
});

test("refuses a journey entry that is a link or a stray file inside journeys/", { skip: process.platform === "win32" }, t => {
  const linked = temporary(t), real = journey(linked, "real");
  symlinkSync(real, join(linked, "linked"));
  assert.throws(() => replayEvidence(linked), /not a journey folder/);
  const nested = temporary(t);
  mkdirSync(join(nested, "journeys"));
  journey(join(nested, "journeys"), "one");
  writeFileSync(join(nested, "journeys", "stray.txt"), "");
  assert.throws(() => replayEvidence(nested), /not a journey folder/);
});

test("the text report quotes names that could forge a line", t => {
  const root = temporary(t);
  journey(root, "forged", { manifest: { result: "failed", scenario: "x\nWindows with several terminals: 0" } });
  const text = run(root);
  assert.equal(text.status, 0, text.stderr);
  assert.equal(text.stdout.split("\n").filter(line => line.startsWith("Windows with several terminals")).length, 1);
  assert.match(text.stdout, /"x\\nWindows/);
});

test("the command accepts the digest in GitHub's sha256: form", t => {
  const root = temporary(t), source = join(root, "source"), archive = join(root, "evidence.zip");
  mkdirSync(source);
  journey(source, "zipped", { rows: [submitted(1, "a"), opened(2, "a"), rejected(3, "a")] });
  assert.equal(spawnSync("python3", ["-I", "-c", "import pathlib,sys,zipfile\nr=pathlib.Path(sys.argv[1])\nwith zipfile.ZipFile(sys.argv[2],'w') as z:\n  [z.write(p,p.relative_to(r).as_posix()) for p in sorted(r.rglob('*')) if p.is_file()]", source, archive]).status, 0);
  const digest = createHash("sha256").update(readFileSync(archive)).digest("hex");
  assert.equal(run("--archive", archive, `sha256:${digest}`).status, 0);
});
