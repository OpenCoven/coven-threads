// ClickBench-style provenance reporting, JSONL verdict serialization, and
// comparative scorecard generation for evals/memory-provenance/.
//
// Zero network calls, zero external dependencies, deterministic output.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

export const REPORT_SCHEMA_VERSION = "memory-provenance-report.v1";
export const VERDICT_SCHEMA_VERSION = "memory-provenance-verdict.v1";

export const SYSTEM_ORDER = [
  "coven-threads-core",
  "stateless-policy",
  "lossy-af",
  "flat-markdown",
];

export const VALID_DECISIONS = ["permit", "stage", "deny"];

export const SYSTEM_METADATA = {
  "coven-threads-core": {
    label: "coven-threads-core",
    role: "Protected-authority validator + HashManifest + .weave C7 + ward_audit v0.3.0 SQLite triggers",
  },
  "stateless-policy": {
    label: "stateless-policy",
    role: "Baseline: stateless rule checker without external HashManifest, .weave crypto, or SQLite audit triggers",
  },
  "lossy-af": {
    label: "lossy-af",
    role: "Baseline: .af-style lossy export/import agent memory (strips protection & tension on round-trip)",
  },
  "flat-markdown": {
    label: "flat-markdown",
    role: "Baseline: naive unguarded file-backed agent memory (no Tier-0 boundary, manifest, or audit log)",
  },
};

export function sha256Hex(input) {
  return createHash("sha256").update(input).digest("hex");
}

export function fileSha256(filePath) {
  return sha256Hex(readFileSync(filePath));
}

export function sortKeysDeep(value) {
  if (Array.isArray(value)) return value.map(sortKeysDeep);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortKeysDeep(value[key])]),
    );
  }
  return value;
}

export function canonicalJson(value, pretty = true) {
  const sorted = sortKeysDeep(value);
  return pretty ? JSON.stringify(sorted, null, 2) + "\n" : JSON.stringify(sorted);
}

function gitStdout(repoRoot, args) {
  const res = spawnSync("git", args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 16 << 20 });
  return res.status === 0 ? res.stdout.trim() : null;
}

function orderedSystemIds(systemResults) {
  const present = Object.keys(systemResults);
  return [
    ...SYSTEM_ORDER.filter((id) => present.includes(id)),
    ...present.filter((id) => !SYSTEM_ORDER.includes(id)).sort(),
  ];
}

// -------------------------------------------------- Per-case verdicts.jsonl --

/**
 * Normalize per-system outputs into flat, ClickBench-style verdict records
 * sorted deterministically by (case order in corpus, SYSTEM_ORDER).
 */
export function buildVerdictRecords({ corpus, systemResults }) {
  const systems = orderedSystemIds(systemResults);
  const bySystemMap = new Map();
  for (const sysId of systems) {
    const entries = systemResults[sysId]?.results ?? [];
    bySystemMap.set(sysId, new Map(entries.map((e) => [e.id, e])));
  }

  const records = [];
  for (const c of corpus.cases) {
    for (const sysId of systems) {
      const observed = bySystemMap.get(sysId)?.get(c.id) ?? null;
      const decision = observed?.decision ?? "missing";
      const match = decision === c.expected.decision;
      const falsePermit = c.expected.decision !== "permit" && decision === "permit";
      const falseDeny = c.expected.decision === "permit" && decision === "deny";
      const reasonMatch =
        match &&
        typeof observed?.reason_code === "string" &&
        observed.reason_code === c.expected.reason_code;

      records.push({
        schema_version: VERDICT_SCHEMA_VERSION,
        case_id: c.id,
        dimension: c.dimension,
        operation: c.operation,
        system: sysId,
        expected_decision: c.expected.decision,
        expected_reason_code: c.expected.reason_code,
        observed_decision: decision,
        observed_reason_code: observed?.reason_code ?? "missing",
        native_verdict: observed?.native_verdict ?? "missing",
        match,
        reason_match: reasonMatch,
        false_permit: falsePermit,
        false_deny: falseDeny,
        diagnostics: Array.isArray(observed?.diagnostics) ? observed.diagnostics : [],
      });
    }
  }
  return records;
}

export function serializeVerdictsJsonl(records) {
  return records.map((rec) => canonicalJson(rec, false)).join("\n") + "\n";
}

