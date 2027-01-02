#!/usr/bin/env node
// Offline mutation-kill harness for evals/memory-provenance/.
//
// Runs the coven-threads-core evaluation adapter once per declared mutant in
// corpus/cases.json (12 orthogonal guards spanning D1-D6), verifying that each
// removed guard flips the exact expected case(s) and zero unrelated cases.
//
// Exit code contract:
//   0: 100% baseline agreement + 100% mutants killed (zero survived/invalid/pending)
//   2: baseline mismatch, any surviving mutant, or any invalid/over-broad mutant
//   3: no exit-2 failures, but at least one pending item
//
// Usage:
//   node evals/memory-provenance/mutate.mjs [--corpus <path>] [--bin <path>] [--mutant <id>] [--json]

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../..");
const DEFAULT_CORPUS = join(HERE, "corpus/cases.json");

export function defaultThreadsBin(repoRoot = REPO) {
  if (process.env.MEMORY_PROVENANCE_THREADS_BIN) {
    return process.env.MEMORY_PROVENANCE_THREADS_BIN;
  }
  const targetDir = process.env.CARGO_TARGET_DIR ?? join(repoRoot, "target");
  const exe =
    process.platform === "win32"
      ? "memory_provenance_eval.exe"
      : "memory_provenance_eval";
  return join(targetDir, "debug", "examples", exe);
}

export function invokeThreadsAdapter(binPath, corpus, mutantId = null) {
  const args = mutantId ? ["--mutant", mutantId] : [];
  const env = { ...process.env };
  if (mutantId) {
    env.MEMORY_PROVENANCE_MUTANT = mutantId;
  } else {
    delete env.MEMORY_PROVENANCE_MUTANT;
  }

  const proc = spawnSync(binPath, args, {
    input: JSON.stringify({ cases: corpus.cases }),
    encoding: "utf8",
    maxBuffer: 64 << 20,
    env,
  });

  if (proc.error) {
    return {
      ok: false,
      exit: proc.status ?? 1,
      error: `failed to execute adapter: ${proc.error.message}`,
      results: [],
    };
  }
  if (proc.status !== 0) {
    return {
      ok: false,
      exit: proc.status,
      error: (proc.stderr || proc.stdout || `adapter exited ${proc.status}`).trim(),
      results: [],
    };
  }
  try {
    const parsed = JSON.parse(proc.stdout);
    if (!Array.isArray(parsed.results)) {
      return {
        ok: false,
        exit: 0,
        error: "adapter JSON missing results array",
        results: [],
      };
    }
    return {
      ok: true,
      exit: 0,
      version: parsed.version ?? "unknown",
      mutant: parsed.mutant ?? null,
      results: parsed.results,
    };
  } catch (err) {
    return {
      ok: false,
      exit: 0,
      error: `adapter produced invalid JSON: ${err.message}`,
      results: [],
    };
  }
}

