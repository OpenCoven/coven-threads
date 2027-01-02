# Replaying retained daemon evidence

`scripts/replay-daemon-evidence.mjs` reads the journeys a daemon run retained and counts what their audit rows show: which veto windows opened, how each one closed, and which didn't close. It runs offline and changes nothing. It prints counts, scenario names, proposal ids and close reasons; `--json` adds approvers. It never prints file contents or row detail. It is the repeatable form of the count behind criterion 4 (one typed close per window), criterion 5 (replay-hash binding) and criterion 7 (tier-load results) in the [Phase 5 readiness table](../phase-5-readiness.md).

## Run it

```bash
# A folder of journeys, or an artifact root that has a journeys/ folder
node scripts/replay-daemon-evidence.mjs JOURNEY_ROOT

# A downloaded artifact, checked against the digest GitHub reports for it
# (bare hex, or GitHub's sha256:HEX form)
node scripts/replay-daemon-evidence.mjs --archive ARTIFACT.zip SHA256

# The same result as JSON, with every window listed
node scripts/replay-daemon-evidence.mjs JOURNEY_ROOT --json
```

It needs Node 24.22.0. Reading an archive also needs Python 3.11 or later, for the same checked extraction that [evidence retention](daemon-evidence-retention.md) uses. A folder is read as it is: its `artifact-index.json` is not checked, so prefer `--archive` when the result matters.

| Exit status | Meaning |
|---|---|
| 0 | The replay completed. The counts can still show problems, so read them. |
| 1 | The evidence was refused: unreadable, ambiguous, or not the archive you named. |
| 2 | The arguments were unclear. |

## What it checks

| Result | How it is decided |
|---|---|
| Windows opened | Every proposal with a `proposal_window_opened` row. |
| Terminals per window | How many of the four terminal events the proposal has. One is the rule; none or several are listed by journey. |
| Stray rows | A terminal for a proposal that never opened a window, and an opening or terminal row with no proposal id. Both are listed. |
| Order | The submission comes before the opening. A submission after it is listed. |
| Closes by reason | The typed reason of each window that closed exactly once. |
| Close contract | The rules [window qualification](native-daemon-window.md) applies in `scripts/lib/daemon-window-terminals.mjs`: reason, event, decision, replay result and rationale agree, and no expired-proposal record exists. An owner-attested close must also be attested by its approver through an owner command, for this proposal and this opening's replay hash, with a non-blank rationale. |
| Replay hash binding | The 32-byte hash in the single submission row equals the hash in every opening row. |
| Applied after intent | An applied close follows an apply intent, recorded after the opening, that carries before-images and a recovery commitment. |
| Tier-load results | The status and error code of each `approval_tier_load_*` journey. |
| Source | The Coven and Threads commits, and whether each checkout was modified, from the journey manifests. Read the flags with the run: the reliability runner's local Threads override modifies the Coven checkout, and a Coven-side run reports its own Threads checkout as modified. |

A journey's rows come from `state/ward-audit.jsonl`. If that file is absent or empty, the tool uses the `audit-lifecycle-*.json` snapshot whose store had gone furthest. It refuses two different stores that had gone equally far. When Coven could not capture the store, it writes a `<capture-error: …>` or `<unavailable: …>` marker; the report lists those journeys.

## What it can't show

- A journey keeps audit rows only where its test asserted a terminal or captured the store. A journey without rows is not evidence of a clean one, so the report counts those journeys separately. Among them, it names the journeys whose captures still show a window as open (`veto_window_open`). Their windows are not in the counts.
- A window with no terminal can be the expected result of a journey that damages its own history. Read the journey before calling it a defect.
- The result qualifies nothing. It doesn't qualify a reliability window, a requalification or a Phase 5 criterion.

## A known result

