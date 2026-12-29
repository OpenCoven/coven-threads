# Architecture diagrams

Which file should you change? Edit the [Mermaid source](src/) and its article together. Regenerate both exports. Each illustration explains a contract. Use [Architecture](../architecture.md) to follow the code and the [delivery ledger](../phases.md#current-decision) to check what actually ran.

The current guide follows the [compatibility manifest](../../e2e/compatibility.toml) at Coven `36ca01e9`. Earlier enforcement drawings described `a88b603d`. The [December release evidence](../phase-5-readiness.md#what-ran) used `f2cba788`. A newer drawing or source link does not extend those results.

| Source | What to check in the drawing and surrounding text | Contract or reading path |
|---|---|---|
| [Stack](src/stack.mmd) | Keep the imported validator inside the daemon. Cross out any independent write. RFC-0001 §5.1 requires isolation. | [Trust boundary](../architecture.md#where-coven-threads-sits) |
| [Enforcement](src/enforcement.mmd) | Follow a protected proposal to refusal before staging. A direct permit still needs commit checks. | [Enforcement flow](../architecture.md#the-end-to-end-enforcement-flow) |
| [Delayed apply](src/delayed-apply-scheduler.mmd) | Keep deadline, human and no-window paths distinct. Every opened window requires exactly one typed close. An owner can attest an unknown outcome separately. A write may have occurred. | [Gate 4](../architecture.md#the-delayed-apply-flow) and [audit lifecycle](../architecture.md#the-audit-lifecycle) |
| [Weave and Thread](src/weave-thread-strand.mmd) | A Thread binds a surface to a writer. The predicate checks the Weave. The dashed descriptor is derived. | [Phase 0 §§2.1–2.3](../../specs/PHASE-0-DESIGN.md) and [Concepts](../concepts.md) |
| [Tension](src/thread-tension-state.mmd) | Draw only transitions. Keep `holds_under` answers, coverage and repair conditions in the [adjacent table](../authority-model.md#the-thread-tension-state-machine). | [Thread](../../crates/coven-threads-core/src/thread.rs) and [fray handling](../../crates/coven-threads-core/src/fray.rs) |
| [Channel matrix](src/channel-strand-matrix.mmd) | Match the [four rows](../channels-and-strands.md#the-four-channels), including Deliberate consent and both Forced strands. Strong labels align the four cells. | [Channel::required_strand_kinds](../../crates/coven-threads-core/src/channel.rs) |

## Regenerating

During bootstrap, install the locked deck dependencies from the repository root. The deck pins `@mermaid-js/mermaid-cli` 11.16.0.

```sh
pnpm --dir slides/community-explainer install --frozen-lockfile
```

Set `PUPPETEER_EXECUTABLE_PATH` to a local Chromium executable if needed. [render.sh](render.sh) also checks the Playwright cache and common Chrome paths. The [render script](render.mjs) loads the site’s bundled Inter before the CLI measures labels and includes the font and its license in each SVG.

```sh
node docs/diagrams/build-theme.mjs
bash docs/diagrams/render.sh
node docs/diagrams/build-theme.mjs --check
node --test scripts/tests/coven-design.test.mjs
npm test --prefix website
npm run build --prefix website
npm run check --prefix website
```

Repeat the render and compare both formats. Check the SVG geometry and inspect any raster difference at article size and in the [site viewer](../../website/README.md#build-and-validate). The generated `handDrawnSeed` stabilizes Mermaid geometry. The December 6 render reproduced all exports byte for byte. In the December 11 refresh, the three updated SVGs reproduced exactly and the stack PNG showed small rasterization differences across repeated renders.

## Colors and dark/light safety

Choose a [design role](../design/README.md#diagram-roles) with `class ID role`. Mark a forbidden edge with `-.-x` and declare its zero-based index in `%% coven-links forbidden: <link index>`. Recount after reordering edges. Only the generator writes colors, `classDef` and `linkStyle` between the theme markers or updates [mermaid-config.json](mermaid-config.json).

Give every label a controlled fill. Check text at 4.5:1 or better and meaningful boundaries and connectors at 3:1 or better. Inspect the transparent canvas against white, GitHub dark and both Threads backgrounds. Check the crossed lines, arrowheads and reading order without relying on color.

Embed the 2× PNG in Markdown with concise alt text. Follow it with an italic consequence and a full-size link to that same PNG in one paragraph. Include a nearby explanation or table that works without images. Open the SVG directly for print. Some image renderers drop Mermaid’s `foreignObject` labels.

## Provenance

The first five drawings were recreated on 2026-07-15 against the frozen design and shipped crate (`threads-986.22`). If a drawing disagrees with RFC-0001, the [Phase 0 design](../../specs/PHASE-0-DESIGN.md), the [Phase 5 decision](../../specs/PHASE-5-APPROVAL-SEMANTICS.md) or the implementation, check the [normative sources](../README.md#normative-sources) before updating it.

- Design doc: `specs/PHASE-0-DESIGN.md` (v0.2 frozen 2026-07-14, tag `v0.2-phase0-design`) — authoritative, with RFC-0001 upstream of it.
- Crate: `crates/coven-threads-core` (tags `v0.1.0`–`v0.1.2`).
- First diagram set rendered 2026-07-15 from the community-explainer deck; recreated the same day against the frozen design + shipped crate after an audit found content drift in all five (worst: the old matrix contradicted `Channel::required_strand_kinds()` on every channel). Audit record: bead `threads-986.22.1`.
- Restyled 2026-12-06 (#140) from the earlier plum palette to the pinned OpenCoven brand profile. Only styling changed: each source's diff, with style, class and generated lines removed, is empty.
