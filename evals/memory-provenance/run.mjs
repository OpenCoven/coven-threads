#!/usr/bin/env node
// One-command offline comparative evaluation runner for evals/memory-provenance/.
//
// Evaluates coven-threads-core (real Rust example binary) and 3 deterministic
// offline baselines (stateless-policy, lossy-af, flat-markdown) against
// evals/memory-provenance/corpus/cases.json, runs the 12-mutant mutation-kill
// harness (mutate.mjs), validates the provenance receipt and JSONL verdicts,
// and emits:
//   - run-manifest.json
//   - verdicts.jsonl
//   - scorecard.md
//
// Strict exit code contract:
//   0: 100% coven-threads-core expected agreement + all 4 systems evaluated +
//      100% mutation kills + valid manifest & verdicts
//   2: any coven-threads-core mismatch, surviving/invalid mutant, or validation error
//   3: no exit-2 errors, but at least one pending item
//
// Usage:
//   node evals/memory-provenance/run.mjs [--out <dir>] [--corpus <path>] [--bin <path>] [--skip-build]

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import * as flatMarkdown from "./baselines/flat-markdown.mjs";
import * as lossyAf from "./baselines/lossy-af.mjs";
import * as statelessPolicy from "./baselines/stateless-policy.mjs";
import {
  buildRunManifest,
  buildVerdictRecords,
  computeScorecardStats,
  renderScorecardMarkdown,
  serializeVerdictsJsonl,
  validateRunManifest,
  validateVerdictsJsonl,
  writeReportBundle,
} from "./lib/reporting.mjs";
import {
  defaultThreadsBin,
  invokeThreadsAdapter,
  runMutationSuite,
} from "./mutate.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../..");
const DEFAULT_CORPUS = join(HERE, "corpus/cases.json");
const DEFAULT_OUT = join(HERE, "results");

const BASELINES = [statelessPolicy, lossyAf, flatMarkdown];

const log = (msg) => process.stderr.write(`[memory-provenance] ${msg}\n`);

function runCmd(cmd, args, opts = {}) {
  return spawnSync(cmd, args, {
    encoding: "utf8",
    maxBuffer: 64 << 20,
    ...opts,
  });
}

function buildThreadsAdapter(repoRoot, explicitBin, skipBuild) {
  if (explicitBin) {
    return {
      bin: explicitBin,
      build: existsSync(explicitBin) ? "supplied" : "pending",
      rustc: runCmd("rustc", ["--version"], { cwd: repoRoot }).stdout?.trim() || null,
    };
  }
  const bin = defaultThreadsBin(repoRoot);
  const rustc = runCmd("rustc", ["--version"], { cwd: repoRoot }).stdout?.trim() || null;

  if (skipBuild) {
    return {
      bin,
      build: existsSync(bin) ? "prebuilt" : "pending",
      rustc,
    };
  }

  log("building coven-threads-core adapter (cargo build --locked --example memory_provenance_eval)");
  const build = runCmd(
    "cargo",
    ["build", "--locked", "-p", "coven-threads-core", "--example", "memory_provenance_eval"],
    { cwd: repoRoot },
  );
  if (build.status !== 0 || !existsSync(bin)) {
    return {
      bin: null,
      build: "failed",
      rustc,
      diagnostic: (build.stderr || build.stdout || "cargo build failed")
        .trim()
        .split("\n")
        .slice(-8)
        .join("\n"),
    };
  }
  return { bin, build: "built", rustc };
}

function evaluateBaseline(baseline, corpus) {
  return {
    system: baseline.SYSTEM_ID,
    version: "1.0.0-offline",
    results: corpus.cases.map((c) => baseline.evaluateCase(c)),
  };
}

