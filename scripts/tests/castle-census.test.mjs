import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../castle-census.py", import.meta.url));
const root = "crates/coven-cli/src/";
// Ignore the developer's Git configuration, such as commit signing.
const env = {
  ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "test", GIT_AUTHOR_EMAIL: "test@example.invalid",
  GIT_COMMITTER_NAME: "test", GIT_COMMITTER_EMAIL: "test@example.invalid",
};

// An inherited GIT_DIR, as in a Git hook, overrides `git -C` and would send the
// synthetic commit to the developer's own repository.
for (const name of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY"]) {
  delete env[name];
}

const api = [
  "fn route() {",
  "    match (method, route.as_ref()) {",
  '        ("GET", "/health") => health(),',
  '        (_, path) if path.starts_with("/host/") => {',
  "            coven_host::dispatch(path)",
  "        }",
  '        ("POST", "/close")',
  "            if ready => {",
  '            db.execute("INSERT INTO ward_audit VALUES (1)")',
  "        }",
  "        _ => not_found(),",
  "    }",
  "}",
  "",
].join("\n");

const sources = {
  [root + "api.rs"]: api,
  [root + "api/audit.rs"]: '// INSERT INTO ward_audit\n// INSERT INTO ward_audit\n',
  [root + "api/deep/audit.rs"]: "// INSERT INTO ward_audit\n",
  [root + "gate.rs"]: "fn a() {}\nuse crate::ward::Gate;\n",
  [root + "plain.rs"]: "fn nothing() {}\n",
  "crates/other/src/lib.rs": "use crate::ward::Gate;\n",
};

// A Coven-shaped repository with one commit, removed when the test ends.
function repository(t, files) {
  const path = mkdtempSync(join(tmpdir(), "castle-census-"));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-C", path, ...args], { env, encoding: "utf8" }).trim();
  git("init", "-q");
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(path, name)), { recursive: true });
    writeFileSync(join(path, name), content);
  }
  git("add", "-A");
  git("commit", "-q", "-m", "synthetic");
  return { path, git, commit: git("rev-parse", "HEAD") };
}

const run = (...args) => spawnSync("python3", ["-I", "-B", script, ...args], { env, encoding: "utf8" });

function refuses(result, message) {
  assert.notEqual(result.status, 0);
  assert.equal(result.stdout, "", "a refused census prints no inventory");
  assert.match(result.stderr, message);
}

test("the census lists the committed files, their leads and every dispatch arm", t => {
  const { path, git, commit } = repository(t, sources);
  // Neither an edited nor an untracked file is part of the commit.
  writeFileSync(join(path, root + "plain.rs"), "use crate::ward::Gate;\n");
  writeFileSync(join(path, root + "untracked.rs"), "use crate::ward::Gate;\n");

  const result = run(path, commit);
  assert.equal(result.status, 0, result.stderr);
  const census = JSON.parse(result.stdout);
  assert.equal(census.commit, commit);
  assert.equal(census.tree, git("rev-parse", "HEAD^{tree}"));
  assert.deepEqual(census.dispatch, [
    { line: 3, end: 3, header: '("GET", "/health")' },
    { line: 4, end: 6, header: '(_, path) if path.starts_with("/host/")' },
    { line: 7, end: 10, header: '("POST", "/close") if ready' },
    { line: 11, end: 11, header: "_" },
  ]);
  assert.deepEqual(census.files, Object.fromEntries([
    ["api.rs", [], [4, 5], [9], [9]],
    ["api/audit.rs", [], [], [], [1, 2]],
    ["api/deep/audit.rs", [], [], [], [1]],
    ["gate.rs", [2], [], [], []],
    ["plain.rs", [], [], [], []],
  ].map(([name, authority, castle, mutation, audit_insert]) =>
    [name, { blob: git("rev-parse", "HEAD:" + root + name), authority, castle, mutation, audit_insert }])));
  // Group totals count files, audit totals count lines, and the API total
  // covers api.rs and its direct children only.
  assert.deepEqual(census.binary_files, {});
  assert.deepEqual(census.summary, {
    authority: 1, castle: 1, mutation: 1, audit_lines: 4, api_audit_lines: 3,
    files: 5, binary_files: 0, binary_extensions: {}, headers: 3, default: 1,
  });
});

test("the census refuses a name that is not a full commit ID", t => {
  const { path, commit } = repository(t, sources);
  assert.equal(run(path, commit).status, 0);
  for (const name of ["HEAD", commit.slice(0, 12), commit + "0", commit.toUpperCase().replace(/^./, "A")]) {
    refuses(run(path, name), /Provide a full commit ID/);
  }
  refuses(run(path, "0".repeat(40)), /CalledProcessError/);
});

test("the census refuses dispatch code that it cannot read completely", t => {
  for (const [change, message] of [
    [text => text.replace("        _ => not_found(),\n", ""), /Recheck default arm/],
    [text => text.replace("        _ => not_found(),", "        _ => one(),\n        _ => two(),"), /Recheck default arm/],
    [text => text.replace('"/host/"', '"/castle/"'), /Review Castle dispatch routing/],
    [text => text.replace('("GET", "/health")', '("GET", "/host/")'), /Review Castle dispatch routing/],
    [text => text.replace('("GET", "/health") => health(),', '("GET", "/health")'), /Unrecognized dispatch arm at 3/],
    [text => text.replace("match (method, route.as_ref())", "match route"), /not enough values to unpack/],
  ]) {
    const changed = change(api);
    assert.notEqual(changed, api);
    const { path, commit } = repository(t, { ...sources, [root + "api.rs"]: changed });
    refuses(run(path, commit), message);
  }
});

