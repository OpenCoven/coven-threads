import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { assessJourney, checkManifest, compareInventory, selectSource } from "../lib/daemon-recovery.mjs";

const platform = "linux";
const manifest = {
  platform, scenario: "wrong-replay-bytes", result: "passed", setup_completed: true,
  failure: null, daemon_launch: "owned_foreground",
  command: "cargo test --locked -p coven-cli --test threads_e2e --features threads-test-clock -- --nocapture",
  daemon_lifecycle: Array.from({ length: 8 }, (_, i) => ({
    operation: i % 2 ? "daemon stop" : "daemon serve", command_status: 0,
  })),
  fixture_evidence_captured: true, coven_dirty: true, threads_dirty: false, local_threads_override_active: true,
  coven_commit: "36ca01e9d428585f371782d4c00d48aebb5c6624",
  threads_commit: "7b6b03117d285306e4008baf8ed503ac7a01f9b6",
  coven_lock_sha256: "0ba41ad0a6526dd7828721d1353a893f95ae7d5d0833ab72de5960dd647582fe",
  coven_manifest_sha256: "6ce9c167377e085a4d01de6e1d7284c3b4d292e35d59cab79d94847322662c68",
  threads_manifest_sha256: "59b22c08fa8daf8fe5bb31490f994857e7f638ac4c3bcc8cf17d22bb48f4c984",
  coven_state_sha256: "8469cdcdead451daafe6fd63e5fbe4a2bed2620f13b8863abb5fb3d2deb093de",
  threads_state_sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
};
for (const [field, replacement] of Object.entries({
  platform: "windows", result: "failed", setup_completed: false, fixture_evidence_captured: false,
  coven_dirty: false, threads_dirty: true, local_threads_override_active: false,
  daemon_launch: "detached_cli", daemon_lifecycle: manifest.daemon_lifecycle.slice(2), failure: "fixture", command: "cargo test",
  coven_commit: "f2cba7883c60269a986da37e01cbe8a2b6dda577",
  threads_commit: "e5ac062f6a53b59b229bc9e47a4b1a20c97c417d",
  coven_lock_sha256: "0".repeat(64), threads_manifest_sha256: "1".repeat(64), coven_manifest_sha256: "2".repeat(64),
  coven_state_sha256: "3".repeat(64), threads_state_sha256: "4".repeat(64),
})) test("source mismatch " + field, () => {
  assert.deepEqual(checkManifest(manifest, platform), []);
  assert.deepEqual(checkManifest({ ...manifest, [field]: replacement }, platform), [field]);
});

test("equal totals cannot hide a renamed scenario or a platform substitution", () => {
  assert.deepEqual(compareInventory(["a", "b"], ["c", "a"]), { unclassified: ["c"], missing: ["b"] });
  assert.deepEqual(compareInventory(["a", "b"], ["b", "a"]), { unclassified: [], missing: [] });
});

test("missing audit data never passes as an ordinary closed window", () => {
  const noRows = { scenario: "approval_tier_load_unknown", source: null, unknown_events: [] };
  const review = j => assessJourney({ journey: { ...noRows, ...j }, rows: [], captures: { stages: {} }, platform });
  assert.equal(review({}).disposition, "no-audit-evidence");
  for (const key of ["open_window_without_rows", "audit_capture_unavailable"]) {
    assert.ok(review({ [key]: true }).findings.includes(key));
  }
  assert.equal(review({ scenario: "unknown" }).disposition, "unclassified");
  assert.ok(review({ scenario: "wrong-replay-bytes" }).findings.includes("window-count"));
});

test("the companion refuses unreviewed bytes before inspecting their contents", t => {
  const root = mkdtempSync(join(tmpdir(), "threads-recovery-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const zip = join(root, "input.zip");
  writeFileSync(zip, "not evidence");
  const cli = fileURLToPath(new URL("../verify-daemon-recovery.mjs", import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
  assert.equal(run().status, 2);
  const result = run("--archive", zip, "1".repeat(64), "--coven", root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /unreviewed artifact/);
  assert.equal(result.stdout, "");
});


test("a comparison needs an explicit distinct manual run and the reviewed source tree", () => {
  const source = selectSource("1".repeat(64), "macos", "50521526872", manifest.threads_commit);
  assert.equal(source?.run_id, 50521526872);
  assert.equal(source?.mode, "comparison");
  assert.throws(() => selectSource("1".repeat(64), "macos", "50521526871", manifest.threads_commit));
  assert.throws(() => selectSource("1".repeat(64), "macos", "50521526872", "a".repeat(40)));
  assert.throws(() => selectSource("1".repeat(64), "macos", "0", manifest.threads_commit));
});

test("an empty store cannot certify a journey, and a failed match cannot label a new window recorded", () => {
  const assess = (scenario, rows) => assessJourney({ journey: { scenario, source: "snapshot", unknown_events: [] },
    rows, captures: { stages: {} }, platform });
  assert.equal(assess("approval_tier_load_unknown", []).disposition, "no-audit-evidence");
  const missing = assess("output-auto-veto", [{ id: 1, event_type: "proposal_window_opened", proposal_id: "fixture" }]);
  assert.equal(missing.windows[0].disposition, "review-required");
  assert.equal(missing.windows[0].terminal_count, 0);
});

test("source selection can identify the original without trusting an archive filename", () => {
  const digest = "933a5c5ffbf9658d12948c7f1482db82a5c5765d39655a0609be264b99ffbf4d";
  assert.equal(selectSource(digest).platform, "windows");
  assert.throws(() => selectSource(digest, "linux"));
});

test("the four passing targets must have the reviewed counts and a shared daemon binary", async () => {
  const { checkTargets } = await import("../lib/daemon-recovery.mjs");
  const targets = ["threads_e2e", "threads_identity_invariants", "threads_protected_intake", "threads_terminal_recovery"]
    .map((target, i) => ({ target, counts: { passed: [168, 45, 39, 34][i] },
      executables: [{ target }, { target: "coven", sha256: "a".repeat(64) }] }));
  assert.ok(checkTargets(targets, "linux"));
  assert.ok(!checkTargets(targets, "macos"));
  targets[0].executables[1].sha256 = "b".repeat(64);
  assert.ok(!checkTargets(targets, "linux"));
  targets[0].executables.pop();
  assert.ok(!checkTargets(targets, "linux"));
});

test("a lifecycle snapshot cannot replace a lost final JSONL export or vice versa", () => {
  const check = (scenario, source, rows = []) => assessJourney({ journey: { scenario, source, unknown_events: [] },
    rows, captures: { stages: {} }, platform }).findings;
  assert.ok(check("restore-quarantine", "audit-lifecycle-closed.json#/after/logical_state").includes("capture-source"));
  assert.ok(check("wrong-replay-bytes", "state/ward-audit.jsonl").includes("capture-source"));
  assert.ok(check("approval_tier_load_unknown", "snapshot", [{ id: 1, event_type: "validation_verdict" }]).includes("capture-source"));
});
