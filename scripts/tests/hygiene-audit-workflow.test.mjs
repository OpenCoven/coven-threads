import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// The weekly hygiene audit (#140) must stay pinned and strictly read-only.
// scripts/check-ci-pins.mjs requires a Rust toolchain action, which this
// Node-only workflow does not need, so its pins are checked here instead.

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const workflow = read(".github/workflows/hygiene-audit.yml");
const code = workflow.split("\n").filter((line) => !line.trimStart().startsWith("#")).join("\n");

test("every action is pinned to a full commit SHA", () => {
  const uses = [...code.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)].map((match) => match[1]);
  assert.ok(uses.length >= 3);
  for (const reference of uses) assert.match(reference, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/, reference);
});

test("Node is the repository's pinned version", () => {
  const versions = [...code.matchAll(/node-version:\s*(\S+)/g)].map((match) => match[1]);
  assert.deepEqual(versions, [read(".node-version").trim()]);
});

test("permissions are read-only and the job cannot delete or push", () => {
  const permissions = code.slice(code.indexOf("\npermissions:"), code.indexOf("\nconcurrency:"));
  assert.match(permissions, /contents: read/);
  assert.match(permissions, /pull-requests: read/);
  assert.doesNotMatch(code, /:\s*write\b/);
  assert.match(code, /persist-credentials: false/);
  assert.doesNotMatch(code, /git\s+push|--delete|branch\s+-[dD]\b|worktree\s+(?:remove|prune)|gh\s+api\s+-X\s+(?:DELETE|PATCH|POST|PUT)/);
  assert.match(code, /node scripts\/worktree-audit\.mjs --github/);
});
