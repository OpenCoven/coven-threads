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
  assert.deepEqual(census.summary, {
    authority: 1, castle: 1, mutation: 1, audit_lines: 4, api_audit_lines: 3,
    files: 5, headers: 3, default: 1,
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
