# Replaying retained daemon evidence

`scripts/replay-daemon-evidence.mjs` reads the journeys a daemon run retained and counts what their audit rows show: which veto windows opened, how each one closed, and which didn't close. It runs offline, changes nothing, and never prints retained rows. It is the repeatable form of the count behind criterion 4 (one typed close per window) and criterion 5 (tier-load refusals) in the [Phase 5 readiness table](../phase-5-readiness.md).

## Run it

```bash
# A folder of journeys, or an artifact root that has a journeys/ folder
node scripts/replay-daemon-evidence.mjs JOURNEY_ROOT

# A downloaded artifact, checked against the digest GitHub reports for it
node scripts/replay-daemon-evidence.mjs --archive ARTIFACT.zip SHA256

# The same result as JSON, with every window listed
node scripts/replay-daemon-evidence.mjs JOURNEY_ROOT --json
```

It needs Node 24.22.0. Reading an archive also needs Python 3.11 or later, for the same checked extraction that [evidence retention](daemon-evidence-retention.md) uses.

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
| Closes by reason | The typed reason of each window that closed exactly once. |
| Close contract | The reason, event, decision and recorded replay result agree, using the same rules as [window qualification](native-daemon-window.md). An owner-attested close must also name its owner. |
| Replay hash binding | The 32-byte hash in the single submission row equals the hash in every opening row. |
| Applied after intent | An applied close follows an apply intent that carries before-images and a recovery commitment. |
| Tier-load results | The status and error code of each `approval_tier_load_*` journey. |
| Source | The Coven and Threads commits, and whether each checkout was modified, from the journey manifests. The reliability runner's local Threads override modifies the Coven checkout, so that flag is expected to be true there. |

A journey's rows come from `state/ward-audit.jsonl`. If that file is absent, the tool uses the `audit-lifecycle-*.json` snapshot whose store had gone furthest. It refuses two different stores that had gone equally far.

## What it can't show

- A journey keeps audit rows only where its test asserted a terminal or captured the store. A journey without rows is not evidence of a clean one, so the report counts those journeys separately.
- A window with no terminal can be the expected result of a journey that damages its own history. Read the journey before calling it a defect.
- The result qualifies nothing. It doesn't qualify a reliability window, a requalification or a Phase 5 criterion.

## A known result

The three artifacts of nightly run [49039870196](https://github.com/OpenCoven/coven-threads/actions/runs/49039870196) (Threads `38e74427c7497ed1024af9bb2721ddc104ff201e`, Coven `f2cba7883c60269a986da37e01cbe8a2b6dda577`) replay as follows. Use it to check the tool after a change.

| Platform | Journeys | With audit rows | Windows opened | Closed once | No terminal | Tier-load results |
|---|---|---|---|---|---|---|
| Linux | 159 | 66 | 79 | 65 | 14 | 17 |
| macOS | 158 | 66 | 79 | 65 | 14 | 17 |
| Windows | 132 | 65 | 78 | 65 | 13 | 17 |

No window had more than one terminal, and no close broke the contract. Linux and macOS have one more open window than Windows because `restored-transient-read` isn't part of the Windows inventory.
