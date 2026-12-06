# Plans and design specs

Implementation plans (`plans/`) and design specs (`specs/` in this folder)
written for agent-executed work. They are working documents, not normative
contracts: the repository's normative decision records live in the top-level
[`specs/`](../../specs/) directory.

## Lifecycle

1. A design spec records the approved approach as
   `specs/YYYY-MM-DD-<topic>-design.md`. Its plan,
   `plans/YYYY-MM-DD-<topic>.md`, breaks the work into verifiable steps.
2. Each one names the GitHub issue it serves. Add both to the table below with
   status **active**.
3. When the work merges, set the status to **delivered** and name the PR.
   Don't edit the plan itself. A plan whose tasks are done must not be
   executed again.
4. When a plan is abandoned or replaced, set the status to **superseded** and
   name what replaced it.

## Index

| Date | Document | Issue | Status |
|---|---|---|---|
| 2026-07-19 | [ApplyAudit migration repair: design](specs/2026-07-19-apply-audit-migration-repair-design.md) | — | delivered (#23) |
| 2026-07-19 | [ApplyAudit migration repair: plan](plans/2026-07-19-apply-audit-migration-repair.md) | — | delivered (#23) |
| 2026-11-02 | [Native daemon matrix: plan](plans/2026-11-02-native-daemon-matrix.md) | #107 | delivered (#108) |
| 2026-11-02 | [Native daemon evidence retention: plan](plans/2026-11-02-daemon-retention.md) | #110 | delivered (#112); #110 remains open |
| 2026-11-02 | [Native daemon 30-day ledger: plan](plans/2026-11-02-native-daemon-window.md) | #111 | tooling delivered (#114); the window itself is collected by its designated collector under #111 |
| 2026-11-02 | [Rust coverage baseline: plan](plans/2026-11-02-rust-coverage-baseline.md) | #109 | delivered (#113) |
| 2026-11-12 | [Core Nextest retention: design](specs/2026-11-12-core-nextest-retention-design.md) | #110 | delivered (#133) |
| 2026-11-12 | [Core Nextest retention: plan](plans/2026-11-12-core-nextest-retention.md) | #110 | delivered (#133) |
