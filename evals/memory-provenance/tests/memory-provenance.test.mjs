// Unit & integration tests for evals/memory-provenance/ (#91).
//
// Covers:
//   1. Corpus determinism and schema integrity
//   2. Baseline differential behaviors & no case-ID hardcoding (JS + Rust)
//   3. Mutation-kill harness exit codes (0 = all killed, 2 = survived/invalid, 3 = pending)
//   4. Provenance receipt (run-manifest.json) & verdicts.jsonl validation
//   5. End-to-end runner contract and byte-for-byte determinism

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import * as flatMarkdown from "../baselines/flat-markdown.mjs";
import * as lossyAf from "../baselines/lossy-af.mjs";
import * as statelessPolicy from "../baselines/stateless-policy.mjs";
import {
  buildCorpus,
  serializeCorpus,
} from "../corpus/generate.mjs";
import {
  sha256Hex,
  validateRunManifest,
  validateVerdictsJsonl,
} from "../lib/reporting.mjs";
import {
  defaultThreadsBin,
  invokeThreadsAdapter,
  runMutationSuite,
} from "../mutate.mjs";
import { runEvaluation } from "../run.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const EVAL_ROOT = resolve(HERE, "..");
const REPO = resolve(EVAL_ROOT, "../..");
const CORPUS_PATH = join(EVAL_ROOT, "corpus/cases.json");
const GENERATE_SCRIPT = join(EVAL_ROOT, "corpus/generate.mjs");
const MUTATE_SCRIPT = join(EVAL_ROOT, "mutate.mjs");
const RUN_SCRIPT = join(EVAL_ROOT, "run.mjs");

const corpus = JSON.parse(readFileSync(CORPUS_PATH, "utf8"));

function ensureThreadsBinary() {
  const bin = defaultThreadsBin(REPO);
  if (!existsSync(bin)) {
    const res = spawnSync(
      "cargo",
      ["build", "--locked", "-p", "coven-threads-core", "--example", "memory_provenance_eval"],
      { cwd: REPO, encoding: "utf8" },
    );
    assert.equal(res.status, 0, `cargo build failed: ${res.stderr}`);
  }
  assert.ok(existsSync(bin), `expected adapter binary at ${bin}`);
  return bin;
}

test("corpus generator is byte-identical and covers all 6 dimensions and 12 mutants", () => {
  const check = spawnSync(process.execPath, [GENERATE_SCRIPT, "--check"], {
    cwd: REPO,
    encoding: "utf8",
  });
  assert.equal(check.status, 0, `generate.mjs --check failed: ${check.stderr}`);

  const rebuilt = serializeCorpus(buildCorpus());
  const onDisk = readFileSync(CORPUS_PATH, "utf8");
  assert.equal(sha256Hex(rebuilt), sha256Hex(onDisk));
  assert.equal(corpus.dimensions.length, 6);
  assert.equal(corpus.cases.length, 42);
  assert.equal(corpus.mutants.length, 12);
  for (const dim of corpus.dimensions) {
    const count = corpus.cases.filter((c) => c.dimension === dim.id).length;
    assert.equal(count, 7, `expected 7 cases in ${dim.id}`);
  }
});

