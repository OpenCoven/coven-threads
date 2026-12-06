#!/usr/bin/env node
// Read-only inventory of this repository's worktrees and branches.
//
// The audit never deletes, prunes, fetches, or writes a ref or an object. It
// reads local git state only, so it runs under network_policy: bootstrap-only.
// `--github` is the one opt-in network read: pull-request state over the
// GitHub REST API through `gh api`. Refresh remote-tracking refs yourself
// (`git fetch --prune origin`) before trusting the remote-branch rows.
//
// Every entry is classified; see docs/contributing/worktrees-and-branches.md.
// The suggested commands are for a maintainer to approve and run. This script
// prints them and never runs them.

import { spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const CLASSES = [
  "primary",
  "outside-repo-foreign",
  "locked-foreign",
  "prunable",
  "dirty-needs-owner",
  "merged-safe-to-remove",
  "active",
  "unmerged-needs-owner",
];

const DAY = 86400;
const PROTECTED_WORKTREE_CLASSES = new Set(["outside-repo-foreign", "locked-foreign", "prunable", "dirty-needs-owner"]);

export function runGit(cwd, args, { allowFailure = false } = {}) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    if (allowFailure) return null;
    throw new Error(`git ${args[0]} failed (${result.status}): ${result.stderr.trim().split("\n")[0]}`);
  }
  return result.stdout;
}

