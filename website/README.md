# Coven Threads documentation website

A static documentation site in the visual language of Coven Docs: near-black surfaces, lavender accents, Inter body text, EB Garamond display type, and JetBrains Mono code. The bundled Latin fonts are copied unchanged from `OpenCoven/coven-docs/app/fonts`; their complete SIL Open Font License notices are retained in `assets/fonts/`.

## Build and validate

```sh
cd website
npm ci
npm test
npm run build
npm run check
npm run preview
```

The preview listens on `127.0.0.1:18474` and supports the same clean URLs as Vercel. Stop it with Ctrl-C.

Edit the canonical Markdown in [docs](../docs/README.md). [pages.json](pages.json) selects articles and determines navigation order. Start with one H1 and a lead paragraph. Preserve published anchors. The build derives the outline, reading time and local search index from the article. Links to selected articles use clean local routes. Other repository links use the revision in `dist/provenance.json`.

Follow the [diagram guide](../docs/diagrams/README.md) when changing an illustration. The build copies the checkout’s PNG, SVG and Mermaid files to `dist/diagrams/`. Each caption links to the full PNG. The frame also links to the local Mermaid and SVG files and to the revision on GitHub. Fullscreen, zoom, code copy, theme selection and search enhance the static reading path. The site has no server functions, telemetry, provider keys or remote fonts.

After committing locally, rebuild and compare the recorded revision with `git rev-parse HEAD`. Review the overview, all articles, a missing route, search and the viewer in both themes. Include 320, 390, 768, 1024 and 1440 CSS pixels, 200% zoom, reduced motion and a second engine. Check keyboard navigation, Escape and focus return, touch controls, long tables and code, and the links with JavaScript disabled. A local commit’s GitHub links resolve only once that revision is available there.

## Vercel

Set the project's Root Directory to `website`, Framework Preset to Other, Build Command to `npm run build && npm run check`, and Output Directory to `dist`. The included `vercel.json` sets the same build and output contract, clean URLs, and response headers.

For a checkout deployment, invoke Vercel from the repository root with an existing project configured to use `website`, so its build retains access to the parent Markdown. Do not deploy the `website/` directory alone: canonical content lives in `../docs/`. Alternatively deploy the already-built `dist/` directory as static files with no build command.

```sh
npm ci --prefix website
npm run build --prefix website
npm run check --prefix website
```

Verify the live homepage, a nested documentation route, `search.json`, and `provenance.json` after deployment. A source build is not a deployment receipt. Rollback through the Vercel deployment dashboard to the preceding successful deployment; the site has no data migrations or daemon effects.

The generated `dist/vercel.json` carries clean URLs and headers for a prebuilt static deployment. The root source is not uploaded when deploying only `dist/`.
