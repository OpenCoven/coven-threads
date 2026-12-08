#!/usr/bin/env node
// Snapshot the OpenCoven brand tokens this repository renders with.
//
//   node docs/design/extract-tokens.mjs <OpenCoven/ui checkout> <full commit SHA>
//
// Reads packages/ui/src/styles/globals.css at that commit (via `git show`,
// so the checkout's working tree is irrelevant) and rewrites
// docs/design/coven-tokens.json. Only `--oc-*` colors and font stacks and the
// `--tool-*` colors are kept, for the light (`:root`) and dark (`.dark`)
// blocks. Re-run it to adopt a newer upstream profile, then regenerate the
// diagram theme and re-render.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SOURCE_PATH = "packages/ui/src/styles/globals.css";

function block(css, selector) {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) throw new Error(`selector not found: ${selector}`);
  let depth = 0;
  for (let index = css.indexOf("{", start); index < css.length; index += 1) {
    if (css[index] === "{") depth += 1;
    else if (css[index] === "}" && --depth === 0) return css.slice(start, index);
  }
  throw new Error(`unterminated block: ${selector}`);
}

function declarations(text) {
  const values = {};
  for (const match of text.matchAll(/(--(?:oc|tool)-[a-z0-9-]+):\s*([^;]+);/g)) {
    values[match[1]] = match[2].replace(/\s+/g, " ").trim();
  }
  return values;
}

export function extractTokens(css) {
  const pick = (values, test) => Object.fromEntries(Object.entries(values).filter(([name, value]) => test(name, value)));
  const isColor = (_, value) => /^#[0-9a-f]{6}$/i.test(value);
  const light = declarations(block(css, ":root"));
  const dark = declarations(block(css, ".dark"));
  return {
    light: pick(light, isColor),
    dark: pick(dark, isColor),
    fonts: pick(light, (name) => name.startsWith("--oc-font-")),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [checkout, commit] = process.argv.slice(2);
  if (!checkout || !/^[0-9a-f]{40}$/.test(commit ?? "")) {
    console.error("usage: node docs/design/extract-tokens.mjs <OpenCoven/ui checkout> <full commit SHA>");
    process.exit(2);
  }
  const shown = spawnSync("git", ["-C", checkout, "show", `${commit}:${SOURCE_PATH}`], { encoding: "utf8" });
  if (shown.status !== 0) {
    console.error(`extract-tokens: cannot read ${SOURCE_PATH} at ${commit}`);
    process.exit(1);
  }
  const snapshot = {
    source: {
      repository: "OpenCoven/ui",
      path: SOURCE_PATH,
      commit,
      sha256: createHash("sha256").update(shown.stdout).digest("hex"),
      profile: "OpenCoven web profile 1.0.0",
    },
    ...extractTokens(shown.stdout),
  };
  const out = join(dirname(fileURLToPath(import.meta.url)), "coven-tokens.json");
  writeFileSync(out, `${JSON.stringify(snapshot, null, 2)}\n`);
  console.log(`extract-tokens: wrote ${Object.keys(snapshot.light).length} light, ${Object.keys(snapshot.dark).length} dark colors and ${Object.keys(snapshot.fonts).length} font stacks`);
}
