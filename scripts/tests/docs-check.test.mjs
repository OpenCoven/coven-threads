import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { anchorsOf, checkDocs, headingSlug, linkTargets, stripTags } from "../docs-check.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

test("repository documentation has no broken links, anchors or unindexed documents", () => {
  assert.deepEqual(checkDocs(ROOT), []);
});

test("heading slugs follow GitHub, including code spans and punctuation", () => {
  // Headings that exist in this repository and are linked by fragment.
  assert.equal(headingSlug("Phase 5 — Approval semantics `[ACTIVE]`"), "phase-5--approval-semantics-active");
  assert.equal(headingSlug("The `ward.audit` store"), "the-wardaudit-store");
  assert.equal(headingSlug("Why isn't it `.af`-compatible?"), "why-isnt-it-af-compatible");
  assert.equal(headingSlug("6. Recorded design defaults (Val; human coherence acceptance pending)"),
    "6-recorded-design-defaults-val-human-coherence-acceptance-pending");
  assert.equal(headingSlug("**Bold** and [a link](x.md) with `snake_case`"), "bold-and-a-link-with-snake_case");
  assert.equal(headingSlug("_Emphasis_ stays text"), "emphasis-stays-text");
});

test("HTML tags are stripped completely, including nested and unbalanced ones", () => {
  assert.equal(stripTags("<scr<script>ipt>alert(1)</script>"), "alert(1)");
  assert.equal(stripTags("a <b>bold</b> < c >"), "a bold ");
  assert.equal(stripTags("x < y and y > z"), "x  z");
  assert.doesNotMatch(stripTags("<<a>b<c>>d"), /[<>]/);
  assert.equal(headingSlug("Install <code>coven</code> <sup>beta</sup>"), "install-coven-beta");
  assert.equal(headingSlug("<scr<script>ipt>Heading"), "heading");
});

test("anchors count repeats and ignore fenced headings", () => {
  const anchors = anchorsOf("# Same\n\n## Same\n\n```\n# Not a heading\n```\n\nSetext\n------\n\n<a id=\"custom\"></a>\n");
  assert.deepEqual([...anchors].sort(), ["custom", "same", "same-1", "setext"]);
});

test("link targets skip code and include reference definitions", () => {
  const markdown = [
    "See [a](a.md#x) and ![img](\n  img.png).",
    "`[not](code.md)` and",
    "```",
    "[fenced](fenced.md)",
    "```",
    "[ref]: ref.md \"title\"",
    "[spaced]( <b c.md> )",
  ].join("\n");
  assert.deepEqual(linkTargets(markdown), ["a.md#x", "img.png", "b c.md", "ref.md"]);
});

function git(cwd, args) {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" } });
  assert.equal(result.status, 0, result.stderr);
}

test("a fixture repository reports each kind of drift", (t) => {
  const root = mkdtempSync(join(tmpdir(), "docs-check-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const write = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  write("README.md", "[docs](docs/README.md) [gone](docs/missing.md) [sibling](../other-repo/x.md) [web](https://example.invalid)\n");
  write("docs/README.md", "# Docs\n\n## Real heading\n\n[concepts](concepts.md#real) [self](#real-heading) [bad](#nope) [reviews](reviews/README.md)\n");
  write("docs/concepts.md", "# Concepts\n\n## Real\n");
  write("docs/orphan.md", "# Orphan\n");
  write("docs/testing/e2e.md", "# E2E\n");
  write("docs/reviews/README.md", "[one](2026-01-01-one.md)\n");
  write("docs/reviews/2026-01-01-one.md", "# One\n");
  write("docs/reviews/2026-01-02-two.md", "# Two\n");
  write("docs/superpowers/plans/2026-01-01-plan.md", "# Plan\n");
  git(root, ["init", "-q"]);
  git(root, ["add", "-A"]);

  assert.deepEqual(checkDocs(root).sort(), [
    "README.md: broken link docs/missing.md",
    "docs/README.md: does not link docs/orphan.md",
    "docs/README.md: does not link docs/testing/e2e.md",
    "docs/README.md: missing anchor #nope in docs/README.md",
    "docs/reviews/README.md: does not link docs/reviews/2026-01-02-two.md",
    "docs/superpowers/README.md: index is missing but 1 document(s) need it",
  ]);
});
