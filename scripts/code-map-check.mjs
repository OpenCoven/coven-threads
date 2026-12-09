#!/usr/bin/env node
// Keeps docs/agent/code-map.md honest. Fails when:
//   - a tracked Rust source, test or example, a top-level script, an e2e
//     file, or a docs tool (docs/**/*.mjs, docs/**/*.sh) is missing from the
//     map;
//   - the map names a repository path that does not exist;
//   - an agent/manifest.yaml protected path is missing from the map or from
//     the repository.
// Paths count as listed when they appear in a code span, e.g. `scripts/x.mjs`.
// Dependency-free and offline.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const MAP = "docs/agent/code-map.md";

export const REQUIRED = [
  /^crates\/[^/]+\/src\/.+\.rs$/,
  /^crates\/[^/]+\/tests\/.+\.rs$/,
  /^crates\/[^/]+\/examples\/[^/]+\.rs$/,
  /^scripts\/[^/]+$/,
  /^e2e\/[^/]+$/,
  /^docs\/.+\.(?:mjs|sh)$/,
];

const ROOTS = ["crates/", "scripts/", "profiles/", "e2e/", "specs/", "docs/", "website/", "slides/", "rfcs/", ".github/", "agent/"];

export function listedPaths(markdown) {
  const paths = new Set();
  for (const match of markdown.matchAll(/`([^`\n]+)`/g)) {
    const span = match[1].trim();
    if (/\s/.test(span) || !ROOTS.some((root) => span.startsWith(root))) continue;
    paths.add(span);
  }
  return paths;
}

export function protectedPaths(manifest) {
  const lines = manifest.split("\n");
  const start = lines.findIndex((line) => /^\s*protected_paths:\s*$/.test(line));
  if (start === -1) throw new Error("agent/manifest.yaml has no protected_paths");
  const indent = lines[start].match(/^\s*/)[0].length;
  const paths = [];
  for (const line of lines.slice(start + 1)) {
    if (!line.trim()) continue;
    const item = line.match(/^(\s*)-\s+(.+?)\s*$/);
    if (!item || item[1].length <= indent) break;
    paths.push(item[2].replace(/^["']|["']$/g, ""));
  }
  return paths;
}

// A pattern such as `profiles/automation-authority/**` or `src/*.mmd` exists
// when the directory before its first wildcard does.
function patternExists(root, path) {
  const wildcard = path.search(/[*<]/);
  const concrete = wildcard === -1 ? path : path.slice(0, wildcard);
  return existsSync(join(root, concrete.replace(/\/$/, "") || "."));
}

function tracked(root) {
  const result = spawnSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error("git ls-files failed");
  return result.stdout.split("\0").filter(Boolean);
}

export function checkCodeMap(root, files = tracked(root)) {
  const problems = [];
  const mapPath = join(root, MAP);
  if (!existsSync(mapPath)) return [`${MAP} is missing`];
  const listed = listedPaths(readFileSync(mapPath, "utf8"));

  for (const file of files) {
    if (REQUIRED.some((pattern) => pattern.test(file)) && !listed.has(file)) problems.push(`${MAP}: does not list ${file}`);
  }
  for (const path of listed) {
    if (!patternExists(root, path)) problems.push(`${MAP}: lists ${path}, which does not exist`);
  }
  for (const path of protectedPaths(readFileSync(join(root, "agent/manifest.yaml"), "utf8"))) {
    if (!listed.has(path)) problems.push(`${MAP}: does not list protected path ${path}`);
    if (!patternExists(root, path)) problems.push(`agent/manifest.yaml: protected path ${path} does not exist`);
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const problems = checkCodeMap(root);
  for (const problem of problems) console.error(`code-map-check: ${problem}`);
  console.log(problems.length ? `code-map-check: ${problems.length} problem(s)` : "code-map-check: clean");
  process.exitCode = problems.length ? 1 : 0;
}