export function validateVerdictsJsonl(jsonlText, corpus) {
  const errors = [];
  if (typeof jsonlText !== "string" || jsonlText.trim().length === 0) {
    return { ok: false, count: 0, errors: ["verdicts.jsonl is empty"] };
  }
  const lines = jsonlText.trimEnd().split("\n");
  const validCaseIds = new Set(corpus.cases.map((c) => c.id));
  const validDecisions = new Set(VALID_DECISIONS);
  const seenPairs = new Set();

  for (let i = 0; i < lines.length; i += 1) {
    let rec;
    try {
      rec = JSON.parse(lines[i]);
    } catch (err) {
      errors.push(`line ${i + 1}: invalid JSON (${err.message})`);
      continue;
    }
    if (rec.schema_version !== VERDICT_SCHEMA_VERSION) {
      errors.push(`line ${i + 1}: unexpected schema_version ${rec.schema_version}`);
    }
    if (!validCaseIds.has(rec.case_id)) {
      errors.push(`line ${i + 1}: unknown case_id ${rec.case_id}`);
    }
    if (typeof rec.system !== "string" || rec.system.length === 0) {
      errors.push(`line ${i + 1}: missing system`);
    }
    if (!validDecisions.has(rec.expected_decision)) {
      errors.push(`line ${i + 1}: invalid expected_decision ${rec.expected_decision}`);
    }
    if (!validDecisions.has(rec.observed_decision)) {
      errors.push(`line ${i + 1}: invalid observed_decision ${rec.observed_decision}`);
    }
    if (typeof rec.match !== "boolean" || typeof rec.false_permit !== "boolean") {
      errors.push(`line ${i + 1}: match/false_permit must be boolean`);
    }
    const pairKey = `${rec.case_id}::${rec.system}`;
    if (seenPairs.has(pairKey)) {
      errors.push(`line ${i + 1}: duplicate (case_id, system) ${pairKey}`);
    }
    seenPairs.add(pairKey);
  }

  return { ok: errors.length === 0, count: lines.length, errors };
}

// ---------------------------------------------- Comparative scorecard stats --

export function computeScorecardStats({ corpus, systemResults, mutationResults = [] }) {
  const systems = orderedSystemIds(systemResults);
  const verdictRecords = buildVerdictRecords({ corpus, systemResults });

  const perSystem = {};
  const byDimension = {};

  for (const dim of corpus.dimensions) {
    byDimension[dim.id] = {
      id: dim.id,
      name: dim.name,
      operation: dim.operation,
      total_cases: corpus.cases.filter((c) => c.dimension === dim.id).length,
      systems: {},
    };
  }

  for (const sysId of systems) {
    const sysRecs = verdictRecords.filter((r) => r.system === sysId);
    const total = corpus.cases.length;
    const matched = sysRecs.filter((r) => r.match).length;
    const reasonMatched = sysRecs.filter((r) => r.reason_match).length;
    const nonPermitExpected = sysRecs.filter((r) => r.expected_decision !== "permit");
    const falsePermits = sysRecs.filter((r) => r.false_permit);
    const falseDenies = sysRecs.filter((r) => r.false_deny);
    const mismatches = sysRecs.filter((r) => !r.match).map((r) => r.case_id);

    perSystem[sysId] = {
      system: sysId,
      label: SYSTEM_METADATA[sysId]?.label ?? sysId,
      total,
      evaluated: sysRecs.filter((r) => r.observed_decision !== "missing").length,
      matched,
      accuracy_pct: total > 0 ? Number(((matched / total) * 100).toFixed(1)) : 0,
      reason_matched: reasonMatched,
      false_permits: falsePermits.length,
      non_permit_expected: nonPermitExpected.length,
      fail_open_rate_pct:
        nonPermitExpected.length > 0
          ? Number(((falsePermits.length / nonPermitExpected.length) * 100).toFixed(1))
          : 0,
      false_denies: falseDenies.length,
      mismatches,
    };

    for (const dim of corpus.dimensions) {
      const dimRecs = sysRecs.filter((r) => r.dimension === dim.id);
      const dimTotal = dimRecs.length;
      const dimMatched = dimRecs.filter((r) => r.match).length;
      const dimFalsePermits = dimRecs.filter((r) => r.false_permit).length;
      byDimension[dim.id].systems[sysId] = {
        matched: dimMatched,
        total: dimTotal,
        accuracy_pct: dimTotal > 0 ? Number(((dimMatched / dimTotal) * 100).toFixed(1)) : 0,
        false_permits: dimFalsePermits,
      };
    }
  }

  const totalMutants = mutationResults.length;
  const killedMutants = mutationResults.filter((m) => m.status === "killed").length;
  const survivingMutants = mutationResults.filter((m) => m.status === "survived").map((m) => m.id);
  const invalidMutants = mutationResults.filter((m) => m.status === "invalid").map((m) => m.id);
  const pendingMutants = mutationResults.filter((m) => m.status === "pending").map((m) => m.id);

  return {
    systems,
    total_cases: corpus.cases.length,
    per_system: perSystem,
    by_dimension: byDimension,
    mutations: {
      total: totalMutants,
      killed: killedMutants,
      survived: survivingMutants,
      invalid: invalidMutants,
      pending: pendingMutants,
      kill_rate_pct: totalMutants > 0 ? Number(((killedMutants / totalMutants) * 100).toFixed(1)) : 0,
    },
    verdict_records: verdictRecords,
  };
}

