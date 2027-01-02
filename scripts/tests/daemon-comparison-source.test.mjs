import test from "node:test";
import assert from "node:assert/strict";
import { verifyTargets, verifyMetadata, committedFields } from "../lib/daemon-comparison-source.mjs";
import { profile } from "../lib/daemon-transitions.mjs";
import { compatibilityTargets } from "../run-daemon-canary.mjs";

const p = profile("31af0f7105395466d2b50821bc0da99794f8e43a", "macos");
const id = "5a4f2321419b079ce97f822b7ed3bf97d7b25017";
const metadata = { packages: [{ name: "coven-cli", id: "cli" },
  { name: "coven-threads-core", id: "lib", source: "git+https://github.com/OpenCoven/coven-threads?rev=" + id + "#" + id }],
  resolve: { nodes: [{ id: "cli", features: ["threads-test-clock"], deps: [{ name: "coven_threads_core", pkg: "lib" }] }] } };
test("a library in metadata must be the resolved CLI dependency", () => {
  verifyMetadata(metadata);
  for (const mutate of [
    m => m.packages.push(m.packages[1]),
    m => m.resolve.nodes[0].features = [],
    m => m.packages[1].source = null,
    m => m.resolve.nodes[0].deps[0].pkg = "other",
  ]) {
    const m = structuredClone(metadata);
    mutate(m);
    assert.throws(() => verifyMetadata(m), /dependency/);
  }
});

const exes = ["coven", ...compatibilityTargets.map(n => n + "-1234567890abcdef")];
const log = compatibilityTargets.map((target,i) =>
  "     Running tests/" + target + ".rs (/build/debug/deps/" + exes[i+1] + ")\n" +
  "test result: ok. " + [167,45,39,34][i] + " passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 2s\n").join("");
test("four unfiltered results bind target names, executables and reviewed counts", () => {
  verifyTargets(p, log, exes, "/build");
  for (const bad of [log + log, log.replace("167", "168"), log.replace("0 filtered","1 filtered"),
    log.replace("threads_e2e.rs","threads_identity_invariants.rs"),log.replace("1234567890","2234567890")]) {
    assert.throws(() => verifyTargets(p,bad,exes,"/build"));
  }
  assert.throws(() => verifyTargets(p, log, exes.slice(1), "/build"));
});

test("committed source requires the exact known Cargo marker, checkout and command", () => {
  const m = committedFields(p);
  assert.equal(m.threads_commit,id);
  assert.equal(m.local_threads_override_active,false);
  assert.equal(m.coven_dirty,false);
  assert.notEqual(m.coven_lock_sha256, committedFields(profile(p.sha, "windows")).coven_lock_sha256);
});

test("publication candidate binds its committed manifest and eighteen additional daemon tests", () => {
  const candidate = profile("25d6c4507f0acabfbfa77e84c1c2530dec3c2515", "macos");
  const fields = committedFields(candidate);
  assert.equal(fields.coven_lock_sha256, "eb035f3723cc50ef4605f9340140379de5f005cb8f6c24caf38907e03ff012da");
  assert.equal(fields.coven_manifest_sha256, "7b456e4274d4c55998ebd2c67dfd1878a589b10e54fac7f2c19f063eeaebcd33");
  const updated = log.replace("167 passed", "194 passed");
  verifyTargets(candidate, updated, exes, "/build");
  assert.throws(() => verifyTargets(candidate, log, exes, "/build"), /inconsistent target/);
});

import { verifyExperiment } from "../lib/daemon-comparison-source.mjs";
import { createHash } from "node:crypto";

