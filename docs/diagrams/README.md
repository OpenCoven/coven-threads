# Architecture diagrams

These diagrams explain `coven-threads`; they are not authority or current
acceptance evidence. Every rendered artifact (`.svg`, `.png`) is generated
from a committed source in [`src/`](src/). Rendered files are never
hand-edited. If a diagram disagrees with
`specs/PHASE-0-DESIGN.md` (FROZEN v0.2), `specs/PHASE-5-APPROVAL-SEMANTICS.md`
(decision record), or the shipped crate, the diagram is wrong; recreated
2026-07-15 against both (bead `threads-986.22`).

The stack shows the isolation required in a conforming deployment. The enforcement and delayed-apply diagrams trace the ordinary paths at Coven `a88b603d`. The separate [0.3.0 owner-attested close](../architecture.md#the-audit-lifecycle) sits outside the scheduler. Only an authenticated owner can close an eligible window with an unknown outcome. Use the [architecture](../architecture.md) for source links and the [delivery ledger](../phases.md#current-decision) for the scope of actual execution evidence.

| Diagram | What it shows | Form (why) | Source of truth |
|---|---|---|---|
| `stack.{svg,png}` | Same-user local IPC reaches the daemon, which contains Threads and owns gated effects. The forbidden edge marks the independent write path excluded by RFC-0001 §5.1. | Trust-boundary containment | [Architecture](../architecture.md#where-coven-threads-sits) |
| `enforcement.{svg,png}` | Daemon intake refuses a blocked or protected proposal target. An eligible direct edit clears authority and commit checks, and an eligible staged proposal follows its approval path. | Decision flowchart | [Enforcement flow](../architecture.md#the-end-to-end-enforcement-flow) |
| `weave-thread-strand.{svg,png}` | Vocabulary as the types relate: Weave carries an authoritative `PatternPredicate` (descriptor derived, **never enforced on** — §2.2 anti-pattern) and threads = `(surface → writer)` pairs, each with `holds_under` channels and a Vec of strands | containment subgraphs; dashed derive edge for the anti-pattern | PHASE-0-DESIGN §2.1–2.3; `src/{weave,thread,strand,pattern}.rs` |
| `thread-tension-state.{svg,png}` | The tension state machine (`Holds`/`Frayed`/`Snapped`) with the `holds_under(channel)` answer each state produces, incl. the fail-closed `NotCovered` answer | stateDiagram-v2 — a state machine is a state machine; verdicts are answers, not states, so they ride as notes | `src/thread.rs` (`TensionState`, `holds_under`, `fray`, `snap`); `src/fray.rs`; PHASE-0-DESIGN §2.3, §5 |
| `channel-strand-matrix.{svg,png}` | Exactly which strand kinds each channel's floor requires: Deliberate — none (consent is the gate); Forced — ContentHash + ManifestEntry (WARD-C1–C6); Serialization — SerializationMarker (WARD-C7); Mutation — ContentHash | per-channel grouping (box contents *are* the floor; no cross-arrow spaghetti) | `src/channel.rs` (`Channel::required_strand_kinds`); PHASE-0-DESIGN §2.4 |
| `delayed-apply-scheduler.{svg,png}` | Windowed, human-approval, and non-windowed auto paths converge on final live validation. An opened window has submission, opening, and one typed terminal record. | Approval and audit flow | [Delayed apply](../architecture.md#the-delayed-apply-flow) · [Audit lifecycle](../architecture.md#the-audit-lifecycle) |

## Regenerating

Install the locked dependencies from the repository root:

```sh
pnpm --dir slides/community-explainer install --frozen-lockfile
```

Then:

```sh
node docs/diagrams/build-theme.mjs   # theme and generated blocks from the token snapshot
docs/diagrams/render.sh              # every src/*.mmd to NAME.svg and a 2x NAME.png
```

`render.sh` renders through the shared [`mermaid-config.json`](mermaid-config.json). The generated `handDrawnSeed` fixes randomized Mermaid geometry. The December 6 render reproduced all exports byte for byte. In the December 11 refresh, the three updated SVGs reproduced exactly and the stack PNG showed small rasterization differences across repeated renders. Compare the SVG and inspect the PNG at its intended size when reviewing an export.

**Toolchain (pinned):**

- `@mermaid-js/mermaid-cli` **11.16.0**, resolved by the committed
  `slides/community-explainer/pnpm-lock.yaml` and installed locally at
  `slides/community-explainer/node_modules`. Use the frozen-lockfile command
  above; `npm install` does not honor this pnpm lockfile.
- A Chromium for puppeteer-core: `PUPPETEER_EXECUTABLE_PATH` if set, else
  Playwright's cached Chromium, else Google Chrome (see `resolve_chromium`
  in `render.sh`).
- The diagram font is the token snapshot's reading stack (`Inter, "SF Pro Text",
  system-ui, sans-serif`). Where Inter is not installed, Chromium falls back,
  and line breaks can differ between machines.

## Colors and dark/light safety

Diagram colors come only from the pinned OpenCoven token snapshot. The roles,
the mapping to tokens and the contrast rules are in
[`docs/design/README.md`](../design/README.md). A source names a role with
`class ID role` and declares a forbidden edge with
`%% coven-links forbidden: <link index>`. It never contains a color, `style`,
`classDef` or `linkStyle`. `build-theme.mjs` writes those between the
`%% coven-theme:begin` and `%% coven-theme:end` markers.
`node docs/diagrams/build-theme.mjs --check` fails on a stale theme, on a color
in a source, or on any contrast pair below its minimum, and the gates run it
through `scripts/tests/coven-design.test.mjs`.

The canvas is transparent, and every glyph sits on a surface the theme owns:
nodes, clusters, edge labels and notes all carry explicit charcoal fills with
light text at WCAG AA or better. Lines use a lavender-grey that keeps 3:1 on
white, GitHub dark and both Coven page backgrounds. Do not add diagram text
that sits directly on the canvas.

**Embedding:** embed the `.png` (rendered at 2x), not the `.svg`. Mermaid's
`htmlLabels` emit `<foreignObject>` nodes, which many `<img>`-context
renderers drop, losing every label; some GitHub paths are among them. The SVGs
stay committed as the vector artifacts for direct viewing and print.

## Provenance

- Design doc: `specs/PHASE-0-DESIGN.md` (v0.2 frozen 2026-07-14, tag
  `v0.2-phase0-design`) — authoritative, with RFC-0001 upstream of it.
- Crate: `crates/coven-threads-core` (tags `v0.1.0`–`v0.1.2`).
- First diagram set rendered 2026-07-15 from the community-explainer deck;
  recreated the same day against the frozen design + shipped crate after an
  audit found content drift in all five (worst: the old matrix contradicted
  `Channel::required_strand_kinds()` on every channel). Audit record: bead
  `threads-986.22.1`.
- Restyled 2026-12-06 (#140) from the earlier plum palette to the pinned
  OpenCoven brand profile. Only styling changed: each source's diff, with style,
  class and generated lines removed, is empty.