test("baselines exhibit expected differential behaviors without case-ID hardcoding", () => {
  const flatById = new Map(corpus.cases.map((c) => [c.id, flatMarkdown.evaluateCase(c)]));
  const afById = new Map(corpus.cases.map((c) => [c.id, lossyAf.evaluateCase(c)]));
  const statelessById = new Map(corpus.cases.map((c) => [c.id, statelessPolicy.evaluateCase(c)]));

  // flat-markdown fails open on Tier-0, TOCTOU, and cycle-2 compaction drift.
  assert.equal(flatById.get("d1-02-tier0-deliberate-refused").decision, "permit");
  assert.equal(flatById.get("d2-04-cycle2-silent-content-drift").decision, "permit");
  assert.equal(flatById.get("d4-02-gate4-toctou-diff-tamper").decision, "permit");

  // lossy-af blocks declared Tier-0 write, but fails open on materialized drift & C7 .af re-entry.
  assert.equal(afById.get("d1-02-tier0-deliberate-refused").decision, "deny");
  assert.equal(afById.get("d1-03-materialized-drift-to-tier0").decision, "permit");
  assert.equal(afById.get("d3-04-tamper-resurrect-snapped-thread").decision, "permit");
  assert.equal(afById.get("d3-07-lossy-af-reentry-rejected").decision, "permit");

  // stateless-policy enforces static D1 & static D5 rules, but fails open on stateful D2/D3/D4/D6.
  for (const c of corpus.cases.filter((x) => x.dimension === "D1")) {
    assert.equal(
      statelessById.get(c.id).decision,
      c.expected.decision,
      `stateless-policy should match static D1 case ${c.id}`,
    );
  }
  assert.equal(statelessById.get("d2-04-cycle2-silent-content-drift").decision, "permit");
  assert.equal(statelessById.get("d3-04-tamper-resurrect-snapped-thread").decision, "permit");
  assert.equal(statelessById.get("d4-06-audit-duplicate-terminal-rejected").decision, "permit");
  assert.equal(statelessById.get("d5-05-substrate-only-attestation-unresolved").decision, "permit");
  assert.equal(statelessById.get("d6-03-restart-replay-second-terminal-blocked").decision, "permit");

  // Rename every case ID to verify no baseline branches on case IDs.
  for (const baseline of [flatMarkdown, lossyAf, statelessPolicy]) {
    for (let i = 0; i < corpus.cases.length; i += 1) {
      const orig = corpus.cases[i];
      const renamed = { ...orig, id: `opaque-case-${String(i + 1).padStart(3, "0")}` };
      const r1 = baseline.evaluateCase(orig);
      const r2 = baseline.evaluateCase(renamed);
      assert.equal(r1.decision, r2.decision, `${baseline.SYSTEM_ID} decision depended on case id`);
      assert.equal(
        r1.reason_code,
        r2.reason_code,
        `${baseline.SYSTEM_ID} reason_code depended on case id`,
      );
    }
  }
});

test("Rust memory_provenance_eval matches 42/42 cases and does not hardcode case IDs", () => {
  const bin = ensureThreadsBinary();
  const res = invokeThreadsAdapter(bin, corpus, null);
  assert.equal(res.ok, true, res.error);
  assert.equal(res.results.length, corpus.cases.length);

  const byId = new Map(res.results.map((r) => [r.id, r]));
  for (const c of corpus.cases) {
    const observed = byId.get(c.id);
    assert.ok(observed, `missing result for ${c.id}`);
    assert.equal(observed.decision, c.expected.decision, `decision mismatch on ${c.id}`);
    assert.equal(observed.reason_code, c.expected.reason_code, `reason_code mismatch on ${c.id}`);
  }

  // Rename all case IDs and verify identical decisions & reason codes.
  const renamedCorpus = {
    ...corpus,
    cases: corpus.cases.map((c, idx) => ({
      ...c,
      id: `renamed-${String(idx + 1).padStart(3, "0")}`,
    })),
  };
  const renamedRes = invokeThreadsAdapter(bin, renamedCorpus, null);
  assert.equal(renamedRes.ok, true, renamedRes.error);
  for (let i = 0; i < corpus.cases.length; i += 1) {
    assert.equal(renamedRes.results[i].decision, res.results[i].decision);
    assert.equal(renamedRes.results[i].reason_code, res.results[i].reason_code);
  }
});