The three artifacts of nightly run [49039870196](https://github.com/OpenCoven/coven-threads/actions/runs/49039870196) (Threads `38e74427c7497ed1024af9bb2721ddc104ff201e`, Coven `f2cba7883c60269a986da37e01cbe8a2b6dda577`) replay as follows. Use it to check the tool after a change.

| Platform | Journeys | With audit rows | Windows opened | Closed once | No terminal | Tier-load results |
|---|---|---|---|---|---|---|
| Linux | 159 | 66 | 79 | 65 | 14 | 17 |
| macOS | 158 | 66 | 79 | 65 | 14 | 17 |
| Windows | 132 | 65 | 78 | 65 | 13 | 17 |

No window had more than one terminal, and no close broke the contract. Linux and macOS have one more open window than Windows because `restored-transient-read` isn't part of the Windows inventory. Four more journeys retained no rows but show an open window in their captures. Only `restored-fresh-intake-lost-reply` is known from its test to end with the window held. The captures of the three row-less `final-commit-release-*` journeys were taken at intake, and their tests assert only that nothing was approved or applied, so a later close may exist and not have been retained. The number of windows left without a terminal in these runs is therefore at least the "No terminal" count plus one.

## Review recovery evidence at the 36ca01e9 pin

Use the [recovery review](../reviews/2026-12-28-recovery-evidence.md) for the source table, the exact three ZIP digests and the explanation of each open history. This is an offline comparison for [#91](https://github.com/OpenCoven/coven-threads/issues/91) and [#31](https://github.com/OpenCoven/coven-threads/issues/31). A match includes deliberate damage, known implementation gaps and absent evidence.

Use Node 24, Python 3.11 or newer, the original ZIP and a trusted Coven checkout at the recorded revision with LF source bytes. Check the run, job, attempt, head and ZIP digest against GitHub before use. Keep the private evidence outside the repository. For Linux, with `ZIP` and `COVEN_ROOT` set, run

```bash
digest=0025755ddf5483c0115a553a4724fa85cfe943a7e822bcf5c1a7fef74cbd1a6d
node scripts/replay-daemon-evidence.mjs --archive "$ZIP" "$digest" --json > linux.raw.json
node scripts/verify-daemon-recovery.mjs --archive "$ZIP" "$digest" --coven "$COVEN_ROOT" > linux.review.json
jq -r '.journeys[] | .scenario as $s | .windows[] | select(.terminal_count == 0) | [$s, .proposal, .disposition, .route] | @tsv' linux.review.json
jq '.journeys[] | select(.disposition == "no-audit-evidence" or (.findings | length > 0))' linux.review.json
node --test scripts/tests/daemon-recovery*.test.mjs
```

The companion selects the platform by original digest. It checks ZIP bytes, the complete file index, the observation and target receipts, logged test counts, the inventory digest and its downstream source hashes, manifests and JUnit before assigning histories. The source trees and committed dependency in the report are the reviewed commit mapping. The local checkout supplies fixture, manifest and lock bytes. This command makes no GitHub calls, authenticates no principal and runs no extracted code.

For a separately authenticated first-attempt manual dispatch on exactly the reviewed dispatch or equal-tree squash commit, append `--compare PLATFORM RUN_ID THREADS_SHA` and supply that artifact's GitHub digest. Use `linux`, `macos` or `windows`. The new run ID must differ. The verifier still requires the same pin, harness, overlay fingerprints and inventory. A caller-supplied digest can establish byte equality only. Verify the upstream association independently. The reviewed inventory is kept byte for byte in `scripts/lib/daemon-recovery-inventory-36ca01e9.json`, because the live `e2e/native-daemon-scenarios.json` moves with the compatibility pin. A new source or inventory requires fresh review of the tests, scenario table and pin-specific expectations. Never update the constants just to accept a result.

The raw CLI is unchanged. The companion emits `opencoven.threads-recovery-review/v1`. Exit 0 means `matches-reviewed-behavior`. Exit 1 means review required, unclassified evidence or refused input. Invalid usage exits 2. A refused archive may have no JSON output. Inspect `unclassified`, `missing`, `source_mismatches` and per-journey `findings` before reading dispositions. A missing expected terminal, an unexpected close on a hold, a new opening, a broken association or a missing required snapshot all need review. The verifier withholds route recommendations for failed histories.

Each journey records its raw source, disposition, findings and windows. A window lists the proposal, opening count, terminal count and unique reason if present, restore and intent row IDs, disposition and route. Routes refer to the review table. `recorded` describes a captured close, `open` means at least one unresolved window, and `no-audit-evidence` establishes no outcome. A restore receipt preserves the opening. Only a separate typed terminal can close it. A match never qualifies a reliability window or accepts criterion 4.