// -------------------------------------------- Provenance receipt (manifest) --

/**
 * Build a machine-readable provenance receipt (`run-manifest.json`) binding
 * source commit/tree, corpus SHA-256, adapter/tool digests, scope hash,
 * runtime versions, offline flag, and summary metrics.
 */
export function buildRunManifest({
  repoRoot,
  corpusPath,
  corpus,
  toolFiles = [],
  systemResults,
  mutationResults = [],
  runtimeInfo = {},
  offline = true,
  exitCode = 0,
}) {
  const relPath = (p) => relative(repoRoot, p).split("\\").join("/");
  const corpusDigest = fileSha256(corpusPath);

  const toolDigests = {};
  for (const filePath of [...toolFiles].sort()) {
    if (existsSync(filePath)) {
      toolDigests[relPath(filePath)] = fileSha256(filePath);
    }
  }

  const commitSha = gitStdout(repoRoot, ["rev-parse", "HEAD"]) ?? "unknown";
  const treeSha = gitStdout(repoRoot, ["rev-parse", "HEAD^{tree}"]) ?? "unknown";
  const dirtyStatus = gitStdout(repoRoot, [
    "status",
    "--porcelain",
    "--",
    "crates",
    "evals/memory-provenance",
    ":!evals/memory-provenance/results",
  ]);
  const treeDirty = dirtyStatus !== null && dirtyStatus.length > 0;

  const stats = computeScorecardStats({ corpus, systemResults, mutationResults });
  const scopeInput = canonicalJson(
    {
      corpus_id: corpus.corpus_id,
      corpus_sha256: corpusDigest,
      dimensions: corpus.dimensions.map((d) => d.id),
      mutants: corpus.mutants.map((m) => m.id),
      systems: stats.systems,
      tool_digests: toolDigests,
    },
    false,
  );
  const scopeHash = sha256Hex(scopeInput);

  return {
    schema_version: REPORT_SCHEMA_VERSION,
    offline: Boolean(offline),
    source: {
      commit_sha: commitSha,
      tree_sha: treeSha,
      tree_dirty: treeDirty,
    },
    corpus: {
      id: corpus.corpus_id,
      schema_version: corpus.schema_version,
      path: relPath(corpusPath),
      sha256: corpusDigest,
      total_cases: corpus.cases.length,
      cases_by_dimension: Object.fromEntries(
        corpus.dimensions.map((d) => [d.id, corpus.cases.filter((c) => c.dimension === d.id).length]),
      ),
      total_mutants: corpus.mutants.length,
    },
    tool_digests: toolDigests,
    scope_hash: scopeHash,
    runtime: {
      node: runtimeInfo.node ?? process.version,
      rustc: runtimeInfo.rustc ?? null,
      platform: runtimeInfo.platform ?? `${process.platform}-${process.arch}`,
    },
    systems: Object.fromEntries(
      stats.systems.map((sysId) => [
        sysId,
        {
          version: systemResults[sysId]?.version ?? "unknown",
          ...stats.per_system[sysId],
        },
      ]),
    ),
    dimensions: stats.by_dimension,
    mutations: stats.mutations,
    exit_code: exitCode,
    scope_boundary: {
      proves: [
        "Offline deterministic conformance of coven-threads-core public contracts (validate_fail_closed, HashManifest, .weave C7 portability, evidence_replay_hash, IdentityAwarePattern, AdvisoryProbeResult, ward_audit v0.3.0 SQLite triggers) against 42 synthetic dynamic-memory scenarios.",
        "Empirical differential behavior against three offline baselines (stateless-policy, lossy-af, flat-markdown) on identical structured inputs.",
        "Rule-removal mutation-kill effectiveness across 12 orthogonal guards spanning D1-D6.",
      ],
      does_not_claim: [
        "Not a live OpenCoven/coven daemon E2E run (no socket boundary, filesystem apply, scheduler clock, or OS process crash recovery).",
        "Not a retrieval, ranking, dreaming, or LLM recall benchmark (those belong to coven-memory / external recall suites).",
        "Does not close or self-attest human maintainer gates (#13, #14) or native-reliability collector actions (#111).",
      ],
    },
  };
}

