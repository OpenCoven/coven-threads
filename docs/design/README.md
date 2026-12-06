# Coven design tokens in this repository

Threads renders its diagrams, documentation website and slide deck in the
Coven charcoal-and-lavender language. The colors come from one place:
[`coven-tokens.json`](coven-tokens.json), a pinned snapshot of the
**OpenCoven brand profile** (`--oc-*` tokens) in `OpenCoven/ui`. The snapshot
records the upstream repository, path, full commit and the sha256 of the
source file. Nothing in this repository invents a color.

Val chose this profile as the canonical source on 2026-12-06 (#140), over
Cave's `--accent-presence` and the website's earlier hand-picked values.

## Where each surface takes its colors

| Surface | How it consumes the snapshot | Enforced by |
|---|---|---|
| Diagrams (`docs/diagrams/`) | `build-theme.mjs` writes `mermaid-config.json` and a generated `classDef` block in each source. Sources name a role, never a color. | `node docs/diagrams/build-theme.mjs --check` and `scripts/tests/coven-design.test.mjs` |
| Website (`website/assets/style.css`) | The `:root` (dark) and `[data-theme=light]` variables equal the tokens in the table below. | `scripts/tests/coven-design.test.mjs`, which also checks text contrast in both themes |
| Slide deck (`slides/community-explainer/slides.md`) | Its `:root` variables equal the tokens in the table below; every other color is a `color-mix` of those variables. | `scripts/tests/coven-design.test.mjs` |

| Website variable | Dark | Light |
|---|---|---|
| `--bg` | `--oc-bg` | `--oc-bg` |
| `--surface` | `--oc-surface-1` | `--oc-surface-2` |
| `--text` | `--oc-text` | `--oc-text` |
| `--muted` | `--oc-text-muted` | `--oc-text-muted` |
| `--line` | `--oc-border` | `--oc-border` |
| `--violet`, `--code` | `--oc-presence` | `--oc-presence` |

| Deck variable | Dark token |
|---|---|
| `--oc-bg` / `--oc-surface` / `--oc-purple-deep` | `--oc-bg` / `--oc-surface-1` / `--oc-surface-3` |
| `--oc-ink` / `--oc-purple-light` / `--oc-purple-mid` | `--oc-text` / `--oc-text-muted` / `--oc-text-subtle` |
| `--oc-purple-accent` | `--oc-presence` |
| `--oc-sage` / `--oc-gold` / `--oc-red` | `--oc-success-text` / `--oc-pending-text` / `--oc-blocked-text` |

## Diagram roles

Diagrams use the dark tokens on their own fills, because a rendered diagram has
a transparent canvas and must read on white and near-black pages alike.

| Role | Fill | Border | Text | Used for |
|---|---|---|---|---|
| `primary` | `--oc-surface-3` | `--oc-presence` | `--oc-text` | the main subject of a diagram |
| `gate` | `--oc-action` | `--oc-on-action` | `--oc-on-action` | the one element a diagram is about (the coven-threads gate, Gate-4 revalidation). At most one per diagram, as with Coven's single primary action. |
| `emphasis` | `--oc-surface-1` | `--oc-presence` | `--oc-text` | a highlighted container |
| `container` | `--oc-surface-1` | `--oc-text-subtle` | `--oc-text-muted` | grouping subgraphs |
| `quiet` | `--oc-surface-2` | `--oc-text-subtle` | `--oc-text-muted` | supporting nodes |
| `derived` | `--oc-bg` | `--oc-text-subtle`, dashed | `--oc-text-subtle` | descriptors and other derived, non-authoritative objects |
| `trusted` | `--oc-surface-1` | `--oc-success-text` | `--oc-text` | the daemon trust boundary; channels with a structural floor |
| `authoritative` | `--oc-surface-3` | `--oc-success-text` | `--oc-text` | authoritative predicates |
| `untrusted` | `--oc-surface-2` | `--oc-blocked-text`, dashed | `--oc-text` | clients and familiar-controlled processes |
| `decision` | `--oc-surface-1` | `--oc-pending-text` | `--oc-text` | branch points and verdict selection |
| `permit` | `--oc-success-bg` | `--oc-success-text` | `--oc-text` | Permit and apply |
| `pending` | `--oc-pending-bg` | `--oc-pending-text` | `--oc-text` | staged or waiting states |
| `reject` | `--oc-blocked-bg` | `--oc-blocked-text` | `--oc-text` | Reject and every refusal |
| forbidden edge | — | light `--tool-net` | `--oc-blocked-text` on the edge-label surface | an edge that must not exist |

Rules:

- **Meaning never rests on hue alone.** Every verdict node says its verdict in
  its label. Derived and untrusted roles are dashed. A forbidden edge keeps its
  dashed, `x`-terminated arrow.
- **Text always sits on a fill the theme owns,** at least 4.5:1 (WCAG AA).
  Borders reach 3:1 against their fill.
- **Lines sit on the page,** so they reach 3:1 on white, GitHub dark
  (`#0d1117`), and both Coven page backgrounds. No single color reaches 4.5:1
  on all of those, so no diagram may put meaningful text directly on the canvas.
  The forbidden edge uses light `--tool-net` because it is the only red in the
  profile that keeps 3:1 on both kinds of page.

## Refreshing the snapshot

1. `node docs/design/extract-tokens.mjs <path to an OpenCoven/ui checkout> <full commit SHA>`
2. `node docs/diagrams/build-theme.mjs`, then `docs/diagrams/render.sh`.
3. Update the website and deck variables until `node --test scripts/tests/coven-design.test.mjs` passes.
4. Review the rendered diagrams on light and dark pages, and say in the pull
   request which upstream change you adopted.

## Exports not yet regenerated

Two committed PDFs predate this palette, and neither can yet be regenerated
from a pinned toolchain:

- `slides/community-explainer/coven-threads-community-explainer.pdf` is an
  export of the deck, whose source now uses the tokens. Slidev runs from a
  global install here, not from the deck's lockfile.
- `docs/coven-threads-explainer.pdf` has no committed source.

Whether to re-export, replace or retire each one is an open decision on #140.
