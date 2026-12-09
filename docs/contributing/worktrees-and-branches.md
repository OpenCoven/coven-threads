# Worktrees and branches

Several people and agent sessions work in this repository at once, often on
the same machine. This page sets the conventions that keep their work from
colliding, and the read-only audit that shows what can be cleaned up.

Removing a worktree or deleting a branch destroys work if the classification
is wrong. So the audit only reports. There is one exception to "ask first": a
session may remove a clean worktree and local branch **it created itself**
once the audit classes it `merged-safe-to-remove`. A maintainer approves every
other removal, by name, before anyone runs it. That includes every remote
branch.

## Branch names

```text
<type>/<issue>-<slug>[-YYYYMMDD]
```

| Part | Values |
|---|---|
| `type` | `fix`, `feat`, `docs`, `ci`, `chore`, `test`, `review` (evidence or review records), `integrate` (a batch assembled for one merge), or a familiar lane (`echo`, `sage`, `nova`, `cody`, `charm`) when that lane owns the work |
| `issue` | the GitHub issue number the branch serves. Omit it only for work with no issue, and then add the date |
| `slug` | two to five lowercase words joined by `-` |
| `YYYYMMDD` | optional; use it when the same issue gets successive attempts |

Examples: `fix/116-macos-intel-candidate`, `docs/91-durability-addendum`,
`echo/124-empty-chain`, `chore/140-worktree-hygiene-20261206`.

The base is always `origin/main`. Branch from a fresh fetch:
`git fetch origin && git worktree add -b <branch> .worktrees/<name> origin/main`.

## Where worktrees live

| Location | Owner | Rule |
|---|---|---|
| `.worktrees/<issue>-<slug>` | any contributor | The sanctioned root. Ignored by `.gitignore`. One worktree per branch, named after its issue. |
| `.claude/worktrees/<name>` | Claude Code sessions | Created by the agent harness. Ignored by `.gitignore`. Treat as owned by the session that made it. |
| outside the repository (for example under `~/.codex/`) | the creating tool or session | Never remove it from here. Its owner manages it, and it may be collecting evidence bound to an exact revision. |

Keep evidence, logs, receipts and downloaded artifacts outside the repository
or in an ignored directory. Never commit them as a side effect of a worktree.
Mutable operational history is not protocol source; see
[AGENTS.md § Work tracking](../../AGENTS.md#work-tracking).

## Locks and ownership

- A locked worktree (`git worktree lock --reason "<who and why>"`) belongs to
  another session. Do not unlock, move, or remove it. Lock your own long-running
  worktrees with a reason that names the session and the issue.
- A worktree with uncommitted changes is never stale, whoever made it.
- A branch whose commits are not on `main` is never stale. Ask its owner on
  the issue before removing it, even if the last commit is old.

## How merges show up

Most pull requests here are squash-merged. After a squash merge the branch tip
is not an ancestor of `main`, so `git branch -d` refuses it and ahead/behind
counts look unmerged. The audit recognizes four kinds of merge:

| Merge state | Meaning | Delete with |
|---|---|---|
| `ancestor` | the tip is reachable from base | `git branch -d` |
| `patch-equivalent` | every commit has a patch-identical commit on base (rebase or cherry-pick) | `git branch -D` |
| `squash-equivalent` | the combined diff from the merge base equals one commit on base | `git branch -D` |
| merged pull request (`--github` only) | a merged PR's recorded head is exactly this tip | `git branch -D` |

A merged pull request does not cover commits pushed to its branch after the
merge. The audit compares the exact head.

## The audit

```bash
git fetch --prune origin                        # the audit itself never fetches
node scripts/worktree-audit.mjs                 # offline: local refs only
node scripts/worktree-audit.mjs --github        # adds pull-request state (REST, via gh)
node scripts/worktree-audit.mjs --json          # machine-readable
node scripts/worktree-audit.mjs --base main --stale-days 30
```

The default mode reads only local git state, so it fits the manifest's
`network_policy: bootstrap-only`. It writes no ref, object, or worktree
metadata. `scripts/tests/worktree-audit.test.mjs` checks that.

Every worktree, local branch and remote-tracking branch gets one class. The
first matching rule wins:

| Class | Rule | Action |
|---|---|---|
| `primary` | the main checkout or the base branch | none |
| `outside-repo-foreign` | worktree outside the repository | leave it to its owner |
| `locked-foreign` | worktree is locked | leave it to its owner |
| `prunable` | worktree directory is missing | `git worktree prune` after approval |
| `dirty-needs-owner` | uncommitted changes | ask the owner |
| `active` | open pull request, or last commit within `--stale-days` | none |
| `merged-safe-to-remove` | clean and merged (see above) | approve the printed commands |
| `unmerged-needs-owner` | unmerged and older than `--stale-days`, or its PR closed unmerged | ask the owner on the issue |

A local branch checked out in a protected worktree inherits that worktree's
class. A merged branch that is checked out is removed through its worktree row.

## Cleaning up

Your own merged worktree and branch: run the printed commands yourself. For
everything else:

1. Run the audit with `--github` after a fresh fetch.
2. Post the `merged-safe-to-remove` rows and their printed commands on the
   tracking issue, together with every `prunable` and `unmerged-needs-owner`
   row and a proposed disposition.
3. Run only the commands the maintainer approves by name, then re-run the
   audit and post the result.

Deleting a remote branch, and enabling automatic deletion of merged head
branches, change shared state, so they need the same named approval.

During a declared native-reliability window, a merge to `main` starts a new
source series. Read [AGENTS.md § Before any merge to main](../../AGENTS.md#before-any-merge-to-main)
before merging anything a cleanup produced.
