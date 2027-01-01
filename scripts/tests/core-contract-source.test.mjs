// Three promises the core crate makes in its source, which no compiler or unit
// test notices if they are removed: `unsafe` stays forbidden in every crate,
// the Gate-4 statement stays on line one, and the validator does no I/O.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (path) => readFileSync(join(ROOT, path), "utf8");

function section(toml, name) {
  const body = toml.split(`\n[${name}]\n`)[1];
  return body === undefined ? "" : body.split(/^\[/m)[0];
}

const forbidsUnsafe = (toml, name) => /^unsafe_code = "forbid"$/m.test(section(toml, name));

/** Names of I/O modules or crates that production Rust source refers to. */
function ioUses(source) {
  const production = source.split(/^#\[cfg\(test\)\]$/m)[0].replace(/\/\/.*$/gm, "");
  const direct = production.matchAll(/\b(std::(?:fs|net|process|env|os)|rusqlite|tokio)\b/g);
  const grouped = production.matchAll(/\bstd::\{([^;]*)\}/g);
  return [
    ...[...direct].map((match) => match[1]),
    ...[...grouped].flatMap((match) =>
      [...match[1].matchAll(/\b(fs|net|process|env|os)\b/g)].map((name) => `std::${name[1]}`),
    ),
  ];
}

test("every crate forbids unsafe code", () => {
  assert.ok(forbidsUnsafe(read("Cargo.toml"), "workspace.lints.rust"));
  for (const crate of readdirSync(join(ROOT, "crates"))) {
    const toml = read(`crates/${crate}/Cargo.toml`);
    const inherits = /^workspace = true$/m.test(section(toml, "lints"));
    assert.ok(inherits || forbidsUnsafe(toml, "lints.rust"), crate);
  }
});

test("the core crate states the Gate-4 rule on line one", () => {
  const [first] = read("crates/coven-threads-core/src/lib.rs").split("\n");
  assert.match(first, /^\/\/! \*\*Gate 4 fail-closed is a line-one conformance property/);
});

test("the core crate does no I/O outside its tests", () => {
  const source = "crates/coven-threads-core/src";
  const files = readdirSync(join(ROOT, source), { recursive: true }).filter((f) => f.endsWith(".rs"));
  assert.ok(files.length > 20);
  for (const file of files) assert.deepEqual(ioUses(read(`${source}/${file}`)), [], file);
  const dependencies = section(read("crates/coven-threads-core/Cargo.toml"), "dependencies");
  assert.doesNotMatch(dependencies, /^(rusqlite|tokio|reqwest)\b/m);
});

test("the I/O scan sees direct and grouped imports but not comments or tests", () => {
  assert.deepEqual(ioUses("use std::fs;\n"), ["std::fs"]);
  assert.deepEqual(ioUses("use std::{\n    fmt,\n    fs::File,\n};\n"), ["std::fs"]);
  assert.deepEqual(ioUses("// std::fs is the daemon's\nfn f() {}\n#[cfg(test)]\nmod t { use std::fs; }\n"), []);
});
