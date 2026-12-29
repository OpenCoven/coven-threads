import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual as equal } from "node:util";
import { compatibilityTargets } from "../run-daemon-canary.mjs";
import { verifyArtifactIndex } from "./daemon-artifact-archive.mjs";
import { replayEvidence } from "./daemon-evidence-replay.mjs";
import { parseTestCounts, qualifyJourneys, readJourneyInventory } from "./daemon-reliability-evidence.mjs";
import { qualifyReport } from "./daemon-retention.mjs";
import { captureKind, inventory, inventoryDigest, inventoryPath } from "./daemon-recovery-cases.mjs";
import { inspectHistory } from "./daemon-recovery-history.mjs";
import { checkCaptures, readCaptures } from "./daemon-recovery-captures.mjs";

const dispatch = "7b6b03117d285306e4008baf8ed503ac7a01f9b6";
const squash = "e5ac062f6a53b59b229bc9e47a4b1a20c97c417d";
const original = 50521526871;
const lock = "ea5152c3e4363b280a37f09600e3dfbbd5a9f1c831403a5960719147cb9b83b1";
const manifest = "6ce9c167377e085a4d01de6e1d7284c3b4d292e35d59cab79d94847322662c68";
const overlay = "0ba41ad0a6526dd7828721d1353a893f95ae7d5d0833ab72de5960dd647582fe";
const artifacts = {
  linux: { id: 17323650908, sha: "0025755ddf5483c0115a553a4724fa85cfe943a7e822bcf5c1a7fef74cbd1a6d",
    state: "8469cdcdead451daafe6fd63e5fbe4a2bed2620f13b8863abb5fb3d2deb093de" },
  macos: { id: 17323542763, sha: "874eefb1deff9a7d7a6229b8d93eb0e0ce64f67a9aed25a7dbdf7e9d83d9b356",
    state: "89e7491f0296df48ca6b24803dab35b6fe7527f69b6eedf7ab4cf7fa1c335ff5" },
  windows: { id: 17323567879, sha: "933a5c5ffbf9658d12948c7f1482db82a5c5765d39655a0609be264b99ffbf4d",
    state: "22edcef37f6f402da76e68289f7a728778ec815fdad88600f97448c7018deffe" },
};
const sha256 = path => createHash("sha256").update(readFileSync(path)).digest("hex");
const read = path => JSON.parse(readFileSync(path, "utf8"));

export function selectSource(digest, platform, run, threads = dispatch) {
  if (platform === undefined && run === undefined) platform = Object.keys(artifacts).find(os => artifacts[os].sha === digest);
  const artifact = artifacts[platform];
  if (!Object.hasOwn(artifacts, platform) || !/^[0-9a-f]{64}$/.test(digest)) throw new Error("unreviewed artifact");
  const comparison = run !== undefined;
  if (comparison ? (!/^[1-9][0-9]*$/.test(run) || !Number.isSafeInteger(Number(run)) || Number(run) === original ||
      ![dispatch, squash].includes(threads)) : (artifact.sha !== digest || threads !== dispatch)) {
    throw new Error("unreviewed artifact, run or source");
  }
  return { mode: comparison ? "comparison" : "original", run_id: comparison ? Number(run) : original,
    artifact_id: comparison ? null : artifact.id, sha256: digest, platform, attempt: 1, event: "workflow_dispatch",
    threads_sha: threads, threads_tree: "d594825dea55879ecf70bc9442ca87cf04417f9b",
    coven_sha: inventory.coven_ref, coven_tree: "9cb775080f770235bdd5f96d1922aadcb2b8aa40",
    committed_threads: "5a4f2321419b079ce97f822b7ed3bf97d7b25017", inventory_sha256: inventoryDigest };
}

