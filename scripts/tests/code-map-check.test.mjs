import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { checkCodeMap, listedPaths, protectedPaths } from "../code-map-check.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

test("the repository code map lists every module, test, example, script and protected path", () => {
  assert.deepEqual(checkCodeMap(ROOT), []);
});

test("listed paths are code spans under repository roots", () => {
  const paths = listedPaths("`scripts/a.mjs` and `crates/x/src/lib.rs`, not `cargo test --lib` or `Weave` or `/abs/path`");
  assert.deepEqual([...paths].sort(), ["crates/x/src/lib.rs", "scripts/a.mjs"]);
});

test("protected paths come from the manifest list only", () => {
  const manifest = "risk:\n  protected_paths:\n    - specs/**\n    - \"agent/manifest.yaml\"\n  generated_paths: []\n";
  assert.deepEqual(protectedPaths(manifest), ["specs/**", "agent/manifest.yaml"]);
  assert.throws(() => protectedPaths("risk: {}\n"), /no protected_paths/);
});

test("a fixture repository reports each kind of drift", (t) => {
  const root = mkdtempSync(join(tmpdir(), "code-map-check-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (path, text = "") => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  write("crates/core/src/lib.rs");
  write("crates/core/src/new_module.rs");
  write("crates/core/tests/suite.rs");
  write("scripts/listed.mjs");
  write("scripts/unlisted.mjs");
  write("scripts/tests/listed.test.mjs");
  write("specs/A.md");
  write("agent/manifest.yaml", "risk:\n  protected_paths:\n    - specs/**\n    - e2e/**\n    - crates/core/src/lib.rs\n");
  write("docs/agent/code-map.md", [
    "`crates/core/src/lib.rs` `crates/core/tests/suite.rs` `scripts/listed.mjs`",
    "`scripts/removed.mjs` `specs/**` `profiles/v1/*.json`",
  ].join("\n"));
  const files = ["crates/core/src/lib.rs", "crates/core/src/new_module.rs", "crates/core/tests/suite.rs",
    "scripts/listed.mjs", "scripts/unlisted.mjs", "scripts/tests/listed.test.mjs", "specs/A.md"];

  assert.deepEqual(checkCodeMap(root, files).sort(), [
    "agent/manifest.yaml: protected path e2e/** does not exist",
    "docs/agent/code-map.md: does not list crates/core/src/new_module.rs",
    "docs/agent/code-map.md: does not list protected path e2e/**",
    "docs/agent/code-map.md: does not list scripts/unlisted.mjs",
    "docs/agent/code-map.md: lists profiles/v1/*.json, which does not exist",
    "docs/agent/code-map.md: lists scripts/removed.mjs, which does not exist",
  ]);
});