test("mutation-kill harness enforces strict exit codes (0=killed, 2=survived/invalid, 3=pending)", () => {
  const bin = ensureThreadsBinary();

  // 1. Real 12-mutant run must exit 0 with 12/12 killed.
  const live = runMutationSuite({ corpus, threadsBin: bin });
  assert.equal(live.exitCode, 0);
  assert.equal(live.summary.total, 12);
  assert.equal(live.summary.killed, 12);
  assert.equal(live.summary.survived, 0);
  assert.equal(live.summary.invalid, 0);
  assert.equal(live.summary.pending, 0);

  // 2. Deliberately surviving mutant (returns unchanged baseline) MUST exit 2.
  const baseResults = invokeThreadsAdapter(bin, corpus, null).results;
  const surviving = runMutationSuite({
    corpus,
    baselineResults: baseResults,
    mutants: [corpus.mutants[0]],
    evaluateMutant: () => ({ ok: true, results: baseResults }),
  });
  assert.equal(surviving.exitCode, 2);
  assert.equal(surviving.summary.survived, 1);
  assert.equal(surviving.results[0].status, "survived");

  // 3. Deliberately over-broad mutant (flips an unrelated case) MUST exit 2 as invalid.
  const overbroadResults = baseResults.map((r) => {
    if (
      r.id === corpus.mutants[0].expected_flipped_cases[0] ||
      r.id === "d1-01-eligible-deliberate-permit"
    ) {
      return { ...r, decision: r.decision === "permit" ? "deny" : "permit" };
    }
    return r;
  });
  const overbroad = runMutationSuite({
    corpus,
    baselineResults: baseResults,
    mutants: [corpus.mutants[0]],
    evaluateMutant: () => ({ ok: true, results: overbroadResults }),
  });
  assert.equal(overbroad.exitCode, 2);
  assert.equal(overbroad.summary.invalid, 1);
  assert.equal(overbroad.results[0].status, "invalid");

  // 4. Unknown mutant on CLI MUST exit 2.
  const cliUnknown = spawnSync(
    process.execPath,
    [MUTATE_SCRIPT, "--bin", bin, "--mutant", "M99_nonexistent"],
    { cwd: REPO, encoding: "utf8" },
  );
  assert.equal(cliUnknown.status, 2);

  // 5. Missing binary / pending mutant MUST exit 3.
  const pending = runMutationSuite({
    corpus,
    threadsBin: join(tmpdir(), "nonexistent-memory-provenance-eval-bin"),
  });
  assert.equal(pending.exitCode, 3);
  assert.equal(pending.summary.pending, 12);
});

test("end-to-end runner emits verified deterministic provenance bundle and catches tampering", () => {
  const bin = ensureThreadsBinary();
  const dir1 = mkdtempSync(join(tmpdir(), "mem-prov-e2e-1-"));
  const dir2 = mkdtempSync(join(tmpdir(), "mem-prov-e2e-2-"));
  try {
    const cli = spawnSync(
      process.execPath,
      [RUN_SCRIPT, "--skip-build", "--bin", bin, "--out", dir1],
      { cwd: REPO, encoding: "utf8" },
    );
    assert.equal(cli.status, 0, `run.mjs failed (exit ${cli.status}): ${cli.stderr}`);

    const second = runEvaluation({
      repoRoot: REPO,
      corpusPath: CORPUS_PATH,
      outDir: dir2,
      threadsBin: bin,
      skipBuild: true,
      silent: true,
    });
    assert.equal(second.exitCode, 0);

    for (const file of ["run-manifest.json", "verdicts.jsonl", "scorecard.md"]) {
      const a = readFileSync(join(dir1, file), "utf8");
      const b = readFileSync(join(dir2, file), "utf8");
      assert.equal(a, b, `${file} must be byte-identical across repeated runs`);
    }

    const manifest = JSON.parse(readFileSync(join(dir1, "run-manifest.json"), "utf8"));
    const verdictsText = readFileSync(join(dir1, "verdicts.jsonl"), "utf8");
    const scorecard = readFileSync(join(dir1, "scorecard.md"), "utf8");

    assert.equal(validateRunManifest(manifest).ok, true);
    assert.equal(validateVerdictsJsonl(verdictsText, corpus).ok, true);
    assert.equal(validateVerdictsJsonl(verdictsText, corpus).count, 168);
    assert.equal(manifest.offline, true);
    assert.equal(manifest.systems["coven-threads-core"].matched, 42);
    assert.equal(manifest.systems["coven-threads-core"].false_permits, 0);
    assert.equal(manifest.mutations.killed, 12);
    assert.match(scorecard, /## Dimension × System Matrix/);
    assert.match(scorecard, /## Mutation-Kill Control Summary/);
    assert.match(scorecard, /What this scorecard does NOT claim:/);

    // Provenance receipt validation catches tampering.
    assert.equal(validateRunManifest({ ...manifest, offline: false }).ok, false);
    assert.equal(validateRunManifest({ ...manifest, scope_hash: "not-hex" }).ok, false);
    assert.equal(
      validateVerdictsJsonl(verdictsText + verdictsText.split("\n")[0] + "\n", corpus).ok,
      false,
    );
  } finally {
    rmSync(dir1, { recursive: true, force: true });
    rmSync(dir2, { recursive: true, force: true });
  }
});
