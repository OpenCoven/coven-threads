# Coven design tokens in this repository

To style a diagram or page, choose a role below and verify the contrast against the pinned palette. For illustration layout and export checks, use the [diagram guide](../diagrams/README.md).

Threads renders its diagrams, documentation website and slide deck in the Coven charcoal-and-lavender language. The colors come from one place: [`coven-tokens.json`](coven-tokens.json), a pinned snapshot of the **OpenCoven brand profile** (`--oc-*` tokens) in `OpenCoven/ui`. The snapshot records the upstream repository, path, full commit and the sha256 of the source file. Nothing in this repository invents a color.

Val chose this profile as the canonical source on 2026-12-06 (#140), over Cave's `--accent-presence` and the website's earlier hand-picked values.

## Where each surface takes its colors

| Surface | How it consumes the snapshot | Enforced by |
|---|---|---|
| Diagrams (`docs/diagrams/`) | `build-theme.mjs` writes `mermaid-config.json` and a generated `classDef` block in each source. Sources name a role, never a color. | `node docs/diagrams/build-theme.mjs --check` and `scripts/tests/coven-design.test.mjs` |
| Website (`website/assets/style.css`) | The `:root` (dark) and `[data-theme=light]` variables equal the tokens in the table below. | `scripts/tests/coven-design.test.mjs`, which also checks text contrast in both themes |
| Slide deck (`slides/community-explainer/style.css`) | Its `:root` variables equal the tokens in the table below; every other color is a `color-mix` of those variables. Slidev loads `style.css` for every slide. | `scripts/tests/coven-design.test.mjs` |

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

Diagrams use the dark tokens on their own fills, because a rendered diagram has a transparent canvas and must read on white and near-black pages alike.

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

- **Meaning never rests on hue alone.** Every verdict node says its verdict in its label. Derived and untrusted roles are dashed. A forbidden edge keeps its dashed, `x`-terminated arrow.
- **Text always sits on a fill the theme owns,** at least 4.5:1 (WCAG AA). Borders reach 3:1 against their fill.
- **Lines sit on the page,** so they reach 3:1 on white, GitHub dark (`#0d1117`), and both Coven page backgrounds. No single color reaches 4.5:1 on all of those, so no diagram may put meaningful text directly on the canvas. The forbidden edge uses light `--tool-net` because it is the only red in the profile that keeps 3:1 on both kinds of page.

## Refreshing the snapshot

1. `node docs/design/extract-tokens.mjs <path to an OpenCoven/ui checkout> <full commit SHA>`
2. `node docs/diagrams/build-theme.mjs`, then `docs/diagrams/render.sh`.
3. Update the website and deck variables until `node --test scripts/tests/coven-design.test.mjs` passes.
4. Review the rendered diagrams on light and dark pages, and say in the pull request which upstream change you adopted.

## Committed exports

- [Community explainer PDF](../../slides/community-explainer/coven-threads-community-explainer.pdf) is the current 12-page deck export. The December 11 refresh explains the daemon boundary, proposal lifecycle, portability, and Phase 5 delivery status. It uses the same palette and pinned Slidev toolchain as the December 6 #140 export.
- `docs/coven-threads-explainer.pdf` is a **dated historical artifact**: a 6-page LaTeX explainer from July 15, 2026 (`299e07a`), typeset before this palette existed. Its source is not in the repository, so it cannot be regenerated or restyled. Val chose to keep it as it is (#140). For current material, use the documentation site and the deck.

To export the deck again from the pinned toolchain (Slidev 52.15.2 from the deck's lockfile):

```sh
pnpm --dir slides/community-explainer install --frozen-lockfile
cd slides/community-explainer
pnpm exec slidev export slides.md --format pdf --executable-path <Chromium binary> --output coven-threads-community-explainer.pdf
```

`playwright-chromium` downloads its own browser only when pnpm is allowed to run its install script, so pass `--executable-path` or run `pnpm exec playwright install chromium-headless-shell` once. The 2026-12-06 export used Chrome for Testing 158.0.8127.18. Slidev labels itself "(global)" whenever it runs from a pnpm store path; that label does not mean an unpinned install.

Before committing an export, check each page with a per-slide PNG export (`--format png`) and confirm no slide's content runs past its bottom edge. Bordered cards add height, and a clipped footer moves to the next PDF page.