export function checkManifest(m, platform, threads = dispatch) {
  const expected = { platform, result: "passed", failure: null,
    command: "cargo test --locked -p coven-cli --test threads_e2e --features threads-test-clock -- --nocapture",
    setup_completed: true, fixture_evidence_captured: true,
    local_threads_override_active: true, coven_dirty: true, threads_dirty: false, threads_commit: threads,
    coven_commit: inventory.coven_ref, coven_lock_sha256: overlay, coven_manifest_sha256: manifest,
    threads_manifest_sha256: "59b22c08fa8daf8fe5bb31490f994857e7f638ac4c3bcc8cf17d22bb48f4c984",
    coven_state_sha256: artifacts[platform].state,
    threads_state_sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855" };
  return manifestDifferences(m, expected);
}

export function manifestDifferences(m, fields) {
  const expected = { ...fields };
  const restarts = ["wrong-replay-bytes", "restored-without-veto", "lost-after-deadline"].includes(m.scenario);
  if (restarts) expected.daemon_launch = "owned_foreground";
  const findings = Object.keys(expected).filter(key => m[key] !== expected[key]);
  if (restarts && !(Array.isArray(m.daemon_lifecycle) && m.daemon_lifecycle.length === 8 &&
      m.daemon_lifecycle.every((step, i) => step?.command_status === 0 &&
        step.operation === (i % 2 ? "daemon stop" : "daemon serve")))) findings.push("daemon_lifecycle");
  return findings;
}

export function checkTargets(targets, platform) {
  const counts = { linux: [168, 45, 39, 34], macos: [167, 45, 39, 34], windows: [143, 44, 35, 33] }[platform];
  const daemon = new Set();
  for (const [i, t] of targets.entries()) {
    const binaries = t.executables.filter(exe => exe.target === "coven");
    if (t.target !== compatibilityTargets[i] || t.counts.passed !== counts[i] || binaries.length !== 1) return false;
    daemon.add(binaries[0].sha256);
  }
  return targets.length === counts.length && daemon.size === 1;
}

export function compareInventory(expected, names) {
  return { unclassified: names.filter(n => !expected.includes(n)).sort(), missing: expected.filter(n => !names.includes(n)).sort() };
}

export function assessJourney({ journey, rows, captures, platform, rules }) {
  const { scenario, source } = journey;
  const history = inspectHistory(scenario, rows, rules);
  const findings = [...history.findings, ...checkCaptures(scenario, rows, captures, platform, rules)];
  for (const key of ["audit_capture_unavailable", "open_window_without_rows"]) if (journey[key]) findings.push(key);
  const kind = source === "state/ward-audit.jsonl" ? "jsonl" : source && rows.length ? "snapshot" : "none";
  if (kind !== captureKind(scenario, rules)) findings.push("capture-source");
  if (journey.unknown_events.length) findings.push("unknown-event");
  if (source === "state/ward-audit.jsonl" && !captures.census) findings.push("missing-census");
  const disposition = findings.includes("unclassified") ? "unclassified" : findings.length ? "review-required" :
    !source || !rows.length ? "no-audit-evidence" : history.windows.some(w => !w.terminal) ? "open" : "recorded";
  const windows = findings.length ? history.windows.map(w => ({
    ...w, disposition, route: null, expected_disposition: w.disposition,
  })) : history.windows;
  return { scenario, source, disposition, findings: [...new Set(findings)].sort(), windows };
}

// Only call on a fresh private extraction. The ZIP digest is verified before
// extraction and the complete file index before any evidence is interpreted.
export function verifyRecovery(root, coven, source) {
  verifyArtifactIndex(root);
  const report = read(join(root, "reliability.json")), observation = read(join(root, "observation.json"));
  qualifyReport(source, report, observation);
  if (observation.stage !== "complete" || observation.requested_coven_ref !== source.coven_sha ||
      observation.rustc !== report.rustc || observation.cargo !== report.cargo ||
      observation.threads_version !== "0.3.0" || !checkTargets(report.target_runs, source.platform) ||
      observation.coven_lock_before_sha256 !== lock || observation.coven_lock_overlay_sha256 !== overlay ||
      sha256(join(coven, "Cargo.lock")) !== lock || sha256(join(coven, "crates/coven-cli/Cargo.toml")) !== manifest ||
      !equal(read(join(root, "targets.json")), report.target_runs)) throw new Error("source or target receipt mismatch");
  for (const target of report.target_runs) {
    const counts = parseTestCounts(readFileSync(join(root, target.target + ".stdout.log"), "utf8"));
    if (!equal(counts, target.counts)) throw new Error("libtest count mismatch");
  }
  const expected = readJourneyInventory(inventoryPath, coven, source.coven_sha, source.platform);
  const base = join(root, "journeys");
  const manifests = readdirSync(base).sort().map(dir => read(join(base, dir, "manifest.json")));
  const changes = compareInventory(expected, manifests.map(m => m.scenario));
  const problems = manifests.flatMap(m => {
    const fields = checkManifest(m, source.platform, source.threads_sha);
    return fields.length ? [{ scenario: m.scenario, fields }] : [];
  });
  const header = { schema_version: "opencoven.threads-recovery-review/v1", source, ...changes, source_mismatches: problems };
  if (changes.unclassified.length || changes.missing.length || problems.length) {
    return { ...header, status: "unclassified", journeys: [] };
  }
  const actual = qualifyJourneys(base, { ...observation, platform: source.platform, expected_scenarios: expected });
  if (!equal(actual, report.journeys)) throw new Error("journey report differs from manifests or JUnit");
  const journeys = [];
  const replay = replayEvidence(root, { inspect({ journey, rows, directory }) {
    journeys.push(assessJourney({ journey, rows, captures: readCaptures(directory), platform: source.platform }));
  } });
  journeys.sort((a, b) => a.scenario < b.scenario ? -1 : 1);
  const histories = journeys.flatMap(j => j.windows);
  return { ...header, status: journeys.some(j => j.findings.length) ? "review-required" : "matches-reviewed-behavior",
    limits: "Manual rehearsal only. An expected hold is unresolved. Missing rows establish no outcome. No authority or Phase 5 acceptance.",
    counts: { manifests: actual.manifests, junit: actual.junit_cases, windows: histories.length,
      without_audit: replay.summary.journeys_without_audit_rows.length,
      zero_terminal: histories.filter(w => w.terminal_count === 0).length,
      one_terminal: histories.filter(w => w.terminal_count === 1).length,
      repeated_openings: histories.filter(w => w.openings > 1).length,
      restore_rows: histories.reduce((n, w) => n + w.restore_ids.length, 0),
      refusal_journeys: journeys.filter(j => j.scenario.startsWith("restore-refuse-")).length },
    journeys };
}
