import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { isDeepStrictEqual as equal } from "node:util";
import { compatibilityTargets } from "../run-daemon-canary.mjs";
import { extractArtifact, verifyArtifactIndex } from "./daemon-artifact-archive.mjs";
import { checkJourneyFiles, parseTestCounts } from "./daemon-reliability-evidence.mjs";
import { replayEvidence } from "./daemon-evidence-replay.mjs";
import { assessJourney, manifestDifferences } from "./daemon-recovery.mjs";
import { readCaptures } from "./daemon-recovery-captures.mjs";
import { profile, processId } from "./daemon-transitions.mjs";

const dependency = "5a4f2321419b079ce97f822b7ed3bf97d7b25017";
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const read = path => readFileSync(path, "utf8");
const manifest = "crates/coven-cli/Cargo.toml";

export function committedFields(p) {
  const windows = p.platform === "windows";
  const publication = ["25d6c4507f0acabfbfa77e84c1c2530dec3c2515",
    "df2bae16cbc8fb23b71b284842b05a34c18d8ca9",
    "cf970e4b91057f9b5217c505ba823c8b1cdd81fd",
    "d79c8561a9e9fef74aa410bed5c2793bd231d4c1",
    "8181bc7e223c572a60a53401fc50fb5959f5754c"].includes(p.sha);
  return {
    platform: p.platform, coven_commit: p.sha, coven_dirty: false, coven_state_sha256: hash(""),
    local_threads_override_active: false, threads_commit: dependency, threads_dirty: true,
    // Untracked .cargo-ok only, verified independently against the Git checkout.
    threads_state_sha256: "e3f9ad050974054ecfbdbb5d8c67e4959c96a39b4e05e8458bf90ef53385c93b",
    threads_manifest_sha256: "59b22c08fa8daf8fe5bb31490f994857e7f638ac4c3bcc8cf17d22bb48f4c984",
    coven_lock_sha256: publication ? "eb035f3723cc50ef4605f9340140379de5f005cb8f6c24caf38907e03ff012da" :
      windows ? "742a70f3f2499be50fdf3698053e69a4aacb3666e291c2b447bba488d26d08a4" :
        "ea5152c3e4363b280a37f09600e3dfbbd5a9f1c831403a5960719147cb9b83b1",
    coven_manifest_sha256: publication ? "7b456e4274d4c55998ebd2c67dfd1878a589b10e54fac7f2c19f063eeaebcd33" :
      windows ? "64dabc8d9940649e5f4c0a16d1b40604805937fc4a67f0ae2b77912f7f565fcc" :
        "6ce9c167377e085a4d01de6e1d7284c3b4d292e35d59cab79d94847322662c68",
    command: "cargo test --locked -p coven-cli --test threads_e2e --features threads-test-clock -- --nocapture",
    failure: null,
  };
}

export function verifyMetadata(m) {
  const cli = m.packages.filter(x => x.name === "coven-cli");
  const lib = m.packages.filter(x => x.name === "coven-threads-core");
  const clients = m.resolve.nodes.filter(x => x.id === cli[0]?.id);
  const deps = clients.flatMap(n => n.deps.filter(d => d.name === "coven_threads_core"));
  if (cli.length !== 1 || clients.length !== 1 || !clients[0].features?.includes("threads-test-clock") ||
      lib.length !== 1 || deps.length !== 1 || deps[0].pkg !== lib[0].id ||
      lib[0].source !== "git+https://github.com/OpenCoven/coven-threads?rev=" + dependency + "#" + dependency) {
    throw new Error("unexpected committed dependency");
  }
}

export function verifyExecution(p, receipt, metadata, checksums) {
  const cli = metadata.packages.find(pkg => pkg.name === "coven-cli");
  if (receipt.binaries_sha256 !== hash(checksums) || receipt.sha !== p.sha || receipt.tree !== p.tree || receipt.exit !== 0 ||
      receipt.workspace !== metadata.workspace_root || receipt.target !== metadata.target_directory ||
      !receipt.workspace?.startsWith("/") || !receipt.target?.startsWith("/") ||
      cli?.manifest_path !== join(receipt.workspace, manifest)) throw new Error("inconsistent execution receipt");
}

