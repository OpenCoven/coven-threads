# Requalification rehearsal at the 0.3.0 candidate tuple

**Engineering evidence, 2026-12-10.** This is a rehearsal of the common-tuple
requalification tracked in
[#91](https://github.com/OpenCoven/coven-threads/issues/91). It accepts nothing,
supplies no human disposition, and transfers no acceptance between tuples. The
tuple it uses is a candidate: its Coven side is an unmerged pull request head
and its Threads side is the head of a draft. The criteria and their wording come
from [#13](https://github.com/OpenCoven/coven-threads/issues/13) and from the
[2026-11-29 common-tuple packet](https://github.com/OpenCoven/coven-threads/blob/fa0fd523/docs/reviews/2026-11-29-common-tuple-packet.md)
on draft #131.

At this tuple, criteria 1, 2, 5, 7 and 8 are shown, criteria 3 and 6 are not
shown, and criterion 4 is not met. That is the same split as at the earlier
tuple (Coven `a88b603d`, Threads `7b5a9e68`). What changed is inside
criterion 4: two kinds of damaged window that had no close now have one.

| # | Criterion (#13 wording, abridged) | Status at this tuple |
| --- | --- | --- |
| 1 | Every §6 decision maps to a type or predicate; none orphaned or contradicted | **Shown**, with one wording question for Val: §6 does not name the sixth close reason |
| 2 | Every `ApprovalPath` ends in daemon re-materialization; no apply without live revalidation at the deadline | **Shown**, without route-by-route execution |
| 3 | No Cave or client surface is enforced on; every enforcement point is daemon-owned | **Not shown**: neither Castle sync condition is implemented at this Coven |
| 4 | `submitted → opened → close(reason)` with no gap | **Not met**: two damaged histories are past their deadline with no path to a close, and three journeys never reach their deadline |
| 5 | `evidence_replay_hash` on `ProposalClassification`, enforced at deadline revalidation | **Shown**; byte values were not retained for ordinary journeys |
| 6 | `min_visible` enforced; pending state reachable before the deadline | **Not shown**: no qualified Cave run at this producer |
| 7 | Label/variant mapping is a daemon load-time contract | **Shown**, within the tier-load bound |
| 8 | Advisory probes separate, Gate-3 only | **Shown** as separation only |

"Shown" is engineering evidence only. Acceptance is Val's.

## Tuple

Both sides were read from GitHub and recorded before anything ran.

| Element | Value |
| --- | --- |
| Coven | `61471a00bdb95259280c5ac465d23c83e6a36069`, tree `6a7c97b9ecbc2bad03c1bd21ab8537fe0dbdb303`. Head of Coven pull request 1951, open and unmerged. Its parents are `decda770` and Coven main `1deb1286`. |
| Threads core | `9484d5b65e1fbac695c293858e10635521fe819f`, tree `d0d05bc9695ac4db2ed505624cd07cb51ac4bbcd`, `coven-threads-core` 0.3.0. This is the rev Coven's `Cargo.toml` and `Cargo.lock` pin, and the head of draft #148. It is not on Threads main and is not a release. |
| `coven-host` | `e455ee4e41d4add8baf0da12488c4817ccd65a8f` (was `d031b333` at the earlier tuple) |
| Coven `Cargo.lock` | SHA-256 `8e5dfc448e04380365ccd2b754f45b8fe99f7f219d1e791a0ec0423c78fef866` |
| Toolchain | Rust 1.99.1, from Coven's `rust-toolchain.toml` at this commit |
| Cave | None at this producer. Cave main pins an older producer; see [criterion 6](#criterion-6-min_visible). |

The tuple did not move during the run. Checked again from GitHub at 09:08 UTC,
after the last command, and retained: Coven pull request 1951 is still open at
`61471a00`, Coven main is still `1deb1286`, and #148 is still at `9484d5b`.

No Cargo override was active. All 315 retained manifests record
`local_threads_override_active: false`, `coven_dirty: false` and Threads
`9484d5b`. The 183 local manifests name Coven `61471a00`. The 132 hosted ones
name the merge commit `228c4c56` that GitHub built for the pull request; its
tree is the tuple's tree. Every manifest also records `threads_dirty: true`.
The harness computes that flag in Cargo's git checkout of Threads. In the
local checkout the only untracked file is Cargo's own `.cargo-ok` marker; for
the hosted runner the same cause is an inference.

The hosted Windows manifests record a different `Cargo.lock` hash,
`a85208ad…`. It is the same file checked out with CRLF line endings:
converting the committed lockfile's line endings reproduces that hash.

## Stage 1: execution

Everything in this table is a first attempt. Nothing in it failed and nothing
was rerun. Two side runs did need a second attempt, and both first attempts
are retained: the Cave dry run under [criterion 6](#criterion-6-min_visible),
and the in-process owner-close tests, where the first command named a target
that does not exist and ran no test.

| Run | Where | Result |
| --- | --- | --- |
| `cargo build --locked -p coven-cli --features threads-test-clock` | local macOS | built in 6 min 35 s |
| Four daemon targets (`threads_e2e`, `threads_identity_invariants`, `threads_protected_intake`, `threads_terminal_recovery`), `--locked --features threads-test-clock --no-fail-fast` | local macOS | 146 / 45 / 39 / 34 passed, 0 failed; 158 journeys retained |
| `threads_e2e -- audit_lifecycle_cases --test-threads=1` | local macOS | 18 passed, 0 failed; 25 journeys retained |
| Threads core at `9484d5b`, `cargo test --locked -p coven-threads-core` on Rust 1.99.1 | local macOS | 334 passed, 0 failed, 1 doc test ignored |
| The same four targets | hosted Linux, [job 148923432135](https://github.com/OpenCoven/coven/actions/runs/48479527503/job/148923432135) | 147 / 45 / 39 / 34 passed |
| The same four targets | hosted Windows, [job 148923432806](https://github.com/OpenCoven/coven/actions/runs/48479527503/job/148923432806) | 123 / 44 / 35 / 33 passed; 132 journeys retained |

The hosted run is Coven
[run 48479527503](https://github.com/OpenCoven/coven/actions/runs/48479527503),
attempt 1, on pull request 1951. It tested the merge commit `228c4c56`, whose
tree is `6a7c97b9`, the tuple's own tree. Of that run's 31 checks, 24 passed and
7 were skipped. Across all workflows the head commit has 38 check runs: 30
passed and 8 were skipped. One of the skipped checks is "Threads daemon tests
(macOS)", so the local run is the only macOS evidence at this tuple.

The platform counts differ for known reasons. Linux runs one test macOS does
not (`output_auto_chain_non_utf8_destination_never_becomes_unrelated`).
Windows does not run the symlink, hardlink and Unix-socket cases, nor the
journey `restored-transient-read`.

The local machine was shared with other sessions, with a load average between
50 and 60 during the daemon runs.

Hosted Threads CI at `9484d5b` ran on the repository's own pin, Rust 1.88.0.
Fourteen of its fifteen checks passed. "Pinned daemon compatibility" is red
there, as it has been on #148 since before this rehearsal. That check is
expected to stay red until the compatibility manifest names a Coven that
consumes 0.3.0. This rehearsal did not re-examine it.

## Stage 2: replay

The replay reads the retained audit rows and census captures offline. It ran
over the local four-target state, the local serial-lifecycle state and the
hosted Windows artifact.

The counts cover only the journeys that retain audit rows. That bound
matters, and it is explained under the table.

| Retained state | Journeys | Journeys with retained rows | Windows opened | Exactly one typed close | Zero terminals | More than one |
| --- | --- | --- | --- | --- | --- | --- |
| Local macOS, four targets | 158, all passed | 66 | 79 | 65 | 14 | 0 |
| Hosted Windows | 132, all passed | 65 | 78 | 65 | 13 | 0 |
| Local macOS, serial lifecycle | 25, all passed | 24 | 28 | 14 | 14 | 0 |

**What the retained rows can and cannot show.** A passing ordinary journey
writes its audit rows in one place only, inside the harness's
`assert_window_terminal` (`tests/threads_e2e.rs:2049-2110`). So the ordinary
journeys with rows are exactly the ones that asserted a typed terminal, and
their counts cannot reveal an ordinary window left without a close. On macOS,
91 ordinary journeys retain no rows: the 17 tier-load cases and 74 others. On
Windows it is 66: the same 17 and 49 others. The independent review found no
sign that any of them leaves a window open, but the retained state cannot show
it either way. The earlier packet's 53 of 53 was produced the same way. The lifecycle
journeys are different: they capture the whole audit table at each step.

Typed closes per reason are the same on macOS and Windows:

| Reason | Event | Closes |
| --- | --- | --- |
| `applied` | `proposal_approved` | 16 |
| `evidence_diverged` | `proposal_rejected` | 22 |
| `revalidation_failed` | `proposal_rejected` | 16 |
| `superseded` | `proposal_rejected` | 4 |
| `vetoed` | `proposal_vetoed` | 4 |
| `recovery_unresolved` | `proposal_outcome_unresolved` | 3 |

Every retained zero-terminal history is in a journey that damages, restores
or interrupts a window. Splitting the journeys that way:

- **Ordinary intake:** the 42 ordinary journeys with retained rows hold 51
  windows, and all 51 have exactly one typed close, on both platforms (20
  `auto`, 31 `familiar_review`). The earlier packet's 53 is these 51 plus two
  lifecycle journeys that close `applied` *(inference from the counts)*.
- **Damaged, restored or interrupted windows:** 25 journeys on macOS and 24
  on Windows, with 28 and 27 retained windows. Fourteen have one typed close.
  Fourteen on macOS and thirteen on Windows have none. The outcome of every
  such window is identical in both local runs and in the hosted Windows state.
- **One more held window is not in the retained rows.** The journey
  `restored-fresh-intake-lost-reply` retains no audit capture. Its test source
  opens a window, loses the pending file, passes the deadline and stages a
  fresh replacement, and never sends the superseding rejection. So its
  original window ends opened and unclosed on every platform. The true
  zero-terminal count is therefore at least fifteen on macOS and fourteen on
  Windows.

One retained history has two openings and no terminal
(`post-marker-duplicate-opening`). No retained history has more than one
terminal.

### Histories with zero terminals

Every original lifecycle window is staged at 00:00:00Z on the fixture clock
with a one-hour veto window, so its deadline is 01:00:00Z. Replacement windows
are staged later and have later deadlines. The table gives where the
clock stood when the journey ended. Zero terminals is the asserted outcome in
each of these tests; none of them is a test failure.

| Journey | Clock at end | Why there is no close | What can close it at this tuple |
| --- | --- | --- | --- |
| `audit-lifecycle-real-claim-missing-ward-true` | at the deadline | Interrupted apply, Ward removed; the claim is quarantined | The owner command. Shown by `audit-lifecycle-owner-close-missing-ward`. |
| `audit-lifecycle-lost-claim-partial-target` | at the deadline | Interrupted apply, claim lost, target partly written | The owner command. Shown by `audit-lifecycle-owner-close-partial-target`. |
| `lost-after-deadline`, `restored-without-veto`, `restored-transient-read`, and the original windows of `restored-replacement-predates-deadline` and `restored-fresh-intake-lost-reply` (the last read from the test source; no rows retained) | after | Window restored from its replay copy after owner visibility was interrupted; the daemon holds it | Owner supersession with fresh intake, per Val's 2026-12-03 decision. Shown by the three `restored-supersession-*` journeys. |
| `audit-lifecycle-orphaned-opening` | after | Orphan whose receipt is at or before the store durability marker, so the automatic close excludes it | The owner command, as a pre-marker history. Shown only in-process; no daemon journey. |
| `post-marker-duplicate-opening` | after | Two openings; the census reports `inconsistent_history` | Nothing, by decision 4.4: an integrity incident is not a close. |
| `audit-lifecycle-expired-claim-name` | after, by 1 s | Untouched staged bytes under a claim name; quarantined | **Nothing.** The owner command would refuse it *(inference from the source; not executed)*, and the owner restore path of decision 4.5 does not exist. |
| `wrong-replay-bytes` | after | Orphan whose retained replay copy fails its digest | **Nothing.** The automatic close requires that no replay row exists, and the owner command would refuse a post-marker window with a replay copy *(inference from the source; not executed)*. |
| `audit-lifecycle-malformed-pending`, `audit-lifecycle-malformed-claim`, `audit-lifecycle-unprovable-intent` | before; the clock never moves | Quarantined at the first scheduler pass | Not yet due. These three journeys end before their deadline, so they show nothing about a post-deadline close. |
| The replacement window of `restored-replacement-predates-deadline` | before | A fresh window with a later deadline | Not yet due. |

### The six histories that had zero terminals at `a88b603d`

| History | At this tuple |
| --- | --- |
| Interrupted claim with Ward removed (`audit-lifecycle-real-claim-missing-ward-true`) | **Closed only by the owner command.** Its own journey still ends held. `audit-lifecycle-owner-close-missing-ward` builds the same history and closes it once as `recovery_unresolved`, written by `owner:local-ipc`. |
| Orphaned opening (`audit-lifecycle-orphaned-opening`) | **Still held** in its own journey, which now models a pre-marker store and runs past the deadline. The post-marker form of the same damage is **closed automatically** as `revalidation_failed` in the new journey `post-marker-audit-only-orphan`. The pre-marker form is closable only by the owner command, which no daemon journey shows. |
| Expired claim name (`audit-lifecycle-expired-claim-name`) | **Still held**, past its deadline, with no path to a close. |
| Malformed pending (`audit-lifecycle-malformed-pending`) | **Still held.** The journey ends before its deadline. No automatic close exists for it after the deadline *(inference from the source; not executed)*. |
| Malformed claim (`audit-lifecycle-malformed-claim`) | **Still held.** The journey ends before its deadline. Neither the automatic close nor the owner command would take it afterwards *(inference)*. |
| Synthetic intent (`audit-lifecycle-unprovable-intent`) | **Still held.** The journey ends before its deadline. The owner command would probably refuse the injected row under Threads rule H6 *(inference)*. |

The two closes that are new since `a88b603d`:

- **Automatic, `revalidation_failed`.** `post-marker-audit-only-orphan` has no
  terminal before the deadline and exactly one `proposal_rejected` /
  `revalidation_failed` after it, with a null approver. The row is unchanged
  across two restarts. This is the first case of option A (Coven pull request
  1894, on Coven main).
- **Owner command, `recovery_unresolved`.** Three journeys end with one
  `proposal_outcome_unresolved` row written by `owner:local-ipc`. The reply is
  `outcome: unknown_may_have_been_written`, and a repeat returns the same
  audit row as idempotent. In two of the three, on macOS, a TCP caller gets
  403; that probe is Unix-only and is not in the Windows artifact. The target
  bytes are the same
  before and after the close in all three, including the partly written
  target. One of the three closes a window held across a rollback to the
  v0.2.0 store and an upgrade.

## Stage 3: per criterion

Line numbers below are at Coven `61471a00` (`crates/coven-cli/src/`) and
Threads `9484d5b` (`crates/coven-threads-core/src/`).

### Criterion 1: RFC round-trip

**Shown, with one wording question for Val.**

- §6 of `specs/PHASE-5-APPROVAL-SEMANTICS.md` is byte-identical at Threads
  `7b5a9e68` and `9484d5b`. The only change to the file is in §4, which gains
  28 lines.
- All eight §6 decisions still map to the type or predicate the earlier packet
  named. None is orphaned.
- The core suites pass at the pinned rev: 334 tests on Rust 1.99.1 locally,
  and hosted Threads CI on 1.88.0. The nine covering tests the earlier packet
  named all exist and pass.
- The earlier bounds stand. Decision 3's forward-only rule is vacuous because
  no promotion code exists, and decision 5 is an external process decision.

The question is new at 0.3.0. Decision 2 lists five close reasons and three
terminal events, and decision 8 names one detail type,
`ProposalWindowCloseAuditDetail`. The implementation now has a sixth reason
(`recovery_unresolved`), a fourth terminal event
(`proposal_outcome_unresolved`) and a second detail type
(`OwnerAttestedCloseAuditDetail`). They are specified in §4 of the same
document and not mentioned in §6. The §6 rules about delayed apply, a reason
on the close and one terminal per opened window still hold. The enumerations
in decisions 2 and 8 are exceeded. Whether that contradicts §6, and whether
§6 should name the sixth reason, is Val's reading; `specs/` is a protected
path.

One covering test is narrower than the implementation.
`window_close_reason_tags_are_stable` still lists five tags; the sixth is
asserted in `tests/owner_attested_close.rs`.

### Criterion 2: Gate-4 fail-closed

**Shown, without route-by-route execution.**

- The four targets pass at first attempt on macOS, Linux and Windows.
- All 51 retained ordinary windows end in one typed close. All 16 `applied`
  closes follow an apply-intent row and record `replay_hash_matched: true`.
- The decision function runs the same live checks in the same order as at
  `a88b603d`: identity revalidation, the regression gates, live tier and
  policy, then the final commit and final bytes. `proposal_scheduler.rs` is
  byte-identical.
- One hold is new. A window restored from its replay copy is marked
  `visibility_interrupted`, and no apply path proceeds while that mark is set.

Two writers now append a terminal without going through the decision
function. Neither can apply:

- The scheduler's orphan settlement (`api/window_recovery.rs:136-221`) writes
  only `proposal_rejected` / `revalidation_failed`.
- The owner command (`api/owner_outcome_unknown.rs:68-404`) writes one audit
  row and deletes the window's replay copy and reservations. It loads no
  workspace and no Ward config, and the retained target bytes are unchanged
  across it. Its owner value can be built only from a connection accepted on
  the owner socket (`daemon.rs:6905-6909`), so in-process callers and TCP get
  403 *(read from the source; the TCP case is also retained for two macOS
  journeys)*. The ordinary audit writer refuses the event (`api.rs:15962-15965`).

One path widened. An owner may reject a restored window as `superseded` after
its deadline, once a fresh replacement window exists. It is a rejection and
applies nothing.

The reading that only the socket dispatch constructs the owner connection
comes from a name search. The repository's own guard test for it was not run
in this rehearsal.

### Criterion 3: descriptor, not authority

**Not shown.** Val placed Castle sync (`/host/*`) inside this criterion on
2026-11-30, with two conditions and a daemon-boundary regression for each.
Neither condition is implemented at this Coven:

- `host_sync.rs` is byte-identical to `a88b603d` (blob `26be27b7`). `/host/init`
  refuses only a root that overlaps the daemon home
  (`host_sync.rs:429-438`).
- The pinned `coven-host` `e455ee4e` has the same `src/lib.rs` as the old pin.
  Its exclusion list does not name `SOUL.md`, `IDENTITY.md` or `ward.toml`,
  and `ward.toml` is an accepted sync path.
- No test at this Coven covers either condition.
- The two fixes are open drafts: Coven pull request 1929 and `coven-host` pull
  request 42. Coven issue 1901 is open.

The dispatch census was rerun by the earlier packet's method.

| | Coven `a88b603d` | Coven `61471a00` |
| --- | --- | --- |
| Router `match` span in `api.rs` | lines 1004-1623 | lines 1047-1688 |
| Arms | 87 and the default | 88 and the default |
| `INSERT INTO ward_audit` sites | 13 | 14 |

One arm was added, none removed, and no arm header was edited. Write paths
the earlier census did not have:

| Path | Guard | Writes |
| --- | --- | --- |
| New arm `POST /threads/proposals/{id}/close-outcome-unknown` (`api.rs:1285`) | Owner socket only; TCP and in-process callers get 403 | One `ward_audit` row; deletes the window's replay copy and reservations; no file |
| `POST /familiars/{id}/edits` with `freshIntakeFor` | Owner-local IPC | Stages a replacement proposal for a restored window: a pending file, a `proposal_submitted` row and a replay copy. It cannot reach direct apply. |
| `GET /threads/proposals` and `GET /threads/proposals/{id}` | Owner-local IPC, as before | A read that can now write: it restores a lost pending file from the replay copy and sets the hold mark. No `ward_audit` row. |
| The scheduler, on no arm | None needed; it takes no request input | An automatic `proposal_rejected` / `revalidation_failed` for a proven post-marker orphan. On every pass it also runs the same pending-file restore and hold mark as the two reads above (`api.rs:11752`). |
| `POST …/reject` by the owner | Owner-local IPC, as before | Runs the same restore before it decides (`api.rs:9034`) |
| Every scheduled submission | Unchanged | Now also writes a replay copy of the staged envelope to the store (`threads_gate.rs:1735`); a terminal append deletes it (`api.rs:16051`). The table does not exist at `a88b603d`. |

Each of these is daemon-owned and none takes authority from a client field.
The census is still static and text-based, with the earlier packet's limit: a
writer that reaches a protected surface without naming Ward or Threads is
found only by reading the arms.

### Criterion 4: audit completeness

**Not met.**

- In ordinary intake, all 51 retained windows have exactly one typed close,
  on macOS and Windows. The retained rows cannot reveal an ordinary window
  with no close; see [Stage 2](#stage-2-replay). No retained history has more
  than one terminal.
- Two kinds of damaged window that had no close at `a88b603d` now have one:
  the proven post-marker orphan, automatically, and the interrupted apply, by
  the owner command.
- Two histories are past their deadline with no path to a close:
  `audit-lifecycle-expired-claim-name` and `wrong-replay-bytes`. A third,
  `post-marker-duplicate-opening`, also has none, by decision 4.4: it is an
  integrity incident and is not meant to close.
- Three journeys end before their deadline (malformed pending, malformed
  claim, synthetic intent), so they give no evidence about a close.
- The owner close of a pre-marker orphan is shown only in-process. The unit
  test `a_pre_marker_orphan_may_be_closed_by_the_owner` passes at this Coven,
  as does the test that keeps a pre-marker window with retained evidence out
  of that path. No daemon journey performs this close.

Val's 2026-11-30 decision counts option A only once the eight lifecycle
journeys of Coven pull request 1850 close as the options memo's §7 says.
Against that table:

| Journey | Memo §7 expectation | At this tuple |
| --- | --- | --- |
| Live window | No terminal before the deadline | As expected; it then applies once |
| Interrupted claim, Ward intact | Applied once | As expected |
| Interrupted claim, Ward removed | Held | Held, and now closable by the owner command |
| Synthetic intent | Held | Held, but the journey ends before the deadline |
| Malformed claim | Held *(the memo's inference)* | Held, but the journey ends before the deadline |
| Expired claim name | Held, unless the reconciler can show no applying state | Held past the deadline |
| Orphaned opening | One `revalidation_failed` after the deadline | Not in this journey, which is now pre-marker and held. Shown by `post-marker-audit-only-orphan`. |
| Malformed pending | One `revalidation_failed` or `evidence_diverged` | **Not shown.** Held, and the journey ends before the deadline. |

Whether `wrong-replay-bytes` belongs to option A is a reading. The memo's rule
is "orphaned or untrusted (staged bytes gone) → `revalidation_failed`". Coven
implements it only when no replay row exists at all, and this window keeps a
corrupt one.

### Criterion 5: `evidence_replay_hash`

**Shown; byte values were not retained for ordinary journeys.**

- The submission's 32-byte `evidence_replay_hash` equals the opening's
  `evidence_replay_hash_hex` in every retained window: 79 of 79 on macOS and
  78 of 78 on Windows.
- Every typed close on the five original reasons obeys the core rule: 62 of
  62 on each platform. `applied` records `true`, `evidence_diverged` and
  `revalidation_failed` record `false`, and `vetoed` and `superseded` record
  null.
- The divergence journeys pass on all three platforms.
- The hash is still re-derived at every load (`proposal_scheduler.rs:86-89`),
  and the final-commit and final-bytes checks are unchanged.

The three `recovery_unresolved` closes record a null replay result. That is
the core rule for this reason (R2, `audit.rs:791-794`): an owner-attested
close is not a deadline revalidation and claims no replay outcome.

### Criterion 6: `min_visible`

**Not shown.** Val accepted this criterion only on qualified Cave runs, and
there is none at this producer.

Cave main at 09:08 UTC is `55f602c0c15ad8dd866b857112b791c302198ae6`. It
moved twice during the rehearsal and the pin did not change. Its
`tests/threads-live-daemon/compatibility.json` pins:

| Field | Cave main today | Repin this tuple would need |
| --- | --- | --- |
| `covenCommit` | `b07935f013e549f2225f74c55771d2c59261d32f` | `61471a00bdb95259280c5ac465d23c83e6a36069` |
| `threadsCommit` | `7b5a9e688bff46bf9093e6065820921d119c4747` | `9484d5b65e1fbac695c293858e10635521fe819f` |
| `cargoLockSha256` | `3a98b6dfb9d79b28a9c3f7da57278fd59906abc90bb322773b73e9abe65ff9d0` | `8e5dfc448e04380365ccd2b754f45b8fe99f7f219d1e791a0ec0423c78fef866` |

The pinned producer `b07935f0` is an ancestor of the tuple's Coven, 239
commits behind. Nothing in Cave was changed. A real repin would name a Coven
commit that is on Coven main, which this pull request head is not yet.

**Local dry run, not a qualified Cave run.** To see whether the repin would
work at all, Cave's three live-daemon journeys were run locally in a scratch
clone of Cave at `5337266c` with those three values written to its
`compatibility.json`. That clone is two commits behind Cave main. Neither commit changes the pin
or the harness files, though one changes `pnpm-lock.yaml`. Nothing was
pushed.

- Cave's builder accepted the Coven checkout, the lockfile hash and the
  resolved Threads rev, and built the clock-enabled daemon.
- **First attempt: 3 of 3 failed** with "Owned fixture process did not become
  ready". The daemon had started and answered its health and test-clock
  routes. Cave's own development server was still compiling `/proposals` when
  the harness's 60-second readiness limit expired, on a machine with a load
  average near 60. Part of that load was this rehearsal's own compile of the
  in-process tests, which overlapped both attempts. No journey ran.
- **Second attempt: 3 of 3 passed**, with the same built daemon and no change
  to the fixture. The first journey holds the pending window with its veto
  control enabled at 1799 seconds, leaves the target untouched at 1800, and
  shows the daemon-confirmed `applied` result at 7201 seconds.

This shows that the harness can drive this producer. It is not acceptance
evidence: by Cave's own rule a pass after a failed first attempt never
qualifies, the run was local and on Chromium only, and the pin was edited by
hand. Criterion 6 still needs the reviewed repin and a hosted dispatch.

The daemon side is as before. The fixture configures `min_visible_seconds =
60`, and `audit-lifecycle-live-settlement` asserts the earliest close at 60
seconds and the deadline at 3600 before it advances the clock.

Cave issue 6723, which asks Cave to show the new close as "outcome unknown,
may have been written", is open. Until it lands, Cave has no display for the
fourth terminal event.

### Criterion 7: label/variant mapping

**Shown, within the tier-load bound.**

- All 17 tier-load cases are retained on macOS and on Windows. Four valid
  mappings return 200. Thirteen mismatched ones return 500
  `ward_config_invalid`.
- `ward.rs` is byte-identical to `a88b603d`. `compiled_approval_tiers` still
  runs from `validate` at load (`ward.rs:450`).

### Criterion 8: advisory probes

**Shown as separation only.**

- `output-auto-advisory-isolation`, `output-auto-regression-gates` and
  `output-auto-floors` pass on macOS and Windows.
- Core `identity_invariants.rs` is byte-identical. `AdvisoryProbes` is still
  its own type.
- Coven has no `advisory_probes` reference at either tuple and emits only
  `probes`. So the separation holds because no advisory block exists to mix,
  as in the earlier packet.

## Stage 4: gaps

Each row is a criterion not fully shown at this tuple. A prerequisite that
needs Val or another owner is recorded here and was not acted on.

| # | Gap | What would show it | Owner | Next command |
| --- | --- | --- | --- | --- |
| 1 | §6 does not name the sixth close reason, its event or its detail type | Val's reading of §6 against §4. If Val wants a line in §6, a reviewed change to `specs/`, which is a protected path. | Val | `git diff 7b5a9e68 9484d5b -- specs/PHASE-5-APPROVAL-SEMANTICS.md` |
| 3 | Coven accepts a Castle root that overlaps a familiar workspace | Coven pull request 1929 on Coven main, with its daemon-boundary regression, then a census rerun | Coven owner; Val reviews | `gh pr view 1929 -R OpenCoven/coven` |
| 3 | Castle sync does not exclude `SOUL.md`, `IDENTITY.md` or `ward.toml` | `coven-host` pull request 42 merged, Coven's `coven-host` pin moved to it, and a daemon-boundary regression in Coven | `coven-host` owner, then Coven owner | `gh pr view 42 -R OpenCoven/coven-host` |
| 4 | Malformed pending has no close after its deadline, and its journey never reaches the deadline | The rest of option A (Coven issue 1899), with the journey advancing the clock past 3600 | Coven owner | `cargo test --locked -p coven-cli --features threads-test-clock --test threads_e2e -- audit_lifecycle_cases --test-threads=1` |
| 4 | `audit-lifecycle-expired-claim-name` is held past its deadline with no path | The owner restore path of decision 4.5 (Coven issue 1900), with a daemon journey | Coven owner | the same lifecycle command |
| 4 | `wrong-replay-bytes` is held past its deadline with no path | A ruling on whether a window with a corrupt replay copy is option A's, then the implementation | Val, then Coven owner | the same lifecycle command |
| 4 | The malformed-claim and synthetic-intent journeys end before their deadline | Each journey advancing past 3600 and asserting the held state, or the owner command's refusal, there | Coven owner | the same lifecycle command |
| 4 | The owner close of a pre-marker orphan has no daemon journey | A daemon journey that closes `audit-lifecycle-orphaned-opening`'s history through the owner socket | Coven owner (Coven issue 1949) | the same lifecycle command |
| 6 | No Cave run at this producer | A Cave repin to the three values in [criterion 6](#criterion-6-min_visible), then a dispatch of Cave's "Threads live acceptance" workflow on all three browsers | Cave owner, after Val chooses the Coven head | `gh workflow run threads-live-acceptance.yml -R OpenCoven/coven-cave --ref <repin branch>` |
| 6 | Cave has no display for the fourth terminal event | Cave issue 6723 | Cave owner | `gh issue view 6723 -R OpenCoven/coven-cave` |
| all | The hosted macOS daemon job did not run for this tree. It runs on `push` only. | The job's result once the commit is on Coven main | Coven CI, after Val merges pull request 1951 | `gh run list -R OpenCoven/coven --branch main --workflow ci.yml --limit 3` |

### Entry conditions of the real requalification

The goal on #91 starts only when four conditions hold. Read from GitHub at
2026-12-10 08:40 UTC:

| Condition | State |
| --- | --- |
| (a) Coven issues 1899, 1900 and 1901 merged on Coven main | **No.** All three are open. Only the first case of 1899 is on main (pull request 1894). Nothing implements 1900. The 1901 fixes are drafts. |
| (b) #144 merged, and Coven pins a reviewed Threads revision containing it | **No.** #144 is open and #148 is a draft. Coven pull request 1951 is unmerged and its pin is marked a draft pin. |
| (c) The #111 and #110 windows ended, or Val recorded exceptions | **Partly.** The #111 declared window ended 2026-12-08 00:00 UTC. The #110 window ends 2026-12-12 12:00 UTC. |
| (d) Val chose the tuple's Coven head | **No.** |

So a real requalification cannot start today. The order that unblocks it is:
Val's decisions on #144, then the Coven pull request 1951 merge, then Coven
issues 1899, 1900 and 1901, then the Cave repin and dispatch.

## Evidence retained

The evidence is private, in the directory `requal-rehearsal-20261210` of the
maintainer's Threads evidence store. It has its own Coven, Threads and Cave
clones and its own Cargo target directories.

| Item | Identity |
| --- | --- |
| `state-run1-four-targets.tar.gz` (158 journeys, daemon state and manifests) | SHA-256 `c2ec7e15958b3a8273414d2aae44655137eb8fdea12a8f7626d2dc01cb1bc7d7` |
| `state-run2-lifecycle-serial.tar.gz` (25 journeys) | SHA-256 `1fde658a1ded85e597d65a0ec02f1baa0afc597fabf82104bb09ae51e936b242` |
| Hosted Windows artifact `threads-daemon-windows-feature-228c4c56…-48479527503-1` (132 journeys) | Artifact 16370957121, SHA-256 `53e6c60964552cf0045eade7a0663bb9eadf55e3668c5311128ca0cc4d91a048`. GitHub deletes it on 2026-12-24; a copy is in the evidence directory. |
| `replay/replay.py` | SHA-256 `fdef21b4d56c2f4b6b5d72e492a25232c8bfc22363aa973137a7fd34e35badd9` |
| `logs/01` to `logs/06` | Build, four targets, serial lifecycle, Threads core, both Cave dry-run attempts, and both attempts at the in-process owner-close tests |
| `cave-dryrun-test-results.tar.gz` (both Cave dry-run attempts) | SHA-256 `6418510449b41dc87fdf12f1b31a9dfad7df6ebcdeb76ff28443b308a32dfb8e` |
| `hosted/` | The Linux and Windows job logs and the run and merge-commit records |
| `analysis/` | The criterion 3 census, the code trace for criteria 1, 2, 5, 7 and 8, the zero-terminal journey trace, and the independent review, each with its scripts and raw output |
| `gh/` | The tuple record, the issue and packet text the criteria were taken from, Cave's pin files, and the 09:08 UTC re-check |

To repeat the replay over any retained state:

```sh
python3 -I replay/replay.py <artifact-root> <label> replay/out
```

It prints the window, close and zero-terminal counts above and writes one
JSON and one text file per label.

## Independent review

One independent reviewer compared this record with the retained evidence
before it was published. It recounted the windows, terminals and closes from
the raw rows for all three states, recomputed the archive hashes, and read
every cited source line. It confirmed the statuses, the tuple, the test
results and the counts, and it changed no status.

It found two things the first draft got wrong, both corrected above. The
draft missed the held window of `restored-fresh-intake-lost-reply`, which
retains no rows. And it called ordinary intake "complete" when the retained
rows cover only journeys that assert a close. It also asked for seven smaller
corrections, all applied: the scope of the TCP refusal, two unmarked
inferences, three write paths missing from the criterion 3 table, the check
count, the line-ending difference in the hosted lockfile hash, two wording
slips in Stage 2, and a retained copy of the final tuple re-check.

The reviewer did not check the cause of the red compatibility check on #148,
the mapping of each §6 symbol, the line-level identity of the final-commit
checks, or any Linux journey outcome, since no Linux state is retained.

## Limits

- **This is a rehearsal.** The Coven side is an unmerged pull request head and
  the Threads side is a draft head. If either changes before it lands, this
  evidence describes the recorded tuple and nothing later.
- **macOS and Linux differ in what is retained.** Daemon state is retained for
  macOS (local) and Windows (hosted). Linux evidence is the job log's counts.
- **The local run was on a busy machine**, with a load average of 50 to 60. It
  passed at first attempt; it is not a reliability measurement.
- **The source traces are static.** The criterion 3 census compares arm text
  and counts patterns. The traces for criteria 1, 2 and 5 read source and ran
  nothing. Statements marked *(inference)* were not executed.
- **`coven-host` was read from Cargo's local checkout** at the pinned rev, not
  from a fresh clone. The `familiar-contract` pin also changed since
  `a88b603d` and was not read.
- **The store migration to `current_v030` was not traced.** One journey
  exercises it end to end (`audit-lifecycle-owner-close-upgraded-store`).
- **Audit rows are retained only where a journey asserts a typed terminal or
  captures a lifecycle step.** The ordinary-intake figure of 51 of 51 cannot
  reveal an ordinary window with no close, and one held lifecycle window
  (`restored-fresh-intake-lost-reply`) is known only from the test source.
- **The tuple can still move.** Coven draft pull request 1980 is open against
  the same consumer branch as pull request 1951.
- **Byte values are retained only for the lifecycle journeys.** For ordinary
  journeys the replay checks hashes and rule conformance, not bytes.
- **Nothing here is route-by-route execution** of every `ApprovalPath`, as in
  the earlier packet.
