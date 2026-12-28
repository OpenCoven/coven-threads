# Phase requirements conformance review

**December 13, 2026.** This record checks every normative statement in the Threads specifications against the code and tests that should satisfy it, across all phases. It is evidence for [#91](https://github.com/OpenCoven/coven-threads/issues/91). It accepts nothing, closes nothing and changes no status in [the delivery ledger](../phases.md) or [Phase 5 readiness](../phase-5-readiness.md). Val owns [coherence acceptance](https://github.com/OpenCoven/coven-threads/issues/13).

The row-level table is [2026-12-13-phase-requirements-conformance.tsv](2026-12-13-phase-requirements-conformance.tsv): one row per statement, with its source line, the quoted text, its owner, the enforcing code, the test, what that test asserts, a status and the recheck result.

## Scope and revisions

| Source | Revision |
| --- | --- |
| Threads | main `38e74427c7497ed1024af9bb2721ddc104ff201e` |
| Coven | `f2cba7883c60269a986da37e01cbe8a2b6dda577`, the commit `e2e/compatibility.toml` pins. Coven main `e82c076c` was compared where a row says so. |
| Cave | main `f3c5271c91e4f3a300cbd89f9fce007b99b7cba4` |
| `coven-host` | `e455ee4e41d4add8baf0da12488c4817ccd65a8f` |
| `familiar-contract` | `6198e167bf7097e8f380368a0ce3bb3a99041a1c`, the revision Coven pins |

Statements were taken from `specs/PHASE-0-DESIGN.md`, `specs/PHASE-3-PORTABILITY.md`, `specs/PHASE-4-CAVE-SURFACES.md`, `specs/PHASE-5-APPROVAL-SEMANTICS.md`, `specs/PHASE-5-SOLO-MAINTAINER-REVIEW.md`, `specs/AUTOMATION-AUTHORITY-PROFILE-v1.md`, RFC-0001 as pinned by `familiar-contract`, and the Phase 1 and Phase 2 scope in [the delivery ledger](../phases.md). A statement is a row when it uses MUST, SHALL, MUST NOT, or states a contract in the indicative ("The daemon calls…").

Statuses:

| Status | Meaning |
| --- | --- |
| met | Code enforces it and a test asserts it. |
| partly-met | Enforced but untested, tested only in part, or true for some paths. |
| unmet | No code does it. |
| contradicted | Code does something else. |
| not-verified | Not checked; the row says why. |
| human | A human or process decision, not code. |
| superseded | A later normative source replaced it, under the precedence in [AGENTS.md](../../AGENTS.md). |

## Method

Four agents extracted and judged the rows by reading code, specs and tests. Nothing in the extraction was built or run. A checker confirmed every quote at its cited line, every cited file and line, and every named test.

Every row not marked met or human was then rechecked by one of two independent agents briefed to refute the status, together with a random 10% of the met rows (seed `20261213`). Human rows record a decision or process and were not rechecked. The lead rechecked 13 rows directly, two of them by running the reference validator. Of 266 rows rechecked, 16 changed status; each change is recorded in the TSV's `recheck` column. One of the 32 sampled met rows was downgraded (P4-005).

Separately, 23 authority refusals in the reference validator `profiles/automation-authority/v1/validator.mjs` were chosen for mutation, one at a time, with the profile's 32 tests and 133 vectors run against each; 22 were applied. Section [Mutation](#mutation) gives the results.

## Scoreboard

| Group | Rows | met | partly-met | unmet | contradicted | not-verified | human | superseded |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Phase 0 (`P0`) | 76 | 34 | 23 | 6 | 2 | 3 | 1 | 7 |
| Phase 1 (`P1`) | 6 | 3 | 3 | 0 | 0 | 0 | 0 | 0 |
| Phase 2 (`P2`) | 9 | 5 | 3 | 1 | 0 | 0 | 0 | 0 |
| Phase 3 (`P3`) | 17 | 7 | 8 | 0 | 1 | 0 | 0 | 1 |
| Phase 4 (`P4`) | 145 | 95 | 35 | 3 | 7 | 1 | 4 | 0 |
| Phase 5 (`P5`) | 111 | 75 | 20 | 1 | 3 | 1 | 11 | 0 |
| Phase 5 solo-maintainer review (`SM`) | 52 | 7 | 2 | 0 | 0 | 0 | 43 | 0 |
| Automation authority profile (`AA`) | 123 | 77 | 38 | 2 | 4 | 2 | 0 | 0 |
| RFC-0001 Ward and audit (`RFC`) | 78 | 23 | 26 | 8 | 14 | 5 | 2 | 0 |
| **All** | **617** | **326** | **158** | **21** | **31** | **12** | **61** | **8** |

By owner, the 52 unmet or contradicted rows split as Coven 26, Threads 15, Cave 10 and one human decision (the license line, P0-001).

## Findings by risk

Each finding names its rows, or says it has none. "Read" means established by reading code; "run" means a command reproduced it. A finding is ranked by how directly it contradicts an authority rule; whether it can be reached at runtime today is stated separately, because several cannot.

### Higher

1. **Network scopes accept loopback, private and link-local addresses** (AA-047; Threads; run). The profile requires "an exact non-local DNS host". The reference refuses only `localhost`, `0.0.0.0`, `*` and characters outside `[a-z0-9.-]` (`validator.mjs:566-573`), and the Rust port does the same (`request.rs:130-146`); the schema only requires a non-empty string. Run against a valid request, `127.0.0.1`, `10.0.0.1`, `192.168.1.1`, `169.254.169.254` and `x.localhost` all passed scope validation. No vector covers it. Not reachable through Coven today: its trusted-authority launch refuses any scope that is not a filesystem scope (`automations/trusted_authority.rs:1029-1031`).
2. **Cave writes a new familiar's contract files itself** (P4-005; Cave; read). `POST /api/familiars` writes `SOUL.md`, `IDENTITY.md`, `ward.toml` and `MEMORY.md` to disk and edits `familiars.toml` (Cave `src/lib/server/familiar-contract-files.ts`, `src/app/api/familiars/route.ts`), and the daemon takes those bytes as the first baseline. Phase 4 §6 forbids a UI write path that bypasses the daemon, and RFC-0001 expects a principal-authorized genesis write (RFC-014, unmet). Reachable today.

### Medium

3. **The profile is ambiguous about what makes a recurring consumption a replay** (AA-076, AA-096; Threads; read). The profile says recurring consumption "carries the exact per-run request/decision/occurrence/run/attempt/fence binding", then "The same occurrence/run consumption cannot be appended twice", and at dispatch requires "that the current recurring occurrence has not already consumed the approval". The reference (`validator.mjs:2032-2039`, `2650-2657`) and the Rust port (`lifecycle.rs:504-524`, `dispatch.rs:791-805`) key the replay check on the whole binding, so a new attempt, fence or request for one occurrence and run consumes the approval again, up to its `max_uses`. Under the occurrence-and-run reading that is a contradiction; under the full-binding reading it is not. Which reading holds is Val's decision. Coven has no approval-lifecycle consumer yet (AA-074).
4. **An R4 request marked new or imported is sent for approval instead of rejected** (AA-055; Threads; read). The new-or-imported branch runs before the risk branches (`validator.mjs:1131-1136`, `evaluate.rs:241-245`), so R4 without protected-owner policy returns `requires_approval`, where the profile says it "otherwise rejects". Dispatch still requires a `protected_owner` signature, which bounds the effect.
5. **Coven's Ward is not the RFC-0001 Ward** (RFC-002 to RFC-008, of which RFC-007 is partly-met; RFC-013, RFC-017, RFC-038, RFC-046, RFC-049; Coven; read). Coven loads the Phase 2 `ward.toml` shape, refuses `[protected].invariants`, does not require the four RFC protected files, and does not check that the Ward lists itself as protected at Gate 1 or Gate 4. Coven still refuses any proposal that changes the Ward control file (`api.rs:6160-6185`), so `ward.toml` itself is not reachable through proposals. Under the precedence in AGENTS.md the RFC outranks the Phase 5 decision not to revive the v0.1 table shape, so these rows are contradicted, not superseded. Resolving that is a decision for Val: amend the RFC's adoption record, or change Coven.
6. **Audit attestations are never verified** (RFC-053, RFC-055, RFC-056, RFC-066, RFC-070; Threads; read). A memory admission's `source_attestation` is checked only for being non-blank (`audit.rs:600`); nothing resolves it to a committed event, re-checks the referent's hashes, or verifies a log end to end. A loop-originated admission has no `principal_authorization` field.
7. **Criterion 2 lacks stale-authority journeys for three approval paths** (no row: the criterion is in [Phase 5 readiness](../phase-5-readiness.md); Coven; read). At the pin, no real-daemon journey shows HumanApproval, HumanApprovalWithRationale or AutoRegression without a veto refusing stale authority at the final commit. HumanApprovalWithRationale has no matching journey either. [Coven #2036](https://github.com/OpenCoven/coven/issues/2036) and its draft pull request add the two human paths.
8. **A same-user process can stop or restart the daemon** (P0-028; Coven; read). `coven daemon stop` and `restart` verify the daemon process but not the caller (`main.rs:5618-5662`, `daemon.rs:3888-3930`). The design says the familiar's process must not restart the authority process. Whether a familiar's harness sandbox already prevents the call was not checked.

### Lower

9. **Thread and strand IDs change on every daemon read** (no row: found in recheck, and no requirement says IDs are stable; Coven; read). `threads_gate.rs:604` and `615-627` create a fresh random `ThreadId` and `StrandId` each time the weave state is built, so a thread ID from one read cannot match the next. Coven has no lookup by thread ID at the pin; Cave's thread and strand routes and per-thread audit lineage would find nothing in daemon mode. Not confirmed by a run.
10. **Hashes in JSON are byte arrays** (P3-010, RFC-067; Threads; read). `contract_hash`, `weave_hash` and `entry_hash` are `Vec<u8>` and serialize as number arrays, where the specs show `b3:` strings and the RFC requires 64-character hex.
11. **Daemon weaves cannot be imported** (P0-036; Coven and Threads; read). The daemon's serialization marker commits to a private contract string, so `import_weave` would refuse a weave the daemon exported.
12. **§6 of the approval semantics lists five close reasons** (P5-090, Threads; P5-103, Coven; read). §4 and the code have the sixth, `recovery_unresolved`, with its own event and detail type. Already listed for Val.
13. **Cave surface contracts differ from Phase 4** (P4-020, P4-078, P4-102, P4-109, P4-113, P4-114, P4-118, P4-123; Cave; read). Among them: the weave list is one flat array, not `{weaves, degraded}`; a corrupt pending file's bytes are not inspectable; a daemon timeout discards last-known state instead of showing it stale; violations are not logged in development.
14. **Compaction safeguards C1 to C6 are not implemented** (P0-037 to P0-042; Coven; read). Inherited by reference from the earlier design, never claimed delivered. Coven's "compaction ledger" records SQLite `VACUUM`, not context compaction.
15. **Retention refuses a held window in a captured scenario** (no row: found by the reverse search; Threads; read). `qualifyTerminalCaptures` (`scripts/lib/daemon-window-terminals.mjs`) requires each census window to be `typed_terminal_recorded` with exactly one terminal. Phase 5 allows a restored opening to stay held. No current captured scenario has one.
16. **The license line** (P0-001). The design says Apache-2.0; `LICENSE` and `Cargo.toml` say MIT. Already recorded as a maintainer decision.

## Mutation

Each mutant disabled one refusal in the reference validator. "Killed" means the profile tests or the vector runner failed.

| Result | Rows |
| --- | --- |
| Killed (18) | AA-006, AA-014, AA-018, AA-026, AA-030, AA-034, AA-053, AA-056, AA-058, AA-072, AA-073, AA-077, AA-078, AA-079, AA-094, AA-108, AA-110, AA-111 |
| Survived, equivalent (1) | AA-011: a second check at `validator.mjs:248` refuses the same unsafe integers |
| Survived, error code only (1) | AA-027: without the shape check the round-trip and length checks still refuse, with a different code |
| Survived, test gap (2) | AA-025: a request signed by a non-principal key carrying the requester's `principal_id` was accepted. AA-028: a signature whose Base64 keeps the canonical shape but does not re-encode to the same text was accepted. |
| Not applied (1) | AA-062: the mutated text occurs twice in the validator, so the harness refused to apply it |

The Rust port has the same two untested refusals. [#162](https://github.com/OpenCoven/coven-threads/pull/162) adds a Rust test for each; with either check removed, its test fails. The reference validator still has no test for either, because that would change `profiles/`.

## Behavior no requirement covers

A reverse search listed 38 behaviors that make authority, evidence or public-contract decisions with no requirement row. The ones that most need a written rule:

- `evidence_replay_hash`, which decides whether a closing window applied or diverged, has no specified domain tag or input format (`surface_regions.rs:186`).
- `WARD_AUDIT_ROLLBACK_V030_SQL` downgrades the audit store and drops the owner-attestation trigger; nothing says who may run it (`audit.rs:3248`).
- Merged veto windows take the larger duration and the larger minimum visibility independently, which can produce a window no region declared (`approval.rs:158`, `326`).
- When several recurring grants match, the first in snapshot order decides (`evaluate.rs:201`), and R0 or R1 with no matching grant degrades or rejects by an unwritten rule (`evaluate.rs:240`).
- All daemon evidence comes from builds with `--features threads-test-clock`, not the default build Coven ships.
- The Rust JSON parser refuses nesting deeper than 2048; the reference has no limit.
- Coven's Threads proposal routes are owner-only over IPC, while some familiar audit and Ward read routes are outside that check. Not verified whether their handlers refuse other transports themselves.

## Corrections made with this record

- [The delivery ledger](../phases.md), Phase 2: "The daemon calls the validator on protected edits" is replaced by what the pinned daemon does (P2-009).

## Limits

- Every status except AA-047 rests on reading. No daemon journey, browser run or Coven test was run for this record.
- RFC-0001 rows use the RFC as `familiar-contract` pins it; the RFC's own conformance suite was read, not run.
- The 10% sample of met rows is 32 rows. One was downgraded, so the met count is an upper bound.
- "human" rows, mostly in the solo-maintainer review, record a process or decision and were not judged.
- Coven, Cave and `coven-host` move independently. The Coven rows describe the pin, not Coven main, unless a row says otherwise.