export function verifyTargets(p, log, binaries, target) {
  if (/^(?:error:|test .* \.\.\. FAILED\s*$)/m.test(log)) throw new Error("failed target in log");
  const sections = log.split(/^ +Running tests\//m);
  if (sections.length !== 5 || sections[0].includes("test result:") || binaries.length !== 5 ||
      !binaries.includes("coven")) throw new Error("missing or extra targets");
  return compatibilityTargets.map((name, i) => {
    const section = sections[i + 1];
    const match = /^(threads_\w+)\.rs \(.*\/([^/\n]+)\)\r?\n/.exec(section);
    const counts = parseTestCounts(section);
    const expected = [p.platform === "linux" ? 168 : 167, 45, 39, 34];
    if (p.rules.has("untrusted-diverged")) expected[0]++;
    if (p.rules.has("probe-capacity")) expected[0]++;
    if (p.rules.has("transaction-live-recheck")) expected[0] += 5;
    if (p.rules.has("terminal-capacity-hold-retry")) expected[0] += 2;
    if (p.rules.has("restore-publication-identities")) expected[0] += 18;
    if (match?.[1] !== name || !section.startsWith(name + ".rs (" + join(target, "debug/deps", match[2]) + ")") || !new RegExp("^" + name + "-[0-9a-f]{16}$").test(match[2]) ||
        !binaries.includes(match[2]) || counts.passed !== expected[i]) throw new Error("inconsistent target or executable " + name);
    return { name, binary: match[2], passed: counts.passed };
  });
}

function execution(p, root, digest) {
  if (hash(readFileSync(join(root, "artifact-index.json"))) !== digest) throw new Error("wrong index digest");
  const { files } = verifyArtifactIndex(root);
  const pre = read(join(root, "pre"));
  if (read(join(root, "post")) !== pre) throw new Error("dependency metadata changed");
  const metadata = JSON.parse(pre);
  verifyMetadata(metadata);
  const checksums = read(join(root, "binaries.sha256"));
  verifyExecution(p, JSON.parse(read(join(root, "execution.json"))), metadata, checksums);
  const binaries = readdirSync(join(root, "bin")).sort();
  const targets = verifyTargets(p, read(join(root, "cargo.log")), binaries, metadata.target_directory);
  const executables = files.filter(f => f.path.startsWith("bin/"));
  verifyExecutables(executables, binaries, checksums);
  return { targets, executables };
}

export function verifyExecutables(executables, binaries, receipt) {
  const lines = receipt.trimEnd().split("\n").sort();
  const expected = executables.map(f => f.sha256 + "  " + f.path).sort();
  if (!equal(lines, expected) || !equal(executables.map(f => f.path).sort(), binaries.map(n => "bin/" + n)) ||
      executables.some(f => f.bytes === 0) || new Set(executables.map(f => f.sha256)).size !== 5) {
    throw new Error("inconsistent executable evidence");
  }
}

// The Git checkout supplies independent fixture bytes. Input manifests do
// not choose the producer. Windows CI archived only the journey directories.
export function reviewSource(platform, coven, path, digest) {
  const git = (...args) => execFileSync("git", ["--no-optional-locks", "-C", coven, ...args], { encoding: "utf8" }).trim();
  const [sha, tree] = git("rev-parse", "HEAD", "HEAD^{tree}").split("\n");
  const p = profile(sha, platform);
  const fields = committedFields(p);
  if (p.tree !== tree || git("status", "--porcelain")) throw new Error("dirty or unexpected producer tree");
  for (const [file, expected] of Object.entries({ ...p.fixtures, "Cargo.lock": fields.coven_lock_sha256,
    [manifest]: fields.coven_manifest_sha256 })) {
    const bytes = readFileSync(join(coven, file));
    const crlf = platform === "windows" && [manifest, "Cargo.lock"].includes(file);
    if (hash(crlf ? bytes.toString().replaceAll("\n", "\r\n") : bytes) !== expected) throw new Error("source mismatch " + file);
  }
  const temp = mkdtempSync(join(tmpdir(), "threads-review-"));
  try {
    const windows = platform === "windows";
    const root = windows ? join(temp, "windows") : join(path, "journeys");
    if (windows) extractArtifact(path, digest, root);
    const receipts = windows ? null : execution(p, path, digest);
    const processes = new Set();
    const counts = checkJourneyFiles(root, p.names, m => {
      processes.add(processId(m));
      const errors = manifestDifferences(m, fields);
      if (errors.length) throw new Error("source mismatch " + m.scenario + " " + errors.join(","));
      return true;
    });
    if (processes.size !== 1) throw new Error("mixed journey processes");
    const results = [];
    const report = replayEvidence(root, { inspect({ journey, rows, directory }) {
      const captures = readCaptures(directory);
      const result = assessJourney({ journey, rows, captures, platform, rules: p.rules });
      result.findings.push(...verifyExperiment(JSON.parse(read(join(directory, "manifest.json"))), captures.stages, rows[0]?.proposal_id));
      // Replace run-specific IDs by proposal position, preserving cross-window order.
      const ids = [...new Set(rows.map(r => r.proposal_id))];
      result.events = rows.map(r => [ids.indexOf(r.proposal_id), r.event_type, r.decision]);
      results.push(result);
    } });
    const windowsSeen = results.flatMap(j => j.windows);
    const summary = { manifests: counts.manifests, junit: counts.junit_cases, windows: windowsSeen.length,
      without_audit: report.summary.journeys_without_audit_rows.length,
      zero_terminal: windowsSeen.filter(w => !w.terminal_count).length,
      one_terminal: windowsSeen.filter(w => w.terminal_count === 1).length,
      multiple_terminal: windowsSeen.filter(w => w.terminal_count > 1).length,
      repeated_openings: windowsSeen.filter(w => w.openings > 1).length,
      restore_rows: windowsSeen.reduce((n,w) => n + w.restore_ids.length, 0),
      refusal_journeys: results.filter(j => j.scenario.startsWith("restore-refuse-")).length };
    return { p, results, evidence: { sha, tree, digest, dependency, fixtures: p.fixtures, receipts, summary } };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

// These fixtures retain the PID of each census and the damaged file's digest.
// Identify restarts through paired lifecycle receipts, including the forced exit.
export function verifyExperiment(m, stages, id) {
  const crash = m.scenario === "restore-untrusted-interrupt-diverged";
  if (!crash && !["untrusted-diverged", "untrusted-with-copy-held"].includes(m.scenario)) return [];
  const entries = m.daemon_lifecycle;
  if (m.daemon_launch !== "owned_foreground" || !Array.isArray(entries) || entries.length !== (crash ? 10 : 12)) {
    return ["daemon-lifecycle"];
  }
  for (let i = 0; i < entries.length; i += 2) {
    const start = entries[i], stop = entries[i + 1], killed = crash && i === 2;
    if (start?.operation !== "daemon serve" || stop?.operation !== (killed ? "daemon crash" : "daemon stop") ||
        !Number.isSafeInteger(start.pid_after) || start.pid_after <= 0 || start.pid_after !== stop.pid_before ||
        start.command_status !== (killed ? null : 0) || stop.command_status !== start.command_status) return ["daemon-lifecycle"];
  }
  const labels = crash ? { interrupted: 4, deadline: 4, "after-restart": 6 } :
    { quarantined: 2, "before-deadline": 4, deadline: 6, "after-first-restart": 8, "after-second-restart": 10 };
  const body = crash ? "never trust this body" : "not a valid proposal";
  const suffix = "-" + id + ".json.partial bytes=" + body.length + " sha256=" + hash(body);
  for (const [label, index] of Object.entries(labels)) {
    const stage = stages[label];
    if (stage?.daemon_pid !== entries[index].pid_after || stage.daemon_stopped !== false ||
        !equal(stage.command, ["coven", "ward", "audit-census", "--json"])) return ["restart-evidence"];
    const files = stage.after?.logical_state?.pending?.split(/\r?\n/).filter(line => line.includes(".json.partial "));
    if (files?.length !== 1 || !files[0].endsWith(suffix)) return ["retained-artifact"];
  }
  return [];
}