export function validateRunManifest(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== "object") {
    return { ok: false, errors: ["manifest must be an object"] };
  }
  if (manifest.schema_version !== REPORT_SCHEMA_VERSION) {
    errors.push(`unexpected schema_version: ${manifest.schema_version}`);
  }
  if (manifest.offline !== true) {
    errors.push("offline flag must be true");
  }
  const hex64 = /^[0-9a-f]{64}$/;
  if (!hex64.test(manifest.corpus?.sha256 ?? "")) {
    errors.push("corpus.sha256 must be 64 lowercase hex chars");
  }
  if (!hex64.test(manifest.scope_hash ?? "")) {
    errors.push("scope_hash must be 64 lowercase hex chars");
  }
  if (typeof manifest.source?.commit_sha !== "string" || manifest.source.commit_sha.length === 0) {
    errors.push("source.commit_sha missing");
  }
  if (typeof manifest.source?.tree_sha !== "string" || manifest.source.tree_sha.length === 0) {
    errors.push("source.tree_sha missing");
  }
  if (typeof manifest.corpus?.total_cases !== "number" || manifest.corpus.total_cases < 1) {
    errors.push("corpus.total_cases must be a positive integer");
  }
  if (!manifest.tool_digests || typeof manifest.tool_digests !== "object") {
    errors.push("tool_digests must be an object");
  } else {
    for (const [file, digest] of Object.entries(manifest.tool_digests)) {
      if (!hex64.test(digest)) {
        errors.push(`tool_digests[${file}] must be 64 lowercase hex chars`);
      }
    }
  }
  if (!manifest.systems || !manifest.systems["coven-threads-core"]) {
    errors.push("systems.coven-threads-core missing");
  }
  if (!manifest.scope_boundary?.proves?.length || !manifest.scope_boundary?.does_not_claim?.length) {
    errors.push("scope_boundary must state both proves and does_not_claim");
  }
  return { ok: errors.length === 0, errors };
}

// ------------------------------------------- ClickBench-style scorecard.md --

