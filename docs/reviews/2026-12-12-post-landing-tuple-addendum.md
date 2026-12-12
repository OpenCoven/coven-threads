# Post-landing tuple addendum: Coven main with Threads 0.3.0 released

**Engineering evidence, 2026-12-12.** This supplements the
[2026-12-10 requalification rehearsal](https://github.com/OpenCoven/coven-threads/blob/7774c7839f1ddb046f607900b583c3fae8de06b8/docs/reviews/2026-12-10-requalification-rehearsal.md)
for [#91](https://github.com/OpenCoven/coven-threads/issues/91). The rehearsal
ran at an unmerged Coven pull request head, before Threads 0.3.0 was released
and before Coven's Castle root fix. This record says what the tuple on the two
`main` branches shows two days later. It accepts nothing, supplies no human
disposition, and transfers no acceptance between tuples. The criteria and their
wording are the rehearsal's, which took them from
[#13](https://github.com/OpenCoven/coven-threads/issues/13).

Two things moved. Threads 0.3.0 is merged and tagged, with the same crate
source Coven already pinned. Coven now refuses a Castle root that overlaps a
familiar workspace, which is one of the two changes Val's Castle sync decision
asks for under criterion 3. No criterion changed status.

| # | Criterion (#13 wording, abridged) | Rehearsal, Coven `61471a00` | Now, Coven `225d1260` |
| --- | --- | --- | --- |
| 1 | Every §6 decision maps to a type or predicate | Shown, with one wording question | **Shown**, same question. Not re-traced: the Threads `crates/` and `specs/` trees are identical and every cited Coven passage is unchanged text. |
| 2 | Every `ApprovalPath` ends in daemon re-materialization | Shown, without route-by-route execution | **Shown**, same limit, carried the same way |
| 3 | No Cave or client surface is enforced on | Not shown: neither Castle sync condition implemented | **Not shown.** The root-overlap refusal is now on Coven main with tests; the file exclusion is not. One new dispatch arm, listed below. |
| 4 | `submitted → opened → close(reason)` with no gap | Not met | **Not met**, with the same histories left open |
| 5 | `evidence_replay_hash` enforced at deadline revalidation | Shown; byte values retained for lifecycle journeys only | **Shown**, same limit |
| 6 | `min_visible` enforced; pending state reachable | Not shown: no qualified Cave run | **Not shown**: Cave's pin has not moved |
| 7 | Label/variant mapping is a daemon load-time contract | Shown, within the tier-load bound | **Shown**, same bound |
| 8 | Advisory probes separate, Gate-3 only | Shown as separation only | **Shown** as separation only |

"Shown" is engineering evidence only. Acceptance is Val's.

**The local macOS run failed twice and is not part of the evidence.** Both
attempts on this machine failed at daemon start-up under a load average near
90 on 18 cores. The results at this tuple come from Coven's own hosted run on
the same commit, which passed on Linux, macOS and Windows on its first attempt,
and from the daemon state that run retained for Windows. The
[failed attempts](#local-macos-attempts) are kept and described below.

## Tuple

Read from GitHub and recorded at 2026-12-12 12:17 UTC, before anything ran.
Neither side had moved at 13:03 UTC. By 13:47 UTC Coven `main` was one commit
ahead, at `615046457447992331004b7130fee3ff503d019b` (pull request 1676, one
file, `automations/missions.rs`). Nothing here was run at that commit. Below,
"Coven `main`" means `225d1260`.

| Element | Value |
| --- | --- |
| Coven | `225d12609c1f5bd324856a6f666e6cf9f718ce41`, tree `a81332fee6cd943649735ce35fb6d86f2a88a582`: Coven `main` when read. It contains `f2cba7883c60269a986da37e01cbe8a2b6dda577` (the 0.3.0 consumer, Coven pull request 1951) and `5c2766e414a9091608933af39d1534710fa39db5` (the Castle root fix, pull request 1929). |
| Threads core | `9484d5b65e1fbac695c293858e10635521fe819f`, tree `d0d05bc9695ac4db2ed505624cd07cb51ac4bbcd`, `coven-threads-core` 0.3.0: the rev Coven's `Cargo.toml` and `Cargo.lock` pin. The same rev as in the rehearsal. |
| Threads release | Tag `v0.3.0` (object `895ce11b9cc6a85b3b5062de9bea97f74cd6aad6`) on Threads `main` `5a4f2321419b079ce97f822b7ed3bf97d7b25017`, the merge commit of pull request 148. `crates/` at the tag is tree `3d23aa53e68943304917e4d502fea18f535f5552`, identical to the pinned rev, and the pinned rev is an ancestor of the tag. |
| `coven-host` | `e455ee4e41d4add8baf0da12488c4817ccd65a8f`, unchanged |
| Coven `Cargo.lock` | SHA-256 `8e5dfc448e04380365ccd2b754f45b8fe99f7f219d1e791a0ec0423c78fef866`, unchanged |
| Toolchain | Rust 1.99.1 |

Coven pins Threads by rev, under a comment in `crates/coven-cli/Cargo.toml`
that still calls it a draft pin and says it "must move to the reviewed, tagged
0.3.0 revision". Moving the pin to the tag would change no
compiled source. It would change `Cargo.lock`, and so the lock hash a Cave
repin records.

Between the rehearsal's Coven and this one, 110 files differ. Among the files
the rehearsal cites:

- The four daemon test targets (`threads_e2e.rs`,
  `threads_identity_invariants.rs`, `threads_protected_intake.rs`,
  `threads_terminal_recovery.rs`), `threads_gate.rs`, `ward.rs`,
  `api/owner_outcome_unknown.rs`, `api/window_recovery.rs`,
  `proposal_scheduler.rs`, `proposal_store.rs`, `ward_probes.rs`,
  `ward_audit_census.rs`, `crates/coven-cli/Cargo.toml` and `Cargo.lock` are
  byte-identical.
- `api.rs` gains 14 lines, all for the new arm described under
  [criterion 3](#criterion-3-descriptor-not-authority).
- `host_sync.rs` gains 556 lines and loses 12: the Castle root fix.
- `daemon.rs` differs by 3 added and 2 removed lines, all in the session-spawn
  code.
- `store.rs`, `store/schema.rs` and two files under `automations/` differ. No
  changed line in `store.rs` or `store/schema.rs` names Ward, Threads or a
  proposal.

A script took the `file:line` citations of Coven files in the rehearsal's
record and trace files and looked for the same lines at the new commit. Of 201
distinct citation strings, 200 are the same text at the same or a shifted line number.
The other is `host_sync.rs:429-438`, the Castle route the fix rewrote. The
script skipped one citation, of `threads_e2e.rs`, which is byte-identical.
Citations of the Threads crate (identical tree) and of `coven-host` (same pin)
were not compared.

## What ran

### Hosted, on the tuple's Coven commit

Coven push run [48968940951](https://github.com/OpenCoven/coven/actions/runs/48968940951),
attempt 1, on `225d1260`. The four daemon targets, in the order `threads_e2e`,
`threads_identity_invariants`, `threads_protected_intake`,
`threads_terminal_recovery`:

| Platform | Job | Passed | Failed |
| --- | --- | --- | --- |
| Linux | [150617313670](https://github.com/OpenCoven/coven/actions/runs/48968940951/job/150617313670) | 147 / 45 / 39 / 34 | 0 |
| macOS | [150617313660](https://github.com/OpenCoven/coven/actions/runs/48968940951/job/150617313660) | 146 / 45 / 39 / 34 | 0 |
| Windows | [150617313651](https://github.com/OpenCoven/coven/actions/runs/48968940951/job/150617313651) | 123 / 44 / 35 / 33 | 0 |

These are the same counts as at `f2cba788`. The serial lifecycle suite is not
a separate hosted step; its cases run inside `threads_e2e`, 18 on Linux and
macOS and 17 on Windows.

The Threads required gate is a different pairing and is not this tuple: on
Threads `main` `5a4f2321` it ran Coven `f2cba788`, the manifest's pin, and
passed 147 / 45 / 39 / 34 on Linux
([job 150623909263](https://github.com/OpenCoven/coven-threads/actions/runs/48971748278/job/150623909263)).

### Local macOS attempts

The build and lifecycle commands were the rehearsal's. The four-target command
was not: it left out the rehearsal's `--no-fail-fast`, by mistake.

```sh
cargo build --locked -p coven-cli --features threads-test-clock --tests
cargo test --locked -p coven-cli --features threads-test-clock \
  --test threads_e2e --test threads_identity_invariants \
  --test threads_protected_intake --test threads_terminal_recovery
cargo test -p coven-cli --features threads-test-clock --locked \
  --test threads_e2e -- audit_lifecycle_cases --test-threads=1
```

The build exited 0. Its target directory was seeded with a copy of the cache
from the `f2cba788` run, and Cargo decided what to rebuild.

| Attempt | Four targets | Serial lifecycle | Load average |
| --- | --- | --- | --- |
| 1 | exit 101: `threads_e2e` 121 passed, 25 failed. Without `--no-fail-fast`, Cargo stopped there and the other three targets did not run. | exit 101: 14 passed, 4 failed | 85 to 98 |
| 2, same commands | exit 101: `threads_e2e` 87 passed, 59 failed; the other three did not run | exit 101: 16 passed, 2 failed | 76 to 100 |

What failed:

- In the four-target runs, 23 and then 54 journeys failed with "daemon start
  failed", and 2 in the first with "daemon restart failed". The messages under
  them are start-up failures, mostly missed deadlines: "timed out reading Coven daemon response" on the
  `lifecycle-health` request, "timed out recording startup budget
  observations", "timed out waiting for Coven daemon startup health", "timed
  out completing Coven daemon startup", and, twice, "mobile gateway
  initialization failed".
- The other 4 journey failures of the second four-target run and all 6 serial
  lifecycle failures are "connection closed before response completed". All ten
  retained daemon logs for these show `startup_failure … code=mobile-initialization`
  with "mobile worker startup timed out".
- One failure is an assertion, in the second attempt:
  `owned_serve_failure_retains_provenance_and_reaps_before_home_cleanup`
  (`threads_e2e.rs:1602`), a test of the harness's own record of a failed
  daemon launch. Its cause was not established.

No assertion about a proposal, a window or an audit row failed. On this machine
the rehearsal's run passed at a load average of 50 to 60, and the run at
`f2cba788` the day before passed at about 28, each on its first attempt. The
four test files are byte-identical across all three commits. That points at
load. Coven issue 1917 describes a related mobile start-up deadline missed
under heavy macOS load, at a different budget. None of this is proof: no
control run of an earlier commit was made at this load, and a start-up
regression since `f2cba788` would look the same from here. The hosted macOS job
passing on this commit is the evidence against a regression.

There was no third attempt. Every journey the four local runs retained, failed
ones included, was replayed: no history has more than one terminal, no terminal
precedes its opening, and no event type is unknown. Those runs are incomplete,
so their counts are not used for anything else.

## Replay

The hosted Windows job uploads its daemon state. That artifact was downloaded
and replayed offline with the rehearsal's script, unchanged.

| | Rehearsal, hosted Windows | Now, hosted Windows |
| --- | --- | --- |
| Coven commit in every manifest | `228c4c56`, GitHub's merge of pull request 1951 | `225d1260` |
| Threads commit in every manifest | `9484d5b6` | `9484d5b6` |
| Journeys, all passed | 132 | 132 |
| Opened windows | 78 | 78 |
| With exactly one terminal | 65 | 65 |
| With zero terminals | 13 | 13 |
| With more than one | 0 | 0 |
| Local Threads override | none | none |

Closes per reason, the same in both: `applied` 16, `evidence_diverged` 22,
`revalidation_failed` 16, `superseded` 4, `vetoed` 4, `recovery_unresolved` 3.
By event: `proposal_approved` 16, `proposal_rejected` 42, `proposal_vetoed` 4,
`proposal_outcome_unresolved` 3. All three `recovery_unresolved` closes carry
the approver `owner:local-ipc`.

**These counts have the rehearsal's bounds.** An ordinary journey writes its
audit rows only where it asserts a typed terminal, so the counts cannot reveal
an ordinary window left without a close; 67 of the 132 journeys retain no rows.
One more held window is not in the rows at all: the original window of
`restored-fresh-intake-lost-reply`, read from its test source. The true
zero-terminal count on Windows is therefore at least 14.

A comparison of the two replay summaries, with window ids dropped, finds all
29 compared fields equal; the Coven commit differs by design. That includes the 13 zero-terminal histories by name, the
replay-hash binding of all 78 windows, and the 17 tier-load results (13
refusals with `ward_config_invalid`, 4 valid loads).

So for each lifecycle history that had zero terminals in the rehearsal, the
answer is the rehearsal's. Its inferences from source stay inferences here;
none of them was executed.

- **Closable by the owner command:** the two interrupted applies, each shown by
  its own daemon journey. The pre-marker orphan is closable the same way, but
  that is shown only in-process; no daemon journey performs it.
- **Held until the owner supersedes them:** the restored and lost windows.
- **Past the deadline with no path to a close:**
  `audit-lifecycle-expired-claim-name` and `wrong-replay-bytes`. That the owner
  command would refuse them is an inference.
- **Not yet due:** `audit-lifecycle-malformed-pending`,
  `audit-lifecycle-malformed-claim` and `audit-lifecycle-unprovable-intent`.
  These journeys end before their deadline, so they show nothing about a close
  after it. The replacement window of `restored-replacement-predates-deadline`
  is also not yet due.
- **Not meant to close:** `post-marker-duplicate-opening`, an integrity
  incident by decision 4.4.

The rehearsal's macOS replay (158 journeys, 79 windows) has no counterpart at
this commit. The Windows inventory is smaller by design.

## Criterion 3: descriptor, not authority

**Not shown.** One of the two changes Val asked for is on Coven main. Val's
2026-11-30 record says criterion 3 "stays not shown
until Coven refuses a Castle root that overlaps any configured familiar
workspace, and excludes SOUL.md, IDENTITY.md and ward.toml from sync, each with
a daemon-boundary regression."

**The refusal is on Coven main.** `host_sync.rs` (blob `01a77dd1`, was
`26be27b7`) reads the familiar roster on every call and refuses a root that
equals, contains or lies inside a familiar workspace, with the code
`host_root_overlaps_workspace`. It compares folder identity as well as paths,
so a macOS firmlink is caught. A roster it cannot read refuses the root too,
with the code `host_workspace_check_failed`. The
check runs at initialization and again in the worker before a sync, a resolve
or a watch.

Its tests are in `host_sync.rs` and drive the `/host/*` route handler
(`Workers::route`; for the TCP case, the API request handler) in the test
process against real folders. They do not
launch a daemon and go through its socket, as the `threads_e2e` journeys do.
Whether that is the daemon-boundary regression Val asked for is Val's reading.
In the hosted run above:

| Test | macOS | Linux | Windows |
| --- | --- | --- | --- |
| `init_refuses_a_root_that_equals_contains_or_lies_inside_a_familiar_workspace` | ok | ok | ok |
| `init_refuses_a_root_that_reaches_a_workspace_or_the_home_through_a_firmlink` | ok | not run | not run |
| `a_roster_that_cannot_be_read_refuses_the_root_instead_of_skipping_the_check` | ok | ok | ok |
| `a_workspace_configured_after_binding_blocks_sync_resolve_watch_and_rebinding` | ok | ok | ok |
| `the_daemon_home_refusal_keeps_its_code_and_message` | ok | ok | ok |
| `tcp_refuses_the_whole_host_route_family_before_opening_state` | ok | ok | ok |
| All `host_sync` tests passing | 11 | 10 | 9 |

Jobs: macOS [150617313731](https://github.com/OpenCoven/coven/actions/runs/48968940951/job/150617313731),
Linux [150617313455](https://github.com/OpenCoven/coven/actions/runs/48968940951/job/150617313455),
Windows [150617313699](https://github.com/OpenCoven/coven/actions/runs/48968940951/job/150617313699).
On Windows the check compares paths, not folder identity; Coven issue 2003
tracks that.

**The exclusion is not at this tuple.** The `coven-host` pin is unchanged, so
its sync still accepts `ward.toml` and does not name `SOUL.md` or
`IDENTITY.md`. The change is `coven-host` draft pull request 42. It needs to
merge, Coven's pin has to move to it, and Coven needs a regression.

**Dispatch census, rerun by the rehearsal's method:**

| | Coven `61471a00` | Coven `225d1260` |
| --- | --- | --- |
| Router `match` span in `api.rs` | lines 1047-1688 | lines 1058-1702 |
| Arms | 88 and the default | 89 and the default |
| `INSERT INTO ward_audit` in `api.rs` and `api/*.rs`, the rehearsal's scope | 14 | 14 |
| The same, under all of `crates/coven-cli/src` | 33 | 33 |
| Files under `crates/coven-cli/src` naming Ward or Threads modules | 34 of 385 | 34 of 391 |

One arm was added, none removed, no header edited, and no body of the 89 common
arms changed. `f2cba788` and `5c2766e4` each have the rehearsal's 88.

Write paths the rehearsal's census did not have:

| Path | Guard | Writes |
| --- | --- | --- |
| New arm `(_, path) if path.starts_with("/attribution/")` (`api.rs:1599`, from Coven pull request 1978), with three routes behind it | Owner-local IPC only (`allows_reply_attribution`); any other caller gets "not found" before the body is parsed | `GET /attribution/replies/{id}` and `POST /attribution/resolve` read the store. `POST /attribution/continue` delivers a follow-up prompt through two paths the census already had: a main-session turn, or input to a live session. |
| The store, on no arm | None needed | A new table, `event_attributions`, gets one immutable row per stored request, reply, summary or receipt event: its session, role, request event and content digest. The familiar and conversation are derived from the session when a reference is read. |
| `/host/*` initialization, sync, resolve and watch | Owner-local IPC, as before | Unchanged in what they write. They now refuse first when the root overlaps a familiar workspace. |

Six source files were added under `crates/coven-cli/src` since `61471a00`. None
names a Ward or Threads module, a proposal store, `SOUL.md`, `IDENTITY.md` or
`ward.toml`. The census is still static and text-based, with the rehearsal's
limit: a writer that reaches a protected surface without naming Ward or Threads
is found only by reading the arms. The new arm was read; the 110 files that
differ from `61471a00` were not all read.

## Criterion 6: `min_visible`

**Not shown.** Cave `main` (`65dcaa4cb071f9d5fac3924e3f7618dc376b3872`, read
2026-12-12 12:29 UTC) still pins the earlier producer in
`tests/threads-live-daemon/compatibility.json`. Nothing was changed in Cave.

| Field | Cave main today | Value a repin to this tuple would need |
| --- | --- | --- |
| `covenCommit` | `b07935f013e549f2225f74c55771d2c59261d32f` | `225d12609c1f5bd324856a6f666e6cf9f718ce41` |
| `threadsCommit` | `7b5a9e688bff46bf9093e6065820921d119c4747` | `9484d5b65e1fbac695c293858e10635521fe819f` |
| `cargoLockSha256` | `3a98b6dfb9d79b28a9c3f7da57278fd59906abc90bb322773b73e9abe65ff9d0` | `8e5dfc448e04380365ccd2b754f45b8fe99f7f219d1e791a0ec0423c78fef866` |

The last two values are the rehearsal's. They change if Coven moves its Threads
pin to the tag first. Cave has no display yet for the fourth terminal event
(Cave issue 6723, open).

## Gaps

Each row is a criterion not fully shown at this tuple, or a limit of this
record. A prerequisite that needs Val or another owner is recorded here and
was not acted on.

| # | Gap | What would show it | Owner | Next command |
| --- | --- | --- | --- | --- |
| 1 | §6 does not name the sixth close reason, its event or its detail type | Val's reading of §6 against §4. If Val wants a line in §6, a reviewed change to `specs/`, a protected path. | Val | `git diff 7b5a9e68 v0.3.0 -- specs/PHASE-5-APPROVAL-SEMANTICS.md` |
| 3 | Castle sync does not exclude `SOUL.md`, `IDENTITY.md` or `ward.toml` | `coven-host` pull request 42 merged, Coven's `coven-host` pin moved to it, and a regression in Coven | `coven-host` owner, then Coven owner | `gh pr view 42 -R OpenCoven/coven-host` |
| 3 | The overlap refusal is tested at the route handler, not through a launched daemon, and Windows compares paths only | Val's reading of "daemon-boundary regression"; Coven issue 2003 for Windows | Val; Coven owner | `gh issue view 2003 -R OpenCoven/coven` |
| 4 | Quarantined windows whose evidence diverged or cannot be produced, and untrusted names with no evidence, have no close | Coven draft pull request 1988 on Coven main, with its journeys. By its description it closes these cases, never closes a claim name or an apply intent, and holds an untrusted-only window that keeps a replay copy. | Val (decisions listed on Coven issue 1899), then Coven owner | `gh pr view 1988 -R OpenCoven/coven` |
| 4 | Malformed pending and `audit-lifecycle-expired-claim-name` have no way back. Coven issue 1899 and the options memo expect the first to end in one `revalidation_failed` or `evidence_diverged`; pull request 1988 changes that expectation to held, because its replay copy still matches. | The owner restore path of decision 4.5 (Coven issue 1900), with a daemon journey that passes the deadline. Nothing implements it. | Val on the changed expectation, then Coven owner | `gh issue view 1900 -R OpenCoven/coven` |
| 4 | The malformed-claim and synthetic-intent journeys end before their deadline | Each journey advancing past 3600 and asserting the held state, or the owner command's refusal, there | Coven owner | the lifecycle command above |
| 4 | The owner close of a pre-marker orphan has no daemon journey | A daemon journey that closes `audit-lifecycle-orphaned-opening`'s history through the owner socket | Coven owner (Coven issue 1949) | the lifecycle command above |
| 4 | `wrong-replay-bytes` is held past its deadline with no path | A ruling on whether a window with a corrupt replay copy is option A's, then the implementation | Val, then Coven owner | the lifecycle command above |
| 6 | No Cave run at this producer | A Cave repin to the three values above, then a dispatch of Cave's "Threads live acceptance" workflow on all three browsers | Cave owner, after Val chooses the Coven head | `gh workflow run threads-live-acceptance.yml -R OpenCoven/coven-cave --ref <repin branch>` |
| 6 | Cave has no display for the fourth terminal event | Cave issue 6723 | Cave owner | `gh issue view 6723 -R OpenCoven/coven-cave` |
| all | No complete local macOS run or macOS daemon state at this commit | The two test commands above, with `--no-fail-fast` on the first, on a machine that is not under load | Any session | the commands under [Local macOS attempts](#local-macos-attempts) |
| all | Coven pins 0.3.0 by rev under a "draft pin" comment | A Coven change moving the pin to tag `v0.3.0` (Coven issue 1949). It changes `Cargo.lock`. | Coven owner | `gh issue view 1949 -R OpenCoven/coven` |

### Entry conditions of the real requalification

The goal on #91 starts only when four conditions hold. Read from GitHub at
2026-12-12 12:29 UTC:

| Condition | State |
| --- | --- |
| (a) Coven issues 1899, 1900 and 1901 merged on Coven main | **No.** All three are open. For 1899, further cases are on draft pull request 1988, which covers part of it. Nothing implements 1900. For 1901, the root refusal is on main and the exclusion is a `coven-host` draft. |
| (b) #144 merged, and Coven pins a reviewed Threads revision containing it | **Yes in substance.** #144 is closed and 0.3.0 is merged and tagged. Coven pins a rev whose crate source equals the tag's. The pin comment still says draft, and that the pin must move to the tagged revision. |
| (c) The #111 and #110 windows ended, or Val recorded exceptions | **Yes.** The #111 declared window ended 2026-12-08 00:00 UTC and the #110 window ended 2026-12-12 12:00 UTC. No new window is declared. |
| (d) Val chose the tuple's Coven head | **No.** |

## Evidence retained

Under `~/.coven-threads-evidence/overnight-20261212/` on the maintainer
workstation. None of it is in this repository.

| Item | What it is |
| --- | --- |
| `gh/stage4a-tuple.txt`, `gh/tuple-recheck-1.txt`, `gh/tuple-recheck-2.txt` | The tuple as read before the run, and the two later re-checks |
| `gh/hosted-225d1260/` | Logs of the hosted jobs cited above |
| `hosted/windows-artifact-16614993978.zip` | The hosted Windows daemon state, SHA-256 `5eb3f7b3668a94c4eaefa3a7ebb261f3532aea12ed8e4efa00244b4a36fad222`. GitHub expires its copy on 2026-12-26. |
| `replay/` | The replay script (SHA-256 `fdef21b4d56c2f4b6b5d72e492a25232c8bfc22363aa973137a7fd34e35badd9`, the rehearsal's), the comparison script and their outputs |
| `analysis/c3/` | The census scripts and outputs, the new-arm notes and the Castle test lists |
| `analysis/cite_check*.out` | The citation comparison |
| `logs/01` to `05`, `state-attempt1-*.tar.gz`, `state-attempt2-*.tar.gz` | The local build and the four failed local runs, with their daemon state. SHA-256 in `gh/state-attempt1.sha256` and `gh/state-attempt2.sha256`. |

## Limits

- This record re-ran the census and the replay. It did not re-trace criteria
  1, 2, 5, 7 and 8. Their status rests on the rehearsal's traces, on the cited
  passages being unchanged text, and on the same journeys passing in the
  hosted run.
- The only daemon state replayed in full at this commit is the hosted Windows
  artifact. The Linux and macOS hosted jobs upload none.
- The citation comparison covers full `file:line` citations. Shorthand ones in
  the rehearsal's trace files (`:176-206`), and passages described without a
  line number, were not compared.
- Hosted results are from Coven's CI on Coven's commit. No Threads workflow was
  dispatched, and the Threads required gate still pins `f2cba788`.
- The entry-condition and Cave readings are as of the times given and will go
  stale.
