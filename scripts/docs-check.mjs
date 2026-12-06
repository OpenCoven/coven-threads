#!/usr/bin/env node
// Documentation drift check. Fails when a tracked Markdown file links to a
// repository path that does not exist, or to a heading anchor that the target
// file does not have, and when a document is not reachable from its index:
//
//   docs/*.md and docs/testing/*.md     -> docs/README.md
//   docs/reviews/*.md                   -> docs/reviews/README.md
//   docs/superpowers/{plans,specs}/*.md -> docs/superpowers/README.md
//
// Links outside the repository (other OpenCoven checkouts, URLs) are not
// checked. Dependency-free and offline, so it runs in the fast gate.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const INDEXES = [
  { index: "docs/README.md", members: /^docs\/(?:testing\/)?[^/]+\.md$/ },
  { index: "docs/README.md", members: /^docs\/[^/]+\/README\.md$/ },
  { index: "docs/reviews/README.md", members: /^docs\/reviews\/[^/]+\.md$/ },
  { index: "docs/superpowers/README.md", members: /^docs\/superpowers\/(?:plans|specs)\/[^/]+\.md$/ },
];

// Fenced blocks and inline code never carry links. Headings keep their code
// spans (GitHub slugs them as text), so anchors strip fences only.
export function stripCode(text) {
  return stripFences(text).replace(/(`+)(?:(?!\1)[\s\S])*?\1/g, (span) => span.replace(/[^\n]/g, " "));
}

export function stripFences(text) {
  const lines = text.split("\n");
  let fence = null;
  const kept = lines.map((line) => {
    const marker = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (fence) {
      if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
      return "";
    }
    if (marker) {
      fence = marker[1];
      return "";
    }
    return line;
  });
  return kept.join("\n");
}

export function linkTargets(markdown) {
  const text = stripCode(markdown);
  const targets = [];
  const inline = /\]\(\s*(?:<([^>\n]+)>|([^)\s]+))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;
  for (const match of text.matchAll(inline)) targets.push(match[1] ?? match[2]);
  const reference = /^\s{0,3}\[[^\]]+\]:\s*<?(\S+?)>?(?:\s+.*)?$/gm;
  for (const match of text.matchAll(reference)) targets.push(match[1]);
  return targets;
}

// Remove HTML tags until none remain, then any stray angle bracket, so that
// nested input such as "<scr<script>ipt>" cannot leave a tag behind.
export function stripTags(text) {
  let previous;
  let current = text;
  do {
    previous = current;
    current = current.replace(/<[^<>]*>/g, "");
  } while (current !== previous);
  return current.replace(/[<>]/g, "");
}

// GitHub's heading anchors: lowercase, drop punctuation other than "-" and
// "_", spaces to "-", and "-1", "-2"... for repeats.
export function headingSlug(heading) {
  const text = stripTags(heading.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1"))
    .replace(/`/g, "")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[\s(])[*_](\S(?:.*?\S)?)[*_](?=[\s).,:;!?]|$)/g, "$1$2")
    .trim();
  return text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "").replace(/ /g, "-");
}

export function anchorsOf(markdown) {
  const anchors = new Set();
  const seen = new Map();
  const add = (base) => {
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    anchors.add(count === 0 ? base : `${base}-${count}`);
  };
  const lines = stripFences(markdown).split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const atx = lines[index].match(/^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/);
    if (atx) {
      add(headingSlug(atx[1]));
      continue;
    }
    const next = lines[index + 1];
    if (lines[index].trim() && next !== undefined && /^\s{0,3}(=+|-+)\s*$/.test(next) && !/^\s*[-*+]\s/.test(lines[index])) {
      add(headingSlug(lines[index].trim()));
    }
  }
  for (const match of markdown.matchAll(/<a\s+(?:name|id)="([^"]+)"/g)) anchors.add(match[1]);
  return anchors;
}

function trackedMarkdown(root) {
  const result = spawnSync("git", ["ls-files", "-z", "--", "*.md"], { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error("git ls-files failed");
  return result.stdout.split("\0").filter(Boolean);
}

export function checkDocs(root, files = trackedMarkdown(root)) {
  const problems = [];
  const read = new Map();
  const load = (path) => {
    if (!read.has(path)) read.set(path, readFileSync(join(root, path), "utf8"));
    return read.get(path);
  };
  const anchorCache = new Map();
  const anchors = (path) => {
    if (!anchorCache.has(path)) anchorCache.set(path, anchorsOf(load(path)));
    return anchorCache.get(path);
  };
  const linkedFrom = new Map();

  for (const file of files) {
    const linked = new Set();
    for (const raw of linkTargets(load(file))) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith("//")) continue;
      let target = raw;
      try {
        target = decodeURI(raw);
      } catch {
        // keep the raw spelling
      }
      const hash = target.indexOf("#");
      const pathPart = hash === -1 ? target : target.slice(0, hash);
      const fragment = hash === -1 ? null : target.slice(hash + 1);
      const absolute = pathPart === "" ? join(root, file) : pathPart.startsWith("/") ? join(root, pathPart) : resolve(root, dirname(file), pathPart);
      const repoPath = relative(root, absolute);
      if (repoPath.startsWith(`..${sep}`) || repoPath === "..") continue; // another repository
      const normalized = normalize(repoPath).split(sep).join("/");
      if (!existsSync(absolute)) {
        problems.push(`${file}: broken link ${raw}`);
        continue;
      }
      linked.add(normalized);
      if (fragment && /\.md$/i.test(normalized) && statSync(absolute).isFile()) {
        if (!anchors(normalized).has(fragment.toLowerCase()) && !anchors(normalized).has(fragment)) {
          problems.push(`${file}: missing anchor #${fragment} in ${normalized}`);
        }
      }
    }
    linkedFrom.set(file, linked);
  }

  for (const { index, members } of INDEXES) {
    const listed = linkedFrom.get(index);
    const expected = files.filter((file) => members.test(file) && file !== index);
    if (!listed) {
      if (expected.length) problems.push(`${index}: index is missing but ${expected.length} document(s) need it`);
      continue;
    }
    for (const file of expected) {
      if (!listed.has(file)) problems.push(`${index}: does not link ${file}`);
    }
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const problems = checkDocs(root);
  for (const problem of problems) console.error(`docs-check: ${problem}`);
  console.log(problems.length ? `docs-check: ${problems.length} problem(s)` : "docs-check: clean");
  process.exitCode = problems.length ? 1 : 0;
}