// Parses `git worktree list --porcelain -z`. Records are separated by an empty
// field; attributes are "key value" or a bare key.
export function parseWorktreePorcelain(text) {
  const worktrees = [];
  let current = null;
  for (const field of text.split("\0")) {
    if (field === "") {
      if (current) worktrees.push(current);
      current = null;
      continue;
    }
    const space = field.indexOf(" ");
    const key = space === -1 ? field : field.slice(0, space);
    const value = space === -1 ? null : field.slice(space + 1);
    if (key === "worktree") {
      if (current) worktrees.push(current);
      current = { path: value, head: null, branch: null, detached: false, bare: false, locked: null, prunable: null };
    } else if (!current) {
      throw new Error(`worktree porcelain attribute before a worktree line: ${key}`);
    } else if (key === "HEAD") current.head = value;
    else if (key === "branch") current.branch = value.replace(/^refs\/heads\//, "");
    else if (key === "detached") current.detached = true;
    else if (key === "bare") current.bare = true;
    else if (key === "locked") current.locked = value ?? "";
    else if (key === "prunable") current.prunable = value ?? "";
  }
  if (current) worktrees.push(current);
  return worktrees;
}

function canonical(path) {
  try {
    return realpathSync(path);
  } catch {
    return resolve(path);
  }
}

export function isInside(root, path) {
  const rel = relative(canonical(root), canonical(path));
  return rel === "" || (!rel.startsWith(`..${sep}`) && rel !== ".." && !rel.startsWith(sep));
}

function patchIds(cwd, revisionArgs) {
  const log = runGit(cwd, ["log", "-p", "--no-color", "--no-ext-diff", ...revisionArgs]);
  if (!log.trim()) return new Set();
  const result = spawnSync("git", ["patch-id", "--stable"], { cwd, input: log, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (result.status !== 0) throw new Error("git patch-id failed");
  return new Set(result.stdout.split("\n").filter(Boolean).map((line) => line.split(" ")[0]));
}

function combinedPatchId(cwd, from, to) {
  const diff = runGit(cwd, ["diff", "--no-color", "--no-ext-diff", "--full-index", from, to]);
  if (!diff.trim()) return null;
  // patch-id expects a commit-like header before each patch.
  const input = `commit ${"0".repeat(40)}\n\n${diff}`;
  const result = spawnSync("git", ["patch-id", "--stable"], { cwd, input, encoding: "utf8" });
  if (result.status !== 0) throw new Error("git patch-id failed");
  return result.stdout.split(" ")[0] || null;
}

// How a revision relates to the base. "ancestor": already reachable from base.
// "patch-equivalent": every commit has a patch-identical commit on base (a
// rebase or cherry-pick merge). "squash-equivalent": the branch's combined
// diff from the merge base equals one commit on base (a squash merge).
export function mergeState(cwd, base, revision, baseIdsCache = new Map()) {
  const counts = runGit(cwd, ["rev-list", "--left-right", "--count", `${base}...${revision}`]).trim().split(/\s+/);
  const behind = Number(counts[0]);
  const ahead = Number(counts[1]);
  if (ahead === 0) return { ahead, behind, merged: "ancestor" };

  const cherry = runGit(cwd, ["cherry", base, revision]).split("\n").filter(Boolean);
  if (cherry.length > 0 && cherry.every((line) => line.startsWith("-"))) {
    return { ahead, behind, merged: "patch-equivalent" };
  }

  const mergeBase = runGit(cwd, ["merge-base", base, revision], { allowFailure: true })?.trim();
  if (mergeBase) {
    const squashId = combinedPatchId(cwd, mergeBase, revision);
    if (squashId) {
      const key = `${mergeBase}..${base}`;
      if (!baseIdsCache.has(key)) baseIdsCache.set(key, patchIds(cwd, ["--no-merges", key]));
      if (baseIdsCache.get(key).has(squashId)) return { ahead, behind, merged: "squash-equivalent" };
    }
  }
  return { ahead, behind, merged: null };
}

function commitTime(cwd, revision) {
  return Number(runGit(cwd, ["log", "-1", "--format=%ct", revision]).trim());
}

function dirtyCount(path) {
  const status = runGit(path, ["status", "--porcelain=v1", "-z", "--untracked-files=normal"], { allowFailure: true });
  if (status === null) return null;
  return countStatusEntries(status);
}

// `status --porcelain=v1 -z` writes a rename or copy as two fields (the new
// path, then the original), so count records rather than fields.
export function countStatusEntries(status) {
  const fields = status.split("\0");
  let count = 0;
  for (let index = 0; index < fields.length; index += 1) {
    const field = fields[index];
    if (!field) continue;
    count += 1;
    if (/^[RC]/.test(field) || /^.[RC]/.test(field)) index += 1;
  }
  return count;
}

// One precedence order, shared by worktrees and branches. A row is "safe to
// remove" only when nothing about it can lose work: clean, unlocked, inside
// the repository, and merged into base by ancestry, patch identity, squash
// identity, or (with --github) a merged pull request whose head is this tip.
export function classify(row, { staleDays }) {
  if (row.primary) return { class: "primary", reason: "the main checkout" };
  if (row.isBase) return { class: "primary", reason: "the base branch" };
  if (row.outsideRepo) return { class: "outside-repo-foreign", reason: "worktree lives outside the repository; its owner manages it" };
  if (row.locked !== null && row.locked !== undefined) {
    return { class: "locked-foreign", reason: row.locked ? `locked: ${row.locked}` : "locked by another session" };
  }
  if (row.prunable !== null && row.prunable !== undefined) return { class: "prunable", reason: row.prunable || "worktree directory is missing" };
  if (row.dirty) return { class: "dirty-needs-owner", reason: `${row.dirty} uncommitted path(s)` };
  if (row.pr?.state === "open") return { class: "active", reason: `open PR #${row.pr.number}` };
  if (row.merged) return { class: "merged-safe-to-remove", reason: `merged into base (${row.merged})` };
  if (row.pr?.merged && row.pr.headSha === row.head) {
    return { class: "merged-safe-to-remove", reason: `PR #${row.pr.number} merged with this exact head` };
  }
  if (row.pr?.state === "closed") return { class: "unmerged-needs-owner", reason: `PR #${row.pr.number} closed without merging this head` };
  if (row.ageDays !== null && row.ageDays <= staleDays) return { class: "active", reason: `last commit ${row.ageDays}d ago` };
  return { class: "unmerged-needs-owner", reason: `unmerged; last commit ${row.ageDays}d ago` };
}

function quote(value) {
  return /^[\w./@:+-]+$/.test(value) ? value : `'${value.replaceAll("'", "'\\''")}'`;
}

// Commands a maintainer may approve for a safe row. `-D` is required after a
// squash or rebase merge because git cannot see those as merged.
export function suggestedCommands(row) {
  if (row.class !== "merged-safe-to-remove") return [];
  const commands = [];
  const forceBranch = row.merged !== "ancestor";
  if (row.kind === "worktree") {
    commands.push(`git worktree remove ${quote(row.path)}`);
    if (row.branch) commands.push(`git branch ${forceBranch ? "-D" : "-d"} ${quote(row.branch)}`);
  } else if (row.kind === "branch") {
    commands.push(`git branch ${forceBranch ? "-D" : "-d"} ${quote(row.name)}`);
  } else if (row.kind === "remote-branch") {
    commands.push(`git push ${quote(row.remote)} --delete ${quote(row.name)}`);
  }
  return commands;
}

function remoteSlug(cwd, remote) {
  const url = runGit(cwd, ["remote", "get-url", remote], { allowFailure: true })?.trim();
  const match = url?.match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/);
  return match ? match[1] : null;
}

// Pull requests keyed by head branch, newest first. REST, not GraphQL: the
// GraphQL budget is routinely exhausted on maintainer machines.
export function fetchPullsWithGh(slug) {
  const result = spawnSync("gh", ["api", "--paginate", `repos/${slug}/pulls?state=all&per_page=100`, "--jq",
    ".[] | {number, state, merged: (.merged_at != null), ref: .head.ref, repo: .head.repo.full_name, headSha: .head.sha, updated: .updated_at}"],
  { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`gh api failed: ${result.stderr.trim().split("\n")[0]}`);
  return result.stdout.split("\n").filter(Boolean).map((line) => JSON.parse(line));
}

function pullIndex(pulls, slug) {
  const index = new Map();
  for (const pull of pulls) {
    if (pull.repo && slug && pull.repo !== slug) continue;
    const list = index.get(pull.ref) ?? [];
    list.push(pull);
    index.set(pull.ref, list);
  }
  for (const list of index.values()) list.sort((a, b) => (b.updated ?? "").localeCompare(a.updated ?? ""));
  return index;
}

function choosePull(index, branch) {
  const list = index?.get(branch);
  if (!list) return null;
  return list.find((pull) => pull.state === "open") ?? list[0];
}

export function audit({ cwd = process.cwd(), base = "origin/main", now = Math.floor(Date.now() / 1000), staleDays = 14, pulls = null } = {}) {
  if (runGit(cwd, ["rev-parse", "--verify", "--quiet", `${base}^{commit}`], { allowFailure: true }) === null) {
    throw new Error(`base revision not found: ${base}`);
  }
  const worktrees = parseWorktreePorcelain(runGit(cwd, ["worktree", "list", "--porcelain", "-z"]));
  const primaryPath = worktrees[0]?.path;
  const remote = base.includes("/") ? base.split("/")[0] : null;
  const baseBranch = base.includes("/") ? base.slice(base.indexOf("/") + 1) : base;
  const slug = remote ? remoteSlug(cwd, remote) : null;
  const index = pulls ? pullIndex(pulls, slug) : null;
  const cache = new Map();
  const age = (time) => Math.max(0, Math.floor((now - time) / DAY));

  const describe = (row, revision) => {
    const state = mergeState(cwd, base, revision, cache);
    row.ahead = state.ahead;
    row.behind = state.behind;
    row.merged = state.merged;
    row.ageDays = age(commitTime(cwd, revision));
  };

  const worktreeRows = worktrees.map((worktree, position) => {
    const row = {
      kind: "worktree",
      path: worktree.path,
      branch: worktree.branch,
      head: worktree.head,
      detached: worktree.detached,
      locked: worktree.locked,
      prunable: worktree.prunable ?? (existsSync(worktree.path) ? null : "worktree directory is missing"),
      primary: position === 0,
      outsideRepo: position !== 0 && !isInside(primaryPath, worktree.path),
      dirty: 0,
      pr: worktree.branch ? choosePull(index, worktree.branch) : null,
    };
    if (row.prunable === null && !worktree.bare) row.dirty = dirtyCount(worktree.path) ?? 0;
    if (worktree.head) describe(row, worktree.head);
    return row;
  });

  const checkedOut = new Map(worktreeRows.filter((row) => row.branch).map((row) => [row.branch, row]));
  const refs = runGit(cwd, ["for-each-ref", "--format=%(refname)%00%(objectname)", "refs/heads", ...(remote ? [`refs/remotes/${remote}`] : [])]);
  const branchRows = [];
  for (const line of refs.split("\n").filter(Boolean)) {
    const [ref, head] = line.split("\0");
    const isRemote = ref.startsWith("refs/remotes/");
    const name = isRemote ? ref.slice(`refs/remotes/${remote}/`.length) : ref.slice("refs/heads/".length);
    if (isRemote && name === "HEAD") continue;
    const row = {
      kind: isRemote ? "remote-branch" : "branch",
      name,
      remote: isRemote ? remote : null,
      head,
      isBase: name === baseBranch,
      worktree: !isRemote ? checkedOut.get(name)?.path ?? null : null,
      pr: choosePull(index, name),
      dirty: 0,
      locked: null,
      prunable: null,
    };
    describe(row, head);
    branchRows.push(row);
  }

  for (const row of [...worktreeRows, ...branchRows]) {
    Object.assign(row, classify(row, { staleDays }));
    // A local branch checked out in a worktree cannot be deleted while it is
    // checked out, and a protected worktree protects its branch too.
    if (row.kind === "branch" && row.worktree && !row.isBase) {
      const owner = checkedOut.get(row.name);
      if (PROTECTED_WORKTREE_CLASSES.has(owner.class)) {
        row.class = owner.class;
        row.reason = `checked out in worktree classed ${owner.class}`;
      } else if (row.class === "merged-safe-to-remove") {
        row.reason += "; remove its worktree first";
      }
    }
    row.commands = row.kind === "branch" && row.worktree ? [] : suggestedCommands(row);
  }

  return { base, baseHead: runGit(cwd, ["rev-parse", base]).trim(), generatedAt: now, staleDays, github: Boolean(pulls), worktrees: worktreeRows, branches: branchRows };
}

function pad(value, width) {
  const text = String(value ?? "");
  return text.length >= width ? text : text + " ".repeat(width - text.length);
}

export function formatReport(report, { root = null } = {}) {
  const show = (path) => (root && isInside(root, path) ? relative(canonical(root), canonical(path)) || "." : path);
  const lines = [`base ${report.base} @ ${report.baseHead.slice(0, 12)}; stale after ${report.staleDays}d; pull requests: ${report.github ? "GitHub REST" : "not queried"}`, ""];
  const section = (title, rows, label) => {
    lines.push(title);
    for (const row of rows) {
      const counts = row.ahead === undefined ? "" : `+${row.ahead}/-${row.behind}`;
      lines.push(`  ${pad(row.class, 22)} ${pad(label(row), 52)} ${pad(counts, 10)} ${row.reason}`);
      for (const command of row.commands) lines.push(`  ${" ".repeat(22)} $ ${command}`);
    }
    lines.push("");
  };
  section("Worktrees", report.worktrees, (row) => `${show(row.path)} [${row.branch ?? `detached ${row.head?.slice(0, 7)}`}]`);
  section("Local branches", report.branches.filter((row) => row.kind === "branch"), (row) => row.name);
  section("Remote branches", report.branches.filter((row) => row.kind === "remote-branch"), (row) => `${row.remote}/${row.name}`);
  const tally = new Map();
  for (const row of [...report.worktrees, ...report.branches]) tally.set(row.class, (tally.get(row.class) ?? 0) + 1);
  lines.push(`summary: ${CLASSES.filter((name) => tally.has(name)).map((name) => `${name}=${tally.get(name)}`).join(" ")}`);
  lines.push("This report changes nothing. Run a suggested command only with maintainer approval.");
  return lines.join("\n");
}

export function parseArguments(argv) {
  const options = { base: "origin/main", staleDays: 14, json: false, github: false };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--json") options.json = true;
    else if (argument === "--github") options.github = true;
    else if (argument === "--base") options.base = argv[++index];
    else if (argument === "--stale-days") options.staleDays = Number(argv[++index]);
    else if (argument === "--help" || argument === "-h") options.help = true;
    else throw new Error(`unknown argument: ${argument}`);
  }
  if (!options.base) throw new Error("--base needs a revision");
  if (!Number.isInteger(options.staleDays) || options.staleDays < 0) throw new Error("--stale-days needs a non-negative integer");
  return options;
}

const USAGE = `usage: node scripts/worktree-audit.mjs [--base origin/main] [--stale-days 14] [--github] [--json]

Read-only. Lists every worktree, local branch and remote-tracking branch with
its merge state against the base and one class:
  ${CLASSES.join(", ")}
--github adds pull-request state through \`gh api\` (REST). Nothing is deleted.`;

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parseArguments(process.argv.slice(2));
    if (options.help) {
      console.log(USAGE);
    } else {
      let pulls = null;
      if (options.github) {
        const remote = options.base.includes("/") ? options.base.split("/")[0] : "origin";
        const slug = remoteSlug(process.cwd(), remote);
        if (!slug) throw new Error(`--github needs a GitHub URL for remote ${remote}`);
        pulls = fetchPullsWithGh(slug);
      }
      const report = audit({ base: options.base, staleDays: options.staleDays, pulls });
      if (options.json) console.log(JSON.stringify(report, null, 2));
      else console.log(formatReport(report, { root: report.worktrees[0]?.path }));
    }
  } catch (error) {
    console.error(`worktree-audit: ${error.message}`);
    process.exitCode = 2;
  }
}
