import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  check,
  contrast,
  contrastFailures,
  declarations,
  generatedBlock,
  loadTokens,
  sourceProblems,
  themedSource,
} from "../../docs/diagrams/build-theme.mjs";

const tokens = loadTokens();
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

// Which token each surface's variables use; docs/design/README.md documents
// the same mapping.
const WEBSITE = {
  dark: { "--bg": "dark:bg", "--surface": "dark:surface-1", "--text": "dark:text", "--muted": "dark:text-muted", "--line": "dark:border", "--violet": "dark:presence", "--code": "dark:presence" },
  light: { "--bg": "light:bg", "--surface": "light:surface-2", "--text": "light:text", "--muted": "light:text-muted", "--line": "light:border", "--violet": "light:presence", "--code": "light:presence" },
};
const DECK = {
  "--oc-purple-deep": "dark:surface-3", "--oc-purple-mid": "dark:text-subtle", "--oc-purple-light": "dark:text-muted",
  "--oc-purple-accent": "dark:presence", "--oc-gold": "dark:pending-text", "--oc-sage": "dark:success-text",
  "--oc-red": "dark:blocked-text", "--oc-bg": "dark:bg", "--oc-surface": "dark:surface-1", "--oc-ink": "dark:text",
};
const token = (reference) => {
  const [mode, name] = reference.split(":");
  return tokens[mode][`--oc-${name}`];
};
const variables = (css, selector) => {
  const start = css.indexOf(`${selector}{`) === -1 ? css.indexOf(`${selector} {`) : css.indexOf(`${selector}{`);
  assert.notEqual(start, -1, `${selector} not found`);
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((match) => [match[1], match[2].toLowerCase()]));
};

test("the token snapshot is pinned and complete", () => {
  assert.equal(tokens.source.repository, "OpenCoven/ui");
  assert.match(tokens.source.commit, /^[0-9a-f]{40}$/);
  assert.match(tokens.source.sha256, /^[0-9a-f]{64}$/);
  for (const mode of ["light", "dark"]) {
    for (const name of ["bg", "surface-1", "surface-2", "surface-3", "text", "text-muted", "text-subtle", "border", "presence", "action"]) {
      assert.match(tokens[mode][`--oc-${name}`] ?? "", /^#[0-9a-f]{6}$/, `${mode} --oc-${name}`);
    }
  }
  assert.ok(tokens.fonts["--oc-font-reading"]);
});

test("diagram config and every source are generated from the snapshot and pass contrast", () => {
  assert.deepEqual(check(tokens), []);
});

test("contrast failures are reported", () => {
  const weakened = structuredClone(tokens);
  weakened.dark["--oc-text"] = weakened.dark["--oc-surface-3"];
  assert.ok(contrastFailures(weakened).some((line) => line.startsWith("role primary: text on fill")));
  const pale = structuredClone(tokens);
  pale.light["--oc-text-subtle"] = "#eeeeee";
  assert.ok(contrastFailures(pale).some((line) => line.startsWith("lineColor on white page")));
  assert.equal(contrast("#000000", "#ffffff").toFixed(0), "21");
});

test("sources may name roles but never colors", () => {
  assert.deepEqual(sourceProblems("ok.mmd", "flowchart TB\n  A --> B\n  %% PR #430 is not a color\n  class A primary\n"), []);
  assert.match(sourceProblems("x.mmd", "flowchart TB\n  style A fill:#123456\n")[0], /color literal/);
  assert.match(sourceProblems("y.mmd", "flowchart TB\n  linkStyle 0 stroke-width:2px\n").at(-1), /outside the generated block/);
});

test("the generated block defines only the roles and links a source uses", () => {
  const body = "flowchart TB\n  A -.-x B\n  class A,B reject\n  class C gate\n  %% coven-links forbidden: 0\n";
  assert.deepEqual(declarations(body), { roles: ["gate", "reject"], links: [{ kind: "forbidden", index: 0 }] });
  const block = generatedBlock(body, tokens);
  assert.match(block, /classDef gate fill:#[0-9a-f]{6}/);
  assert.match(block, /classDef reject /);
  assert.doesNotMatch(block, /classDef primary/);
  assert.match(block, /linkStyle 0 stroke:#[0-9a-f]{6},color:#[0-9a-f]{6}/);
  assert.equal(themedSource(themedSource(body, tokens), tokens), themedSource(body, tokens), "regeneration is idempotent");
  assert.throws(() => generatedBlock("flowchart TB\n  class A sparkly\n", tokens), /unknown role: sparkly/);
});

test("the documentation website uses the snapshot's colors, readable in both themes", () => {
  const css = read("website/assets/style.css");
  for (const [selector, mode] of [[":root", "dark"], ["[data-theme=light]", "light"]]) {
    const actual = variables(css, selector);
    for (const [name, reference] of Object.entries(WEBSITE[mode])) assert.equal(actual[name], token(reference), `${mode} ${name}`);
    for (const [foreground, background] of [["--text", "--bg"], ["--muted", "--bg"], ["--muted", "--surface"], ["--violet", "--bg"], ["--violet", "--surface"], ["--bg", "--violet"]]) {
      const ratio = contrast(actual[foreground], actual[background]);
      assert.ok(ratio >= 4.5, `${mode}: ${foreground} on ${background} is ${ratio.toFixed(2)}:1`);
    }
  }
});

test("the community explainer deck uses the snapshot's colors, globally", () => {
  // A <style> block inside slides.md is scoped to one slide, so the deck's
  // variables live in style.css, which Slidev loads for every slide.
  assert.doesNotMatch(read("slides/community-explainer/slides.md"), /<style>/);
  const actual = variables(read("slides/community-explainer/style.css"), ":root");
  for (const [name, reference] of Object.entries(DECK)) assert.equal(actual[name], token(reference), name);
});
