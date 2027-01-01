// The command line of compare-daemon-recovery.mjs. The review of one producer
// (daemon-comparison-source.test.mjs) and the comparison rules
// (daemon-transitions.test.mjs) have their own tests, and a real run needs two
// retained evidence archives. Here an unchanged copy of the script runs beside
// stand-ins for those two modules, so only its own behavior is under test.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../compare-daemon-recovery.mjs", import.meta.url));
const left = ["left-coven", "left-evidence", "left-digest"];
const right = ["right-coven", "right-evidence", "right-digest"];

const reviewStandIn = `export function reviewSource(...args) {
  if (args[1] === "refused-coven") throw new Error("dirty or unexpected producer tree");
  return { p: { producer: args[1] }, results: ["results of " + args[1]], evidence: { args } };
}
`;
const compareStandIn = `export function compare(...args) {
  const unexpected = JSON.parse(process.env.UNEXPECTED);
  return { status: unexpected.length ? "review-required" : "matches-reviewed-behavior", unexpected, compared: args };
}
`;

function run(t, args, unexpected = []) {
  const directory = mkdtempSync(join(tmpdir(), "compare-daemon-recovery-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  mkdirSync(join(directory, "lib"));
  copyFileSync(script, join(directory, "compare.mjs"));
  writeFileSync(join(directory, "lib/daemon-comparison-source.mjs"), reviewStandIn);
  writeFileSync(join(directory, "lib/daemon-transitions.mjs"), compareStandIn);
  return spawnSync(process.execPath, [join(directory, "compare.mjs"), ...args], {
    encoding: "utf8", env: { ...process.env, UNEXPECTED: JSON.stringify(unexpected) },
  });
}

function unclassified(result, message) {
  assert.equal(result.status, 2, result.stderr);
  assert.equal(result.stdout, "", "an unclassified run prints no report");
  const { status, error, ...rest } = JSON.parse(result.stderr);
  assert.equal(status, "unclassified");
  assert.match(error, message);
  assert.deepEqual(rest, {});
}

test("a matching comparison reports both sides in order and exits 0", t => {
  const result = run(t, ["linux", ...left, ...right]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  const { limits, ...report } = JSON.parse(result.stdout);
  assert.match(limits, /Missing evidence proves no outcome/);
  assert.deepEqual(report, {
    schema_version: "opencoven.threads-recovery-comparison/v1",
    platform: "linux",
    left: { args: ["linux", ...left] },
    right: { args: ["linux", ...right] },
    status: "matches-reviewed-behavior",
    unexpected: [],
    compared: [{ producer: "left-coven" }, ["results of left-coven"],
      { producer: "right-coven" }, ["results of right-coven"]],
  });
});

test("an unexpected difference still prints the report but exits 1", t => {
  const unexpected = [{ scenario: "synthetic" }];
  const result = run(t, ["linux", ...left, ...right], unexpected);
  assert.equal(result.status, 1, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, "review-required");
  assert.deepEqual(report.unexpected, unexpected);
});

test("a wrong number of arguments is a usage error, not a comparison", t => {
  for (const args of [[], ["linux"], ["linux", ...left], ["linux", ...left, ...right.slice(1)],
    ["linux", ...left, ...right, "extra"]]) {
    unclassified(run(t, args), /^usage: PLATFORM LEFT_COVEN LEFT_EVIDENCE LEFT_SHA256 RIGHT_COVEN/);
  }
});

test("a side that cannot be reviewed leaves the run unclassified", t => {
  const refused = ["refused-coven", "evidence", "digest"];
  for (const args of [["linux", ...refused, ...right], ["linux", ...left, ...refused]]) {
    unclassified(run(t, args), /^dirty or unexpected producer tree$/);
  }
});

test("the script works with its real modules and refuses an unreadable checkout", t => {
  const empty = mkdtempSync(join(tmpdir(), "compare-daemon-recovery-"));
  t.after(() => rmSync(empty, { recursive: true, force: true }));
  const side = [empty, empty, "0".repeat(64)];
  const env = { ...process.env, GIT_CEILING_DIRECTORIES: tmpdir() };
  // An inherited GIT_DIR, as in a Git hook, would supply another repository.
  for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY"]) {
    delete env[name];
  }
  const result = spawnSync(process.execPath, [script, "linux", ...side, ...side], { encoding: "utf8", env });
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  // Git writes its own message to stderr before the script reports the failure.
  const report = JSON.parse(result.stderr.trimEnd().split("\n").at(-1));
  assert.equal(report.status, "unclassified");
  // The real review ran and could not read the checkout; nothing else failed.
  assert.match(report.error, /rev-parse HEAD/);
});
