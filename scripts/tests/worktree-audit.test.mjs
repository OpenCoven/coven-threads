import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  audit,
  classify,
  countStatusEntries,
  formatReport,
  parseArguments,
  parseWorktreePorcelain,
} from "../worktree-audit.mjs";

const NOW = 1_800_000_000;
const DAY = 86400;

// Isolate fixture commits from the developer's git configuration (signing,
// hooks, default branch) so the scenario is the same on every machine.
const ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Fixture",
  GIT_AUTHOR_EMAIL: "fixture@example.invalid",
  GIT_COMMITTER_NAME: "Fixture",
  GIT_COMMITTER_EMAIL: "fixture@example.invalid",
};

function git(cwd, args, { at = NOW - 30 * DAY } = {}) {
  const date = `@${at} +0000`;
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: { ...ENV, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } });
  assert.equal(result.status, 0, `git ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trim();
}

function commit(cwd, file, content, options) {
  writeFileSync(join(cwd, file), content);
  git(cwd, ["add", file], options);
  git(cwd, ["commit", "-q", "-m", `${file}: ${content.trim().slice(0, 20)}`], options);
  return git(cwd, ["rev-parse", "HEAD"]);
}

function fixture(t) {
  const sandbox = mkdtempSync(join(tmpdir(), "worktree-audit-"));
  t.after(() => rmSync(sandbox, { recursive: true, force: true }));
  const repo = join(sandbox, "repo");
  mkdirSync(repo);
  git(repo, ["init", "-q", "-b", "main"]);
  commit(repo, "base.txt", "base\n", { at: NOW - 90 * DAY });

  const branch = (name, from = "main") => git(repo, ["branch", name, from]);
  const onBranch = (name, body) => {
    git(repo, ["switch", "-q", name]);
    body();
    git(repo, ["switch", "-q", "main"]);
  };

  // Fast-forward merge: the tip is an ancestor of main.
  branch("ff");
  onBranch("ff", () => commit(repo, "ff.txt", "ff\n"));
  git(repo, ["merge", "-q", "--ff-only", "ff"]);

  // Rebase/cherry-pick merge: a patch-identical commit lands on main.
  branch("rebased");
  let picked;
  onBranch("rebased", () => { picked = commit(repo, "rebased.txt", "rebased\n"); });
  git(repo, ["cherry-pick", picked], { at: NOW - 20 * DAY });

  // Squash merge: two commits collapse into one on main.
  branch("squashed");
  onBranch("squashed", () => {
    commit(repo, "squash.txt", "one\n");
    commit(repo, "squash.txt", "one\ntwo\n");
  });
  git(repo, ["merge", "-q", "--squash", "squashed"]);
  git(repo, ["commit", "-q", "-m", "squash merge"]);

  // Unmerged work, old and recent.
  branch("old");
  onBranch("old", () => commit(repo, "old.txt", "old\n", { at: NOW - 60 * DAY }));
  branch("fresh");
  onBranch("fresh", () => commit(repo, "fresh.txt", "fresh\n", { at: NOW - 2 * DAY }));
  branch("pr-merged");
  onBranch("pr-merged", () => commit(repo, "pr.txt", "pr\n", { at: NOW - 40 * DAY }));

  // Worktrees on merged branches: clean, dirty, locked, outside, missing.
  for (const name of ["clean", "dirty", "locked", "gone"]) {
    branch(name);
    git(repo, ["worktree", "add", "-q", join(repo, ".worktrees", name), name]);
  }
  writeFileSync(join(repo, ".worktrees", "dirty", "scratch.txt"), "uncommitted\n");
  git(repo, ["worktree", "lock", "--reason", "another session", join(repo, ".worktrees", "locked")]);
  rmSync(join(repo, ".worktrees", "gone"), { recursive: true, force: true });
  branch("outside");
  git(repo, ["worktree", "add", "-q", join(sandbox, "elsewhere"), "outside"]);

  return { sandbox, repo, tip: (name) => git(repo, ["rev-parse", name]) };
}

const byName = (report, kind, name) => report.branches.find((row) => row.kind === kind && row.name === name);
const byPath = (report, suffix) => report.worktrees.find((row) => row.path.endsWith(suffix));

test("classifies every merge shape and worktree protection against a local base", (t) => {
  const { repo } = fixture(t);
  const report = audit({ cwd: repo, base: "main", now: NOW, staleDays: 14 });

  const local = (name) => byName(report, "branch", name);
  assert.equal(local("main").class, "primary");
  assert.deepEqual([local("ff").class, local("ff").merged], ["merged-safe-to-remove", "ancestor"]);
  assert.deepEqual([local("rebased").class, local("rebased").merged], ["merged-safe-to-remove", "patch-equivalent"]);
  assert.deepEqual([local("squashed").class, local("squashed").merged], ["merged-safe-to-remove", "squash-equivalent"]);
  assert.equal(local("old").class, "unmerged-needs-owner");
  assert.equal(local("fresh").class, "active");

  // -d suffices only for ancestry; git cannot see squash or rebase merges.
  assert.deepEqual(local("ff").commands, ["git branch -d ff"]);
  assert.deepEqual(local("squashed").commands, ["git branch -D squashed"]);
  assert.deepEqual(local("rebased").commands, ["git branch -D rebased"]);
  assert.deepEqual(local("old").commands, []);

  assert.equal(report.worktrees[0].class, "primary");
  const clean = byPath(report, "/.worktrees/clean");
  assert.equal(clean.class, "merged-safe-to-remove");
  assert.match(clean.commands[0], /^git worktree remove .*\.worktrees\/clean$/);
  assert.equal(clean.commands[1], "git branch -d clean");
  assert.equal(local("clean").class, "merged-safe-to-remove");
  assert.deepEqual(local("clean").commands, [], "a checked-out branch is removed through its worktree row");
  assert.match(local("clean").reason, /remove its worktree first/);

  assert.equal(byPath(report, "/.worktrees/dirty").class, "dirty-needs-owner");
  assert.equal(byPath(report, "/.worktrees/dirty").dirty, 1);
  assert.equal(local("dirty").class, "dirty-needs-owner", "a dirty worktree protects its merged branch");
  assert.equal(byPath(report, "/.worktrees/locked").class, "locked-foreign");
  assert.match(byPath(report, "/.worktrees/locked").reason, /another session/);
  assert.equal(local("locked").class, "locked-foreign");
  assert.equal(byPath(report, "/.worktrees/gone").class, "prunable");
  assert.equal(byPath(report, "/elsewhere").class, "outside-repo-foreign");
  assert.equal(local("outside").class, "outside-repo-foreign");

  for (const row of [...report.worktrees, ...report.branches]) {
    if (row.class !== "merged-safe-to-remove") assert.deepEqual(row.commands, [], `${row.kind} ${row.name ?? row.path}`);
  }
});

test("the audit writes no ref, object, or worktree state", (t) => {
  const { repo } = fixture(t);
  const snapshot = () => [
    git(repo, ["for-each-ref", "--format=%(refname) %(objectname)"]),
    git(repo, ["count-objects", "-v"]),
    git(repo, ["worktree", "list", "--porcelain"]),
    git(repo, ["status", "--porcelain"]),
  ];
  const before = snapshot();
  audit({ cwd: repo, base: "main", now: NOW });
  assert.deepEqual(snapshot(), before);
});

test("pull-request state refines the classification", (t) => {
  const { repo, tip } = fixture(t);
  const pulls = [
    { number: 7, state: "closed", merged: true, ref: "pr-merged", headSha: tip("pr-merged"), updated: "2026-01-02" },
    { number: 8, state: "closed", merged: false, ref: "old", headSha: tip("old"), updated: "2026-01-02" },
    { number: 9, state: "open", merged: false, ref: "ff", headSha: tip("ff"), updated: "2026-01-03" },
    { number: 6, state: "closed", merged: true, ref: "ff", headSha: tip("ff"), updated: "2026-01-01" },
    { number: 5, state: "closed", merged: true, ref: "fresh", headSha: "0".repeat(40), updated: "2026-01-01" },
  ];
  const report = audit({ cwd: repo, base: "main", now: NOW, pulls });
  const local = (name) => byName(report, "branch", name);
  assert.equal(local("pr-merged").class, "merged-safe-to-remove");
  assert.match(local("pr-merged").reason, /PR #7 merged with this exact head/);
  assert.equal(local("old").class, "unmerged-needs-owner");
  assert.match(local("old").reason, /PR #8 closed/);
  assert.equal(local("ff").class, "active", "an open pull request outranks an older merged one");
  assert.equal(local("fresh").class, "unmerged-needs-owner", "a merged PR with a different head does not cover new commits");
});

test("remote-tracking branches get push-delete suggestions", (t) => {
  const { sandbox, repo } = fixture(t);
  const remote = join(sandbox, "remote.git");
  git(sandbox, ["init", "-q", "--bare", remote]);
  git(repo, ["remote", "add", "origin", remote]);
  git(repo, ["push", "-q", "origin", "main", "squashed", "old"]);
  git(repo, ["fetch", "-q", "origin"]);
  const report = audit({ cwd: repo, base: "origin/main", now: NOW });
  const remoteRow = (name) => byName(report, "remote-branch", name);
  assert.equal(remoteRow("main").class, "primary");
  assert.deepEqual(remoteRow("squashed").commands, ["git push origin --delete squashed"]);
  assert.equal(remoteRow("old").class, "unmerged-needs-owner");
  assert.equal(byName(report, "branch", "main").class, "primary");
  const text = formatReport(report, { root: repo });
  assert.match(text, /Remote branches\n/);
  assert.match(text, /\$ git push origin --delete squashed/);
  assert.match(text, /\.worktrees\/clean \[clean\]/, "paths inside the repository print relative");
  assert.match(text, /This report changes nothing/);
});

test("a missing base fails clearly", (t) => {
  const { repo } = fixture(t);
  assert.throws(() => audit({ cwd: repo, base: "origin/nope", now: NOW }), /base revision not found: origin\/nope/);
});

test("porcelain parsing keeps lock and prune reasons", () => {
  const text = [
    "worktree /r", "HEAD aaa", "branch refs/heads/main", "",
    "worktree /r/.worktrees/x", "HEAD bbb", "detached", "locked", "",
    "worktree /r/.worktrees/y", "HEAD ccc", "branch refs/heads/y", "locked held by echo", "prunable gitdir file points to non-existent location", "",
  ].join("\0");
  const rows = parseWorktreePorcelain(text);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].branch, "main");
  assert.deepEqual([rows[1].detached, rows[1].locked], [true, ""]);
  assert.deepEqual([rows[2].locked, rows[2].prunable], ["held by echo", "gitdir file points to non-existent location"]);
  assert.throws(() => parseWorktreePorcelain("HEAD aaa\0"), /before a worktree line/);
});

test("status counting treats a rename as one entry", () => {
  assert.equal(countStatusEntries(""), 0);
  assert.equal(countStatusEntries("R  new.txt\0old.txt\0?? a.txt\0 M b.txt\0"), 3);
});

test("classification precedence protects work before anything is called safe", () => {
  const merged = { merged: "ancestor", ageDays: 400, head: "h", locked: null, prunable: null, dirty: 0 };
  assert.equal(classify({ ...merged, outsideRepo: true, dirty: 3 }, { staleDays: 14 }).class, "outside-repo-foreign");
  assert.equal(classify({ ...merged, locked: "" }, { staleDays: 14 }).class, "locked-foreign");
  assert.equal(classify({ ...merged, dirty: 2 }, { staleDays: 14 }).class, "dirty-needs-owner");
  assert.equal(classify({ ...merged, pr: { state: "open", number: 1 } }, { staleDays: 14 }).class, "active");
  assert.equal(classify(merged, { staleDays: 14 }).class, "merged-safe-to-remove");
  assert.equal(classify({ ...merged, merged: null, ageDays: 14 }, { staleDays: 14 }).class, "active");
  assert.equal(classify({ ...merged, merged: null, ageDays: 15 }, { staleDays: 14 }).class, "unmerged-needs-owner");
});

test("arguments are validated", () => {
  assert.deepEqual(parseArguments([]), { base: "origin/main", staleDays: 14, json: false, github: false });
  assert.equal(parseArguments(["--base", "main", "--stale-days", "3", "--json"]).staleDays, 3);
  assert.throws(() => parseArguments(["--stale-days", "-1"]), /non-negative/);
  assert.throws(() => parseArguments(["--delete"]), /unknown argument/);
});