export function runEvaluation({
  repoRoot = REPO,
  corpusPath = DEFAULT_CORPUS,
  outDir = DEFAULT_OUT,
  threadsBin = null,
  skipBuild = false,
  silent = false,
} = {}) {
  const corpus = JSON.parse(readFileSync(corpusPath, "utf8"));
  const threadsBuild = buildThreadsAdapter(repoRoot, threadsBin, skipBuild);

  const systemResults = {};
  let threadsPending = false;
  let threadsHardError = null;

  if (threadsBuild.build === "failed") {
    threadsHardError = threadsBuild.diagnostic ?? "failed to build Threads adapter";
  } else if (!threadsBuild.bin || threadsBuild.build === "pending") {
    threadsPending = true;
  } else {
    const res = invokeThreadsAdapter(threadsBuild.bin, corpus, null);
    if (!res.ok) {
      threadsHardError = res.error;
    } else {
      systemResults["coven-threads-core"] = {
        system: "coven-threads-core",
        version: res.version,
        results: res.results,
      };
    }
  }

  if (!systemResults["coven-threads-core"]) {
    systemResults["coven-threads-core"] = {
      system: "coven-threads-core",
      version: "pending",
      results: [],
    };
  }

  for (const baseline of BASELINES) {
    systemResults[baseline.SYSTEM_ID] = evaluateBaseline(baseline, corpus);
  }

  const mutationReport = runMutationSuite({
    corpus,
    threadsBin: threadsBuild.bin ?? defaultThreadsBin(repoRoot),
    baselineResults:
      systemResults["coven-threads-core"].results.length === corpus.cases.length
        ? systemResults["coven-threads-core"].results
        : null,
  });

  const stats = computeScorecardStats({
    corpus,
    systemResults,
    mutationResults: mutationReport.results,
  });

  const threadsStats = stats.per_system["coven-threads-core"];
  const threadsMismatches = threadsStats.mismatches.length;
  const anySystemMissing = stats.systems.some(
    (s) => stats.per_system[s].evaluated !== corpus.cases.length,
  );

  let exitCode = 0;
  if (
    threadsHardError !== null ||
    threadsMismatches > 0 ||
    mutationReport.exitCode === 2
  ) {
    exitCode = 2;
  } else if (threadsPending || anySystemMissing || mutationReport.exitCode === 3) {
    exitCode = 3;
  }

  const toolFiles = [
    join(repoRoot, "crates/coven-threads-core/examples/memory_provenance_eval.rs"),
    join(HERE, "corpus/generate.mjs"),
    join(HERE, "lib/reporting.mjs"),
    join(HERE, "baselines/flat-markdown.mjs"),
    join(HERE, "baselines/lossy-af.mjs"),
    join(HERE, "baselines/stateless-policy.mjs"),
    join(HERE, "mutate.mjs"),
    join(HERE, "run.mjs"),
  ];

  const manifest = buildRunManifest({
    repoRoot,
    corpusPath,
    corpus,
    toolFiles,
    systemResults,
    mutationResults: mutationReport.results,
    runtimeInfo: {
      node: process.version,
      rustc: threadsBuild.rustc,
      platform: `${process.platform}-${process.arch}`,
    },
    offline: true,
    exitCode,
  });

  const verdictRecords = buildVerdictRecords({ corpus, systemResults });
  const verdictsText = serializeVerdictsJsonl(verdictRecords);

  const manifestCheck = validateRunManifest(manifest);
  const verdictsCheck = validateVerdictsJsonl(verdictsText, corpus);

  if (exitCode === 0 && (!manifestCheck.ok || !verdictsCheck.ok)) {
    exitCode = 2;
    manifest.exit_code = 2;
  }

  const scorecardMarkdown = renderScorecardMarkdown({
    manifest,
    corpus,
    stats,
    mutationResults: mutationReport.results,
  });

  const written = writeReportBundle({
    outDir,
    manifest,
    verdictRecords,
    scorecardMarkdown,
  });

  if (!silent) {
    const relOut = relative(repoRoot, outDir).split("\\").join("/") || outDir;
    log(`wrote bundle to ${relOut}/{run-manifest.json,verdicts.jsonl,scorecard.md}`);
    for (const sysId of stats.systems) {
      const s = stats.per_system[sysId];
      log(
        `${sysId}: ${s.matched}/${s.total} (${s.accuracy_pct.toFixed(1)}%), ` +
          `fail-open=${s.false_permits}/${s.non_permit_expected} (${s.fail_open_rate_pct.toFixed(1)}%)`,
      );
    }
    const m = stats.mutations;
    log(
      `mutations: killed=${m.killed}/${m.total} (${m.kill_rate_pct.toFixed(1)}%), ` +
        `survived=${m.survived.length}, invalid=${m.invalid.length}, pending=${m.pending.length}`,
    );
    if (threadsHardError) log(`ERROR: ${threadsHardError}`);
    if (!manifestCheck.ok) log(`manifest validation errors: ${manifestCheck.errors.join("; ")}`);
    if (!verdictsCheck.ok) log(`verdicts validation errors: ${verdictsCheck.errors.join("; ")}`);
    log(`exit=${exitCode}`);
  }

  return {
    exitCode,
    manifest,
    stats,
    mutationReport,
    verdictRecords,
    manifestCheck,
    verdictsCheck,
    written,
  };
}

function parseCliArgs(argv) {
  const opts = {
    outDir: DEFAULT_OUT,
    corpusPath: DEFAULT_CORPUS,
    threadsBin: null,
    skipBuild: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--out") {
      opts.outDir = resolve(argv[++i]);
    } else if (arg === "--corpus") {
      opts.corpusPath = resolve(argv[++i]);
    } else if (arg === "--bin") {
      opts.threadsBin = resolve(argv[++i]);
    } else if (arg === "--skip-build") {
      opts.skipBuild = true;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return opts;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    const res = runEvaluation(opts);
    process.exit(res.exitCode);
  } catch (err) {
    log(`ERROR: ${err.stack ?? err.message}`);
    process.exit(2);
  }
}