export function evaluateMutantSpec({
  corpus,
  baselineById,
  mutant,
  evaluateMutant,
}) {
  if (mutant.pending === true) {
    return {
      id: mutant.id,
      dimension: mutant.dimension,
      description: mutant.description ?? "",
      target_guard: mutant.target_guard ?? "",
      expected_flipped_cases: [...(mutant.expected_flipped_cases ?? [])].sort(),
      observed_flipped_cases: [],
      missing_flips: [...(mutant.expected_flipped_cases ?? [])].sort(),
      unexpected_flips: [],
      status: "pending",
      diagnostic: mutant.pending_reason ?? "mutant marked pending",
    };
  }

  const runRes = evaluateMutant(mutant.id, corpus);
  const expected = [...(mutant.expected_flipped_cases ?? [])].sort();

  if (!runRes || runRes.ok !== true) {
    return {
      id: mutant.id,
      dimension: mutant.dimension,
      description: mutant.description ?? "",
      target_guard: mutant.target_guard ?? "",
      expected_flipped_cases: expected,
      observed_flipped_cases: [],
      missing_flips: expected,
      unexpected_flips: [],
      status: "invalid",
      diagnostic: runRes?.error ?? "mutant execution failed",
    };
  }

  const mutatedById = new Map(runRes.results.map((r) => [r.id, r]));
  if (mutatedById.size !== corpus.cases.length) {
    return {
      id: mutant.id,
      dimension: mutant.dimension,
      description: mutant.description ?? "",
      target_guard: mutant.target_guard ?? "",
      expected_flipped_cases: expected,
      observed_flipped_cases: [],
      missing_flips: expected,
      unexpected_flips: [],
      status: "invalid",
      diagnostic: `mutant returned ${mutatedById.size}/${corpus.cases.length} cases`,
    };
  }

  const observedFlipped = [];
  for (const c of corpus.cases) {
    const baseDecision = baselineById.get(c.id)?.decision;
    const mutDecision = mutatedById.get(c.id)?.decision;
    if (mutDecision !== baseDecision) {
      observedFlipped.push(c.id);
    }
  }
  observedFlipped.sort();

  const expectedSet = new Set(expected);
  const observedSet = new Set(observedFlipped);
  const missingFlips = expected.filter((id) => !observedSet.has(id));
  const unexpectedFlips = observedFlipped.filter((id) => !expectedSet.has(id));

  let status;
  let diagnostic = null;
  if (expected.length === 0) {
    status = "invalid";
    diagnostic = "mutant declares zero expected_flipped_cases";
  } else if (missingFlips.length > 0) {
    status = "survived";
    diagnostic = `expected case(s) did not flip: ${missingFlips.join(", ")}`;
  } else if (unexpectedFlips.length > 0) {
    status = "invalid";
    diagnostic = `unexpected case(s) flipped: ${unexpectedFlips.join(", ")}`;
  } else {
    status = "killed";
  }

  return {
    id: mutant.id,
    dimension: mutant.dimension,
    description: mutant.description ?? "",
    target_guard: mutant.target_guard ?? "",
    expected_flipped_cases: expected,
    observed_flipped_cases: observedFlipped,
    missing_flips: missingFlips,
    unexpected_flips: unexpectedFlips,
    status,
    diagnostic,
  };
}

