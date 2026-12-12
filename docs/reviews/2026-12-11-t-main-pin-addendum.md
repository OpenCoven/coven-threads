# T-MAIN at the required pin: Linux, macOS and Windows addendum

**Engineering evidence, 2026-12-10 and 2026-12-11.** This adds evidence to the
[2026-11-29 common-tuple packet](https://github.com/OpenCoven/coven-threads/blob/fa0fd52302b40172bcc00d231af78f16eabe5f9e/docs/reviews/2026-11-29-common-tuple-packet.md).
It accepts nothing, supplies no human disposition, and changes no criterion's
status. Acceptance on [#13](https://github.com/OpenCoven/coven-threads/issues/13)
is Val's.

**What changed.** [#152](https://github.com/OpenCoven/coven-threads/pull/152)
merged as `256fa62f786b95001f6fbfa3fa6bd5ebb5191063` on 2026-12-10. The required
`Pinned daemon compatibility` gate and the scheduled `Native daemon reliability`
workflow now build Coven `a88b603d94439877b3c6df14ac46b17c2a6ac90e` with Rust
1.99.1. That is the Coven side of **T-MAIN**.

**What is new as evidence.** The 11-29 packet had two sources:
- Coven's own CI (push run 46167219108), as job-log counts;
- one retained Windows artifact (15272119933), replayed offline.

Its Linux and macOS evidence was job-log counts only. Threads now retains daemon
state for all three platforms at this pin, from two of its own runs:
- the first push run of the required gate on `main` (Linux);
- the first scheduled reliability run after the merge (Linux, macOS and Windows).

This addendum replays all four retained artifacts.

**Result.** At T-MAIN, every replayed figure is identical across the four
artifacts, and identical to the 11-29 packet's Windows figures. The per-criterion
status is unchanged: 1, 2, 5, 7 and 8 shown, 3 and 6 not shown, and 4 not met.

## Sources

| Element | Value |
| --- | --- |
| Run A | Threads [Daemon compatibility 48534360162](https://github.com/OpenCoven/coven-threads/actions/runs/48534360162), `push` on `main`, attempt 1, 2026-12-10T11:20:44Z–11:24:34Z. Job 149109680060 (Linux). |
| Run B | Threads [Native daemon reliability (scheduled) 48684225707](https://github.com/OpenCoven/coven-threads/actions/runs/48684225707), `schedule`, attempt 1, 2026-12-11T00:44:31Z–00:55:13Z. Jobs 149642663950 (`ubuntu-24.04`), 149642664353 (`macos-15`, arm64), 149642664440 (`windows-2022`). Each `reliability.json` records `first_attempt_qualified: true`. Owned by the [#111](https://github.com/OpenCoven/coven-threads/issues/111) collector; this addendum only reads it. |
| Tested Threads | `256fa62f` itself in both runs, not a test merge. Tree `da9c97f8da2eb559ed3993630ed58991d411083a`. |
| Coven | `a88b603d94439877b3c6df14ac46b17c2a6ac90e`, as requested (`coven_sha` = `requested_coven_ref`) in every `observation.json` |
| Threads core | **The current Threads checkout, through the proven local override.** `local_threads_override_active: true` in every `observation.json` and in all 541 manifests. It is not Coven's committed pin `7b5a9e68`. See [Limits](#limits). |
| Toolchain | `rustc 1.99.1 (58cf8f9c3 2026-10-13)`, `cargo 1.99.1 (5f94df478 2026-08-27)` on every job. No `warning:` or `error:` lines in run A's job log or in run B's retained logs. |
| Inventory | `e2e/native-daemon-scenarios.json` at `256fa62f`: `coven_ref` `a88b603d`, 116 common + 25 unix + 1 linux |

| Artifact | ID | ZIP SHA-256 (equals GitHub's digest) | GitHub deletes it |
| --- | --- | --- | --- |
| A, Linux `threads-daemon-compatibility-48534360162-1` | 16401061804 | `abf81ad179ebce9012acde4448d0763e03f7c5c3751b4c96afe72def6ecb367e` | 2026-12-24 |
| B, Linux `threads-native-ubuntu-24.04-48684225707-1` | 16473694322 | `7684c319876d73ead7b7be64ab9ae12d7884386cc1e1c369374e8f38a1c29d04` | 2027-01-25 |
| B, macOS `threads-native-macos-15-48684225707-1` | 16474106000 | `1897b3c2731205b0f8842e591b902bfbe266a3037220ad9cc2c207f868a559de` | 2027-01-25 |
| B, Windows `threads-native-windows-2022-48684225707-1` | 16474292664 | `22b4324ce92e4614e2a6d3780b13d1a59790cc007ff6e7341383f5cc13c11315` | 2027-01-25 |

A copy of each is archived.

## Execution

| Target | Linux A | Linux B | macOS B | Windows B | 11-29 packet (Coven run 46167219108): Linux / macOS / Windows |
| --- | --- | --- | --- | --- | --- |
| `threads_e2e` | 136 | 136 | 135 | 113 | 136 / 135 / 113 |
| `threads_identity_invariants` | 45 | 45 | 45 | 44 | 45 / 45 / 44 |
| `threads_protected_intake` | 39 | 39 | 39 | 35 | 39 / 39 / 35 |
| `threads_terminal_recovery` | 34 | 34 | 34 | 33 | 34 / 34 / 33 |

- All counts have 0 failed and 0 ignored.
- Journey/JUnit pairs: Linux 142 (each run), macOS 141, Windows 116. Every manifest is `passed` with `coven_commit` `a88b603d`.
- Each platform's `scenario` names equal the inventory's set for that platform exactly: Linux common + unix + linux (142), macOS common + unix (141), Windows common (116). None missing, none extra, no duplicates.

## Replay

**Method.** Each retained artifact was replayed offline:
- command: `python3 -I replay_tmain.py <artifact-root> <label> <out>`;
- the script is kept outside the artifact directories (SHA-256 `dc1cf88c…`), and is the same file for all four;
- it reads only;
- it derives every figure below from the audit rows themselves, then cross-checks each window against Coven's own `ward-window-census.json`.

All four replays report 0 problems.

### Supported intake

Every artifact has 44 journeys with retained audit rows.

| Measure | Linux A, Linux B, macOS B, Windows B (each) | Windows (11-29 packet) |
| --- | --- | --- |
| Opened windows | 53 | 53 |
| Exactly one submission, opening and terminal each, with no terminal before its opening | 53/53 | 53/53 (`typed_terminal_recorded`, 0 unresolved) |
| Closes | 15 `applied`, 2 `vetoed`, 20 `evidence_diverged`, 15 `revalidation_failed`, 1 `superseded` | same |
| Paths | 22 `auto`, 31 `familiar_review` | same |
| Coven's census agrees with the rows (classification, reason, opening and terminal row IDs) | 53/53 | not reported per row |
| Submission `evidence_replay_hash` is 32 bytes and equals the opening's `evidence_replay_hash_hex` | 53/53 | 53/53 |
| `replay_hash_matched` follows the Threads close rule | 53/53 | 53/53 |
| `applied` closes preceded by a `proposal-apply-intent` with before-images and a 32-byte recovery commitment | 15/15 | 15/15 |
| Rejected closes with an apply intent before them | 3: `final-commit-identity-drift`, `output-auto-final-policy`, `output-auto-final-surface` | 3, the same three |

### Criterion-4 lifecycle journeys

The eight journeys are in the common inventory, so every artifact has them. The
four replays agree on every row.

| Journey | Audit events at the final step | Terminals | Census | Terminals (Windows, 11-29) |
| --- | --- | --- | --- | --- |
| `live-settlement` | submitted, opened, verdict, `apply_audit`, approved | 1 | `typed_terminal_recorded` | 1 |
| `real-claim-missing-ward-false` | submitted, opened, verdict, `apply_audit`, approved | 1 | `typed_terminal_recorded` | 1 |
| `real-claim-missing-ward-true` | submitted, opened, verdict | **0** | `unprovable_apply` | **0** |
| `unprovable-intent` | submitted, opened, verdict | **0** | `unprovable_apply` | **0** |
| `orphaned-opening` | submitted, opened | **0** | `orphaned_opening` | **0** |
| `malformed-pending` | submitted, opened | **0** | `quarantined_opening` | **0** |
| `malformed-claim` | submitted, opened | **0** | `quarantined_opening` | **0** |
| `expired-claim-name` | submitted, opened | **0** | `quarantined_opening` | **0** |

- The breakdown is the same on every platform: 2 settled, 3 quarantined, 1 orphaned, 2 unprovable.
- Each artifact has 25 read-only `coven ward audit-census --json` steps across the eight journeys. Every one exited 0, and its recorded logical state was byte-identical before and after.
- Each journey passes because it asserts today's behaviour, which is to hold the history. This is the criterion-4 gap the [options memo](https://github.com/OpenCoven/coven-threads/blob/fa0fd52302b40172bcc00d231af78f16eabe5f9e/docs/reviews/2026-11-29-criterion-4-options.md) and Val's [2026-11-30 decision](https://github.com/OpenCoven/coven-threads/issues/13#issuecomment-7276211955) address. None of the code that would close it (the rest of Coven #1899, Coven #1900, and #144) is in `a88b603d`.

### Tier load

- 17 tier-load journeys with retained responses in each artifact.
- 4 valid configurations return 200.
- 13 return 500 `ward_config_invalid`: the unknown tier and 12 mismatches.
- This is the same on Linux, macOS and Windows, and the same as the 11-29 packet's Windows figure.

## Per-criterion status at T-MAIN, with this addendum

| # | Added here | Status (unchanged) |
| --- | --- | --- |
| 1 | Same four targets passing on all three platforms at the required pin | **Shown**, with the T-SEP bounds |
| 2 | 53/53 typed closes on 22 `auto` and 31 `familiar_review` windows, now retained on Linux and macOS too | **Shown**, without route-by-route execution |
| 3 | Nothing; Castle sync is unchanged at `a88b603d` | **Not shown** |
| 4 | Lifecycle census on all three platforms matching the 11-29 Windows bytes: six histories with zero terminals | **Not met** |
| 5 | 53/53 hash bindings and close-rule conformance on all three platforms | **Shown**; byte values were not retained for ordinary journeys |
| 6 | Nothing; no Cave run at this producer | **Not shown** |
| 7 | 17/17 tier-load cases on all three platforms | **Shown**, within the T-LOAD bound |
| 8 | Same journeys passing | **Shown** as separation only |

## Limits

- **The core is the current Threads checkout, not `7b5a9e68`.**
  - Both runs compile the current checkout through the proven override. The core here is therefore Threads `256fa62f`'s `crates/`, not the `7b5a9e68` that Coven's own `Cargo.lock` names and that the 11-29 Windows bytes used (`local_threads_override_active: false` there).
  - The two tuples share the Coven side. Between `7b5a9e68` and `256fa62f` there are 113 commits. Under `crates/`, 16 files change (+3,207 −150), mostly:
    - the separate `coven-threads-authority-model` crate (#95), which is new;
    - its tests.
  - Inside `crates/coven-threads-core/src`, only the `automation_authority` module changes: `dispatch.rs`, `evaluate.rs`, `json.rs`, `keys.rs` and `mod.rs` (+777 −128). The approval, window-close, audit and identity sources are unchanged. `docs/strategy.md` records that the profile's landed decision producer has no production caller *(not re-verified at `a88b603d`)*.
  - Strictly, the runs' tuple is Coven `a88b603d` with Threads `256fa62f`, not T-MAIN as the 11-29 packet defined it. Every replayed figure is identical, but that agreement is an observation, not proof that the cores are equivalent.
- **The comparison is with the published 11-29 Windows figures, not the 11-29 Windows bytes.** The archived 11-29 artifact and the earlier replay scripts are in the maintainer's private evidence store, which this replay could not reach.
- **Audit rows are retained only where a journey writes them** (44 journeys per artifact). The 53/53 figure can't reveal an ordinary window that left no retained rows.
- **The replay checks hashes and rules, not bytes**, for ordinary journeys. No re-derived close-time hash or final target bytes are retained.
- **One scheduled run, first attempt, plus one push run.** This is not a reliability measurement. Reliability is #111's, and run B is cited here only as retained state.
- **No source traces were repeated.** The 11-29 traces for criteria 1, 2, 5, 7 and 8 at `a88b603d` are cited, not re-read. That Coven commit is unchanged.

## Evidence retained

The evidence is in Echo's workspace, each directory with a `SHA256SUMS`:

| Item | SHA-256 |
| --- | --- |
| Run A: `evidence/tmain-256fa62f-20261210/` | |
| `threads-daemon-compatibility-48534360162-1.zip` | `abf81ad179ebce9012acde4448d0763e03f7c5c3751b4c96afe72def6ecb367e` |
| `replay/out/tmain-linux-256fa62f.json` (per-window rows) | `42c32e9552a50a2861dea7ec86046b09a407c2a2828a1236375f2508b3d8d302` |
| `replay/out/tmain-linux-256fa62f.txt` | `17e069f6478bcd78c8668ba4b0d202fe72f23ca9371ac6f9a5d78f0ceb731fb0` |
| Run B: `evidence/reliability-256fa62f-48684225707/` | |
| `replay/out/tmain-linux-256fa62f-sched.json` / `.txt` | `46d63eac98ba4d9d3910a72a279899f47ac8b71dbd6066a4ae03cd4b201e9589` / `706f8f1b96500bff68dfc58c00c620e16af4fe30b6d39742f79836411eca93b0` |
| `replay/out/tmain-macos-256fa62f-sched.json` / `.txt` | `705bf465094ef6e3cabf8307b5623aa098cda3045ce2339e793f85f0d534b884` / `7122313b66ec56089f708994164cc6dde5bd78513c0150b69be5ff269f956717` |
| `replay/out/tmain-windows-256fa62f-sched.json` / `.txt` | `30d30e74bcb7279e2993801201837ef9ff0d417a725880f25d760030e8b4c2a3` / `4c5e7ef8470633e7be207ef76aed2c00f66a56b16cd81c0a88dca220b8f784dc` |
| `inventory-256fa62f.json` (the inventory at `256fa62f`) | `ff5a1e4ab47b23f1686c10c7b8cc98da44378e96665da293f3bba5640889b189` |
| Both: `replay/replay_tmain.py` | `dc1cf88c0da7cdd72408929ad49db03a03332bd25c5e3ac5d2ee9d63cb6e84dd` |

Run and artifact records from the GitHub API are kept beside each archive.

To repeat a replay, run this from the evidence directory:

```sh
python3 -I replay/replay_tmain.py unpacked tmain-linux-256fa62f replay/out                     # run A
python3 -I replay/replay_tmain.py unpacked/windows-2022 tmain-windows-256fa62f-sched replay/out  # run B, per platform
```

Related: the [2026-12-10 requalification rehearsal](https://github.com/OpenCoven/coven-threads/pull/153), draft #153, covers the next candidate tuple (Coven with core 0.3.0). This addendum covers the merged pin.
