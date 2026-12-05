# Criterion 4 engineering evidence for restored windows

Val selected explicit owner supersession and fresh intake on December 3. This packet covers newly opened proposals whose committed staged envelope survived pending-file loss. The original deadline elapsed with matching replay and interrupted owner visibility. Recovery left the proposal inspectable. The authenticated owner staged fresh intake, reviewed both revisions and associated the replacement with the held opening.

## Final review pair

The signed recovery pair is Coven `4de4b3497027fe7aa24dac087225b55fb9d0a3de` and Threads `7c5cf9c84f4a02281ca819327562593f59dfd86a`. The four real-daemon targets passed all 259 tests. All 152 passing scenario manifests identify both commits and the active local Threads override. The committed-graph daemon PR gate passed on tree `895ba003bff88e570f31342981811ade0b8d2e10`, shared by the final commit and its tested parent `ea5c80a7dc5e36676369693a4e7f7586214917de`. The integrated commit preserves both authors’ Windows fixture changes in its history. The final tree exercises the unauthenticated transport on both platforms.

On the first hosted Windows run the fixture expected a TCP response and received OS error 10061. The Windows daemon uses an owner-only named pipe. On the corrected native Windows run the credential-free TCP connection was refused, the owner pipe returned the original revision, and the read-only census confirmed the opening had no terminal row. The hosted capture used merge revision `2120963b4c0614a50ba4d73d2ea867e0d043959f` and the committed dependency graph. The veto, single apply and divergence captures passed independent audit replay. The local Unix run observed HTTP 403. [Native Windows daemon job](https://github.com/OpenCoven/coven/actions/runs/47149678234/job/144407506327)

The private archive `echo-1716-supersession-4de4b349.tar.gz` has SHA-256 `a015d07ca01eb438aab6d23d03a1592dc41fada27c1577f6b9bea9332064e3b1`. It includes the exact-pair fixture captures, Cargo metadata, local replay, Threads gates, daemon gate log, first Windows failure, native Windows result and both replay scripts. To verify the local captures after extraction, run `python3 local/verify.py local/journeys 4de4b3497027fe7aa24dac087225b55fb9d0a3de 7c5cf9c84f4a02281ca819327562593f59dfd86a`. To verify the hosted captures, run `python3 hosted/verify.py hosted/windows-final.zip`.

## Daemon behavior and retained audit rows

The first new daemon regression against Coven `4f241fc441cb2d059325aa6e769c05c7b78290b5` reached the owner decision and returned HTTP 409 with `proposal-veto-window-closed`. After distinguishing owner supersession from a late veto, another failing assertion showed that the terminal receipt omitted the replacement identity. Coven `383cc0e33d2607d8dcdb6e08a3797c63656a0a94` records both the replacement proposal ID and reviewed revision in that row. The first signed review pair was Coven `9a2a436f119e5cea7bc4f87bc74c383e2a174f96` and Threads `7c5cf9c84f4a02281ca819327562593f59dfd86a` through the local Cargo override. The earlier Threads qualification commit `a460f8afc4172c0bc8fe750c266f045d6fc79e6d` has the same tree, `1ce51f27b9dc021a6a8a3ba2dcfde203a715fa33`. The resolved lockfile SHA-256 on the final pair is `e381ff6b40e317415624f6636ede3e6f77d7bff8b9e711bdc2ea901fdea35dea`. The disposable daemon checkout differed from its commit only in Cargo.toml and Cargo.lock for the path override. The Threads worktree was clean.

All times below use the synthetic UTC fixture clock. The original opening retained its 01:00 deadline. Its 02:00 census had zero intents and zero terminals. Intake at 02:00 produced distinct submission and opening rows with a 02:01 earliest close and a 03:00 deadline. After restart the owner could list both proposals and resume using their IDs and revisions. The original closed once with reason `superseded`, actor `owner:local-ipc`, and a null replay result. Repeating the decision after another restart returned the durable receipt. In the veto journey, credential-free TCP failed to close the original and a subsequent read-only census still reported the opening.

| Replacement outcome | Durable rows after original close | Target after restart |
| --- | --- | --- |
| Owner veto at 02:59:59 | Row 6 — `proposal_vetoed/vetoed` | Original bytes |
| Matching deadline replay | Row 6 apply intent, row 7 apply audit, row 8 `proposal_approved/applied` | Replacement bytes |
| Divergence immediately before the deadline | Row 6 — `proposal_rejected/evidence_diverged` | Intervening bytes |

Each journey retained exactly two submissions, two openings and two typed closes. The original had zero writes in every case. Ordinary late veto still received HTTP 409. The fixture authenticates the owner through local IPC. The synthetic principal fingerprint does not establish a separate signed principal credential.

The raw target SHA-256 was `3c48bb9f0701688d5fdaa7ce7578908c32a31234d96863f002ab44aead666332` after veto, `29cdf3fe0fe8396e03d3d506e1c83eb569841c6d507c663e542fff1151a16683` after apply and `af0a9c1b66f350529041855435280f561cfc52caa85ec96806bbeabddac63c97` after divergence.

## Retry and eligibility controls

At the first checkpoint, all four daemon suites passed (139, 45, 39, and 34 tests). Two additional controls then exposed separate problems. A retry naming a different replacement received HTTP 200 and an idempotent success. An existing window staged before the original deadline also received HTTP 200. Coven `91df09cab5aaa895cc901989563d13525a1d7617` rejected both. That candidate includes Coven main `7943a88b5807a5cb07b84e783938c3cbbdf8e987`. Its four suites passed (140, 45, 39, and 34 tests) with resolved lockfile SHA-256 `e381ff6b40e317415624f6636ede3e6f77d7bff8b9e711bdc2ea901fdea35dea`. The pinned Threads fast and full gates passed at `a460f8afc4172c0bc8fe750c266f045d6fc79e6d`.

Retrying the fresh edits request after losing its response exposed an independent failure: each attempt staged a new proposal. The recovery-specific `freshIntakeFor` request identifies the reviewed source proposal and revision. It requests the original edits through normal intake and returns the committed replacement ID when an owner retries the same request. The lost-response regression restarted the daemon between submissions.

## Contracts, authority and compatibility

Familiar Contract RFC-0001’s delayed-apply rule at `93f486cf`, Threads Phase-5 §4, `WindowCloseReason::Superseded`, `ProposalWindowCloseAuditDetail`, the typed-close SQL trigger, and the J6/J8 daemon contract define the applicable invariants. Coven owns the HTTP decision and intake routes, normal Ward classification and scheduling, and the SQLite commit. The runtime changes for this decision are in `crates/coven-cli/src/api.rs`, `api/window_recovery.rs`, and `threads_gate.rs`; real-daemon coverage is in `tests/threads_e2e.rs` and `tests/support/threads_audit_lifecycle_cases.rs`. The owner procedure is in Coven's `docs/ward-durability.md`.

The recovery-specific intake option is additive. Existing proposal IDs, deadlines, typed close tags, and historical rows retain their earlier meaning. The superseded row adds the replacement ID and revision to its detail and uses the existing approver column. An explicit retry claiming a particular replacement requires a matching recorded identity; historical rows lacking that binding cannot prove the claim. The decision adds no SQL schema migration or public Rust enum variant. PR #1876 already introduces private replay-envelope storage for prospective proposals. The owner receipt references IDs and hashes. All test inputs are synthetic. The private archive retains full fixture captures.

## Local gates and first attempts

The signed daemon candidate passed its complete local PR gate over `7943a88b5807a5cb07b84e783938c3cbbdf8e987...9a2a436f119e5cea7bc4f87bc74c383e2a174f96`, including locked workspace tests, Clippy, privacy, secrets, all 43 Policy guard commands and the dependency audit. The earlier checkpoint on the older dependency graph failed the dependency audit. Current main supplied the dependency repair; this change adds no advisory exception.

On the original qualification pair all four feature-enabled daemon targets passed (141, 45, 39 and 34). All 152 scenario manifests reported a passing result and the local override. Independent replay of the three replacement captures verified both deadlines, terminal cardinality, owner attribution, replacement binding, apply and intent cardinality, read-only census state, and exact target bytes. The private archive named `echo-1716-supersession-9a2a436f.tar.gz` retains the first failures, manifests, raw fixture captures, Cargo metadata, logs and replay checker. Its SHA-256 is `0ea6d1d231f4f5918b8a0e8e912b48b3f07758c72aba667379e3af69ecbab624`.

The first feature-enabled daemon run on the first signed review pair had one corpus-generator failure in `scheduled_valid_roster_metadata_rejects_at_deadline_and_after_restart`. It returned an unsuccessful status with empty stderr. The other 140 E2E tests and the three sibling suites passed. Direct invocation of `generate_phase5_retired_ward_corpus` succeeded. The complete repeat used four test workers and a new artifact directory. The repeat passed all four suites (141, 45, 39 and 34), with 152 passing manifests identifying both signed revisions and the local override. The cause of the first generator exit remains undetermined. The private archive `echo-1716-signed-supersession.tar.gz` includes both attempts, the generated corpus, the byte and audit replay checker, and the final daemon PR gate log. Its SHA-256 is `ff8c9a8f3695bbdaa6b78bb9a3ce2953a83608b26e4b3369e3e5cd74ad33692c`.

## Reproduction

Apply a Cargo patch for the Coven Threads Git dependency in a disposable checkout of the named Coven revision. Point `coven-threads-core` to the named local Threads checkout, resolve the lockfile, and confirm that Cargo metadata returns the local manifest path and a null source. Run the following from the disposable daemon checkout.

```sh
COVEN_THREADS_E2E_REQUIRE_LOCAL_OVERRIDE=1 cargo test --locked -p coven-cli --features threads-test-clock --test threads_e2e restored_opening_allows_explicit_owner_supersession_after_deadline
```

Qualification commands on the selected trees follow. Use the repository-pinned compiler for each repository. The override belongs in the disposable pair checkout; run the local PR gate on the committed dependency graph.

```sh
bash scripts/agent-check.sh fast
bash scripts/agent-check.sh full
bash scripts/dev-verify.sh --pr
COVEN_THREADS_E2E_REQUIRE_LOCAL_OVERRIDE=1 cargo test --locked -p coven-cli --features threads-test-clock --no-fail-fast --test threads_e2e --test threads_identity_invariants --test threads_protected_intake --test threads_terminal_recovery -- --test-threads=4
```

The required stable daemon pin remains `226bfcc89ff6cad4bc9cc9618dad6fea970ecf58`. This evidence uses the feature candidate on current main’s integration base; the pin predates the recovery change. The designated 30-day collector retains its own source and evidence. [Daemon PR #1876](https://github.com/OpenCoven/coven/pull/1876) · [Collector #111](https://github.com/OpenCoven/coven-threads/issues/111)

The scope excludes retrospective reconstruction of audit-only orphans, quarantined invalid claims and unprovable applies. Rollback before delivery consists of withdrawing the candidate branches. For a deployed daemon, retain committed audit rows and return the affected proposals to the prior fail-closed behavior. Criterion 4 remains open for histories outside this packet. Val retains the coherence and freeze decisions.

## Verification after the Coven main merge

Coven #1876 merged at `4281538e6478b95bebecf92ce0ab99040d1b13db`, tree `672722600125f2dda6aff62d72ab647732a35231`. Its committed Cargo.lock selects Threads `7b5a9e688bff46bf9093e6065820921d119c4747`. In an isolated macOS checkout, Cargo metadata resolved the daemon's core dependency to the local Threads candidate `0ebf369406cceab4dbe72798fef5aa95b1380854` through the disposable override. [Coven merge](https://github.com/OpenCoven/coven/pull/1876)

With `COVEN_THREADS_E2E_REQUIRE_LOCAL_OVERRIDE=1` and a fresh artifact directory, the command below passed 142 E2E, 45 identity, 39 protected-intake and 34 terminal-recovery tests. All 153 retained fixture manifests recorded passing results and the expected pair. Independent replay confirmed the original and replacement deadlines, one terminal per opening, owner-bound supersession, replacement apply-intent cardinality and the three target digests. The transient read failure and the subsequent restart each preserved zero terminals and zero intents. The real-daemon journeys exercised missing-reply and post-restart retries. Earlier first failures remain recorded above. These results cover the prospective restored-window cases. Audit-only orphan recovery, uncertain historical applies and Phase‑5 acceptance remain open.

```sh
cargo test --locked -p coven-cli --features threads-test-clock --no-fail-fast --test threads_e2e --test threads_identity_invariants --test threads_protected_intake --test threads_terminal_recovery -- --test-threads=4
```