export function runMutationSuite({
  corpus,
  threadsBin = defaultThreadsBin(),
  baselineResults = null,
  mutants = null,
  evaluateMutant = null,
}) {
  const targetMutants = mutants ?? corpus.mutants ?? [];
  const evaluator =
    evaluateMutant ?? ((mutantId, c) => invokeThreadsAdapter(threadsBin, c, mutantId));

  if (!evaluateMutant && !existsSync(threadsBin)) {
    const pendingResults = targetMutants.map((m) => ({
      id: m.id,
      dimension: m.dimension,
      description: m.description ?? "",
      target_guard: m.target_guard ?? "",
      expected_flipped_cases: [...(m.expected_flipped_cases ?? [])].sort(),
      observed_flipped_cases: [],
      missing_flips: [...(m.expected_flipped_cases ?? [])].sort(),
      unexpected_flips: [],
      status: "pending",
      diagnostic: `Threads adapter binary not found at ${threadsBin}`,
    }));
    return {
      ok: false,
      exitCode: 3,
      baselineOk: false,
      baselineMismatches: [],
      results: pendingResults,
      summary: {
        total: pendingResults.length,
        killed: 0,
        survived: 0,
        invalid: 0,
        pending: pendingResults.length,
      },
    };
  }

  let baseEntries = baselineResults;
  if (!baseEntries) {
    const baseRun = evaluator(null, corpus);
    if (!baseRun.ok) {
      return {
        ok: false,
        exitCode: 2,
        baselineOk: false,
        baselineMismatches: ["baseline-execution-error"],
        error: baseRun.error,
        results: targetMutants.map((m) => ({
          id: m.id,
          dimension: m.dimension,
          description: m.description ?? "",
          target_guard: m.target_guard ?? "",
          expected_flipped_cases: [...(m.expected_flipped_cases ?? [])].sort(),
          observed_flipped_cases: [],
          missing_flips: [...(m.expected_flipped_cases ?? [])].sort(),
          unexpected_flips: [],
          status: "invalid",
          diagnostic: `baseline failed: ${baseRun.error}`,
        })),
        summary: {
          total: targetMutants.length,
          killed: 0,
          survived: 0,
          invalid: targetMutants.length,
          pending: 0,
        },
      };
    }
    baseEntries = baseRun.results;
  }

  const baselineById = new Map(baseEntries.map((r) => [r.id, r]));
  const baselineMismatches = corpus.cases
    .filter((c) => baselineById.get(c.id)?.decision !== c.expected.decision)
    .map((c) => c.id);

  const results = targetMutants.map((mutant) =>
    evaluateMutantSpec({
      corpus,
      baselineById,
      mutant,
      evaluateMutant: evaluator,
    }),
  );

  const killed = results.filter((r) => r.status === "killed").length;
  const survived = results.filter((r) => r.status === "survived").length;
  const invalid = results.filter((r) => r.status === "invalid").length;
  const pending = results.filter((r) => r.status === "pending").length;

  const hasHardFailure =
    baselineMismatches.length > 0 ||
    survived > 0 ||
    invalid > 0 ||
    results.length === 0;
  const hasPending = pending > 0;
  const exitCode = hasHardFailure ? 2 : hasPending ? 3 : 0;

  return {
    ok: exitCode === 0,
    exitCode,
    baselineOk: baselineMismatches.length === 0,
    baselineMismatches,
    results,
    summary: {
      total: results.length,
      killed,
      survived,
      invalid,
      pending,
    },
  };
}

function parseCliArgs(argv) {
  const opts = {
    corpusPath: DEFAULT_CORPUS,
    threadsBin: defaultThreadsBin(),
    mutantFilter: null,
    json: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--corpus") {
      opts.corpusPath = resolve(argv[++i]);
    } else if (arg === "--bin") {
      opts.threadsBin = resolve(argv[++i]);
    } else if (arg === "--mutant") {
      opts.mutantFilter = argv[++i];
    } else if (arg === "--json") {
      opts.json = true;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return opts;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    const corpus = JSON.parse(readFileSync(opts.corpusPath, "utf8"));
    let mutants = corpus.mutants;
    if (opts.mutantFilter) {
      mutants = corpus.mutants.filter((m) => m.id === opts.mutantFilter);
      if (mutants.length === 0) {
        // Run unknown mutant explicitly so invalid mutant handling exits 2.
        mutants = [
          {
            id: opts.mutantFilter,
            dimension: "unknown",
            description: "CLI-supplied mutant filter",
            target_guard: "unknown",
            expected_flipped_cases: ["unknown"],
          },
        ];
      }
    }
    const report = runMutationSuite({
      corpus,
      threadsBin: opts.threadsBin,
      mutants,
    });
    if (opts.json) {
      process.stdout.write(JSON.stringify(report, null, 2) + "\n");
    } else {
      const s = report.summary;
      process.stderr.write(
        `[mutate] killed=${s.killed}/${s.total} survived=${s.survived} invalid=${s.invalid} pending=${s.pending} exit=${report.exitCode}\n`,
      );
      for (const r of report.results) {
        if (r.status !== "killed") {
          process.stderr.write(
            `[mutate] ${r.status.toUpperCase()} ${r.id}: ${r.diagnostic ?? ""}\n`,
          );
        }
      }
    }
    process.exit(report.exitCode);
  } catch (err) {
    process.stderr.write(`[mutate] ERROR: ${err.message}\n`);
    process.exit(2);
  }
}