test("the census refuses a tracked file that the archive leaves out", t => {
  const { path, commit } = repository(t, {
    ...sources, ".gitattributes": root + "gate.rs export-ignore\n",
  });
  refuses(run(path, commit), /Archive omitted tracked files/);
});

test("the census accounts for binary PNG, .dots, and extensionless blobs deterministically", t => {
  const pngWithIhdr = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);
  const pngMagicOnly = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const dotsWithNul = Buffer.from("DOTS\x00\x01\x02", "latin1");
  const dotsNonUtf8 = Buffer.from([0xfe, 0xed, 0xfa, 0xce]);
  const rawBlob = Buffer.from([0xff, 0x00, 0xfe]);

  const { path, git, commit } = repository(t, {
    ...sources,
    [root + "assets/sprite.png"]: pngWithIhdr,
    [root + "assets/BANNER.PNG"]: pngMagicOnly,
    [root + "api/frame.dots"]: dotsWithNul,
    [root + "assets/alt.dots"]: dotsNonUtf8,
    [root + "assets/rawblob"]: rawBlob,
    // Valid UTF-8 text with a binary extension must still be scanned as text, not skipped.
    [root + "assets/text-disguised.png"]: "use crate::ward::Gate;\n",
  });

  const first = run(path, commit);
  const second = run(path, commit);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(second.status, 0, second.stderr);
  assert.equal(first.stdout, second.stdout, "census output must be byte-for-byte deterministic");

  const census = JSON.parse(first.stdout);
  assert.deepEqual(Object.keys(census.binary_files), [
    "api/frame.dots",
    "assets/BANNER.PNG",
    "assets/alt.dots",
    "assets/rawblob",
    "assets/sprite.png",
  ]);
  assert.deepEqual(census.binary_files, {
    "api/frame.dots": {
      blob: git("rev-parse", "HEAD:" + root + "api/frame.dots"),
      bytes: dotsWithNul.length,
      extension: ".dots",
      reason: "nul_byte",
    },
    "assets/BANNER.PNG": {
      blob: git("rev-parse", "HEAD:" + root + "assets/BANNER.PNG"),
      bytes: pngMagicOnly.length,
      extension: ".png",
      reason: "invalid_utf8",
    },
    "assets/alt.dots": {
      blob: git("rev-parse", "HEAD:" + root + "assets/alt.dots"),
      bytes: dotsNonUtf8.length,
      extension: ".dots",
      reason: "invalid_utf8",
    },
    "assets/rawblob": {
      blob: git("rev-parse", "HEAD:" + root + "assets/rawblob"),
      bytes: rawBlob.length,
      extension: "(none)",
      reason: "nul_byte+invalid_utf8",
    },
    "assets/sprite.png": {
      blob: git("rev-parse", "HEAD:" + root + "assets/sprite.png"),
      bytes: pngWithIhdr.length,
      extension: ".png",
      reason: "nul_byte+invalid_utf8",
    },
  });
  assert.deepEqual(census.files["assets/text-disguised.png"], {
    blob: git("rev-parse", "HEAD:" + root + "assets/text-disguised.png"),
    authority: [1],
    castle: [],
    mutation: [],
    audit_insert: [],
  });
  assert.deepEqual(census.summary, {
    authority: 2, castle: 1, mutation: 1, audit_lines: 4, api_audit_lines: 3,
    files: 6, binary_files: 5,
    binary_extensions: { "(none)": 1, ".dots": 2, ".png": 2 },
    headers: 3, default: 1,
  });
  assert.deepEqual(Object.keys(census.summary.binary_extensions), ["(none)", ".dots", ".png"]);
});

test("the census refuses binary or non-UTF-8 Rust source files", t => {
  const cases = [
    [
      "evil.rs",
      Buffer.from("// \x00\nuse crate::ward::Gate;\n", "latin1"),
      /Rust source file is not valid UTF-8 text \(nul_byte\): evil\.rs/,
    ],
    [
      "nested/EVIL.RS",
      Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("\nuse crate::ward::Gate;\n")]),
      /Rust source file is not valid UTF-8 text \(invalid_utf8\): nested\/EVIL\.RS/,
    ],
    [
      "api.rs",
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
      /Rust source file is not valid UTF-8 text \(nul_byte\+invalid_utf8\): api\.rs/,
    ],
  ];
  for (const [name, content, message] of cases) {
    const { path, commit } = repository(t, { ...sources, [root + name]: content });
    refuses(run(path, commit), message);
  }
});

test("the census fails closed on missing api.rs, omitted binary blobs, or invalid repo", t => {
  const withoutApi = { ...sources };
  delete withoutApi[root + "api.rs"];
  const noApiRepo = repository(t, withoutApi);
  refuses(run(noApiRepo.path, noApiRepo.commit), /Missing crates\/coven-cli\/src\/api\.rs/);

  const ignoredBinaryRepo = repository(t, {
    ...sources,
    [root + "assets/sprite.png"]: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ".gitattributes": root + "assets/sprite.png export-ignore\n",
  });
  refuses(run(ignoredBinaryRepo.path, ignoredBinaryRepo.commit), /Archive omitted tracked files/);

  refuses(run(join(noApiRepo.path, "does-not-exist"), noApiRepo.commit), /CalledProcessError/);
});