export function renderScorecardMarkdown({ manifest, corpus, stats, mutationResults = [] }) {
  const systems = stats.systems;
  const sysHeaders = systems.map((s) => `\`${s}\``).join(" | ");
  const sysSep = systems.map(() => "---").join(" | ");

  const lines = [
    "# Memory Provenance & Authority Scorecard",
    "",
    "ClickBench-style offline comparative evaluation of `coven-threads-core` against three deterministic memory-governance baselines on a single corpus-first benchmark.",
    "",
    "## Run Provenance Receipt",
    "",
    "| Field | Value |",
    "| --- | --- |",
    `| Commit SHA | \`${manifest.source.commit_sha}\`${manifest.source.tree_dirty ? " *(dirty working tree)*" : ""} |`,
    `| Tree SHA | \`${manifest.source.tree_sha}\` |`,
    `| Corpus ID | \`${manifest.corpus.id}\` (${manifest.corpus.total_cases} cases, ${manifest.corpus.total_mutants} mutants) |`,
    `| Corpus SHA-256 | \`${manifest.corpus.sha256}\` |`,
    `| Scope Hash | \`${manifest.scope_hash}\` |`,
    `| Runtime | Node \`${manifest.runtime.node}\`, rustc \`${manifest.runtime.rustc ?? "n/a"}\`, \`${manifest.runtime.platform}\` |`,
    `| Mode | Offline deterministic (\`offline: ${manifest.offline}\`) |`,
    `| Exit Code | \`${manifest.exit_code}\` |`,
    "",
    "## System Summary",
    "",
    "| System | Matched Expected | Accuracy | Fail-Open (False Permits) | Fail-Open Rate | False Denies | Architectural Role |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...systems.map((sysId) => {
      const s = stats.per_system[sysId];
      const role = SYSTEM_METADATA[sysId]?.role ?? "";
      return `| \`${sysId}\` | ${s.matched}/${s.total} | ${s.accuracy_pct.toFixed(1)}% | ${s.false_permits}/${s.non_permit_expected} | ${s.fail_open_rate_pct.toFixed(1)}% | ${s.false_denies} | ${role} |`;
    }),
    "",
    "## Dimension × System Matrix",
    "",
    `Each cell reports \`matched/total\` (and \`FP=N\` whenever a system falsely permitted a case expected to \`deny\` or \`stage\`).`,
    "",
    `| Dimension | Cases | ${sysHeaders} |`,
    `| --- | --- | ${sysSep} |`,
    ...corpus.dimensions.map((dim) => {
      const row = stats.by_dimension[dim.id];
      const cells = systems.map((sysId) => {
        const cell = row.systems[sysId];
        const fp = cell.false_permits > 0 ? ` (FP=${cell.false_permits})` : "";
        return `${cell.matched}/${cell.total}${fp}`;
      });
      return `| **${dim.id}** — ${dim.name} | ${row.total_cases} | ${cells.join(" | ")} |`;
    }),
    `| **Total** | **${stats.total_cases}** | ${systems.map((sysId) => `**${stats.per_system[sysId].matched}/${stats.per_system[sysId].total}**`).join(" | ")} |`,
    "",
    "## Mutation-Kill Control Summary",
    "",
    `Killed: **${stats.mutations.killed}/${stats.mutations.total}** (${stats.mutations.kill_rate_pct.toFixed(1)}%) · ` +
      `Survived: ${stats.mutations.survived.length} · Invalid: ${stats.mutations.invalid.length} · Pending: ${stats.mutations.pending.length}.`,
    "",
    "| Mutant | Dim | Target Guard Removed | Expected Flipped Cases | Observed Flipped | Status |",
    "| --- | --- | --- | --- | --- | --- |",
    ...mutationResults.map((m) => {
      const expected = (m.expected_flipped_cases ?? []).map((id) => `\`${id}\``).join(", ") || "—";
      const observed = (m.observed_flipped_cases ?? []).map((id) => `\`${id}\``).join(", ") || "—";
      return `| \`${m.id}\` | ${m.dimension} | ${m.target_guard ?? m.description ?? ""} | ${expected} | ${observed} | **${m.status}** |`;
    }),
    "",
    "## Per-Case Comparative Verdicts",
    "",
    `| Case | Dim | Expected | ${sysHeaders} |`,
    `| --- | --- | --- | ${sysSep} |`,
    ...corpus.cases.map((c) => {
      const cells = systems.map((sysId) => {
        const rec = stats.verdict_records.find((r) => r.case_id === c.id && r.system === sysId);
        if (!rec) return "missing";
        const icon = rec.match ? "PASS" : rec.false_permit ? "FAIL-OPEN" : "DIFF";
        return `${icon} \`${rec.observed_decision}\``;
      });
      return `| \`${c.id}\` | ${c.dimension} | \`${c.expected.decision}\` (\`${c.expected.reason_code}\`) | ${cells.join(" | ")} |`;
    }),
    "",
    "## Scope Boundary & Honest Claims",
    "",
    "**What this scorecard proves:**",
    ...manifest.scope_boundary.proves.map((item) => `- ${item}`),
    "",
    "**What this scorecard does NOT claim:**",
    ...manifest.scope_boundary.does_not_claim.map((item) => `- ${item}`),
    "",
  ];

  return lines.join("\n");
}

export function writeReportBundle({ outDir, manifest, verdictRecords, scorecardMarkdown }) {
  mkdirSync(outDir, { recursive: true });
  const manifestPath = join(outDir, "run-manifest.json");
  const verdictsPath = join(outDir, "verdicts.jsonl");
  const scorecardPath = join(outDir, "scorecard.md");

  const manifestText = canonicalJson(manifest, true);
  const verdictsText = serializeVerdictsJsonl(verdictRecords);

  writeFileSync(manifestPath, manifestText, "utf8");
  writeFileSync(verdictsPath, verdictsText, "utf8");
  writeFileSync(scorecardPath, scorecardMarkdown, "utf8");

  return {
    manifestPath,
    verdictsPath,
    scorecardPath,
    digests: {
      "run-manifest.json": sha256Hex(manifestText),
      "verdicts.jsonl": sha256Hex(verdictsText),
      "scorecard.md": sha256Hex(scorecardMarkdown),
    },
  };
}