for (const [label, change] of [
  ["restart with stale PID", (m,s) => s["after-restart"].daemon_pid = 3],
  ["stop instead of crash", m => m.daemon_lifecycle[3].operation = "daemon stop"],
  ["missing snapshot", (m,s) => delete s.interrupted],
  ["different proposal's partial file", (m,s) => s.deadline.after.logical_state.pending = "other.json.partial"],
  ["stale partial digest", (m,s) => s.deadline.after.logical_state.pending += "1"],
  ["unknown census invocation", (m,s) => s.deadline.command = []],
]) test("interruption provenance rejects " + label, () => {
  const m = { scenario: "restore-untrusted-interrupt-diverged", daemon_launch: "owned_foreground",
    daemon_lifecycle: [1,2,3,4,5].flatMap(pid => [
      { operation: "daemon serve", command_status: pid === 2 ? null : 0, pid_after: pid },
      { operation: pid === 2 ? "daemon crash" : "daemon stop", command_status: pid === 2 ? null : 0, pid_before: pid },
    ]) };
  const digest = createHash("sha256").update("never trust this body").digest("hex");
  const stage = pid => ({ daemon_pid: pid, daemon_stopped: false, command: ["coven","ward","audit-census","--json"],
    after: { logical_state: { pending: "test-a.json.partial bytes=21 sha256=" + digest } } });
  const stages = { interrupted: stage(3), deadline: stage(3), "after-restart": stage(4) };
  assert.deepEqual(verifyExperiment(m, stages, "a"), []);
  change(m, stages);
  assert.ok(verifyExperiment(m, stages, "a").length);
});

import { verifyExecutables } from "../lib/daemon-comparison-source.mjs";

test("reindexing a replaced executable does not satisfy its collection receipt", () => {
  const files = exes.map((name,i) => ({ path: "bin/" + name, sha256: String(i).repeat(64), bytes: 20 }));
  const receipt = files.map(x => x.sha256 + "  " + x.path).join("\n") + "\n";
  verifyExecutables(files,exes,receipt);
  for (const wrong of [receipt + receipt, receipt.slice(1),receipt.replace("bin/coven","bin/other")]) {
    assert.throws(() => verifyExecutables(files,exes,wrong), /executable/);
  }
  files[1].sha256 = "f".repeat(64);
  assert.throws(() => verifyExecutables(files,exes,receipt), /executable/);
});

import { checkJourneyFiles } from "../lib/daemon-reliability-evidence.mjs";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

test("a replacement with identical counts reports missing and unclassified names", () => {
  const dir = mkdtempSync(join(tmpdir(), "scenario-"));
  try {
    const root = join(dir,"new");
    mkdirSync(join(root,"logs"), { recursive:true });
    writeFileSync(join(root,"logs","daemon.log"),"captured");
    for (const file of ["request.json","response.json","junit.xml"]) writeFileSync(join(root,file),"{}");
    writeFileSync(join(root,"manifest.json"),JSON.stringify({ run_id:"new", scenario:"new", result:"passed",
      setup_completed:true, fixture_evidence_captured:true }));
    assert.throws(() => checkJourneyFiles(dir, ["old"], () => true), /missing.*old.*unclassified.*new/);
  } finally {
    rmSync(dir,{ recursive:true,force:true });
  }
});

test("failed test lines and paths outside the observed build invalidate successful summaries", () => {
  assert.throws(() => verifyTargets(p,log + "test identity ... FAILED\n",exes,"/build"));
  assert.throws(() => verifyTargets(p,log + "error: test failed\n",exes,"/build"));
  assert.throws(() => verifyTargets(p,log,exes,"/other"));
});

import { verifyExecution } from "../lib/daemon-comparison-source.mjs";
test("execution has a successful exit and belongs to the selected source", () => {
  const receipt = { sha:p.sha,tree:p.tree,exit:0,workspace:"/test",target:"/build",
    binaries_sha256: createHash("sha256").update("recorded").digest("hex") };
  const m = { workspace_root:"/test",target_directory:"/build",
    packages:[{name:"coven-cli",manifest_path:"/test/crates/coven-cli/Cargo.toml"}] };
  verifyExecution(p,receipt,m,"recorded");
  for (const bad of [{sha:"other"},{tree:"other"},{exit:101},{workspace:"/wrong"},{target:"/other"}]) {
    assert.throws(() => verifyExecution(p,{...receipt,...bad},m,"recorded"),/execution/);
  }
});

test("swapping both binary files and checksums contradicts the execution receipt", () => {
  const m = { workspace_root:"/test",target_directory:"/build",
    packages:[{name:"coven-cli",manifest_path:"/test/crates/coven-cli/Cargo.toml"}] };
  const receipt = { sha:p.sha,tree:p.tree,exit:0,workspace:"/test",target:"/build",
    binaries_sha256: createHash("sha256").update("recorded").digest("hex") };
  verifyExecution(p,receipt,m,"recorded");
  assert.throws(() => verifyExecution(p,receipt,m,"other"),/execution/);
});
