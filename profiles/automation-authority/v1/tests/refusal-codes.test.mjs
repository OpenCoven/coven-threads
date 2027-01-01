// Every refusal code the validator can raise is asserted by a vector or a
// test. A new refusal without one fails here. The short list below holds codes
// that no input reaches, because an earlier check always refuses first; they
// stay in the validator as a second layer.

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const TESTS = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(TESTS, "..");

const UNREACHABLE = {
  decision_binding_mismatch: "decision_semantic_mismatch compares the whole decision first",
  decision_expired: "a decision ends with its request, so request_expired comes first",
  decision_request_mismatch: "decision_semantic_mismatch compares the whole decision first",
  dispatch_runtime_capability_missing: "evaluation refuses with runtime_capability_missing first",
  dispatch_runtime_downgrade: "runtime capabilities must already equal the request's",
  runtime_capability_unknown: "request validation refuses with capability_unknown first",
};

function raisedCodes(source) {
  const codes = new Set();
  for (const [, call] of source.matchAll(/\b(?:fail|exact|assertBinding)\(([^;]*?);/g)) {
    for (const [, code] of call.matchAll(/"([a-z0-9]+(?:_[a-z0-9]+)+)"/g)) codes.add(code);
  }
  return codes;
}

test("every refusal code is asserted by a vector or a test, or listed as unreachable", () => {
  const raised = raisedCodes(readFileSync(resolve(ROOT, "validator.mjs"), "utf8"));
  assert.ok(raised.size > 100, `found only ${raised.size} codes`);

  const manifest = JSON.parse(readFileSync(resolve(ROOT, "manifest.json"), "utf8"));
  const asserted = new Set(manifest.vectors.map((vector) => vector.expected.error_code));
  const self = "refusal-codes.test.mjs";
  for (const name of readdirSync(TESTS).filter((f) => f.endsWith(".test.mjs") && f !== self)) {
    const text = readFileSync(resolve(TESTS, name), "utf8");
    for (const [, code] of text.matchAll(/"([a-z0-9]+(?:_[a-z0-9]+)+)"/g)) asserted.add(code);
  }

  const missing = [...raised].filter((code) => !asserted.has(code)).sort();
  assert.deepEqual(missing, Object.keys(UNREACHABLE));
});
