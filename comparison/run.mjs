#!/usr/bin/env node
// One-command comparison of the owner-attested recovery_unresolved close
// across coven-threads-core, OPA (Rego) and Cedar.
//
//   node comparison/run.mjs            # from the repository root
//
// Steps: install pinned engines into comparison/.tools (checksum-verified),
// build the Threads adapter, run each engine's own controls (abort on
// failure), evaluate comparison/corpus/cases.json in fresh engine processes,
// run rule-removal mutations and a restart replay, then write
// comparison/results/{results.json,matrix.md,raw/}. No network access beyond
// the pinned downloads; no credentials; all state is disposable.
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { toCedar } from "./cedar/adapter.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = dirname(HERE);
const TOOLS = join(HERE, ".tools");
const RESULTS = join(HERE, "results");
const lock = JSON.parse(readFileSync(join(HERE, "engines.lock.json"), "utf8"));
const cases = JSON.parse(readFileSync(join(HERE, "corpus/cases.json"), "utf8"));
const OPA_POLICY = join(HERE, "opa/policy.rego");
const CEDAR_POLICY = join(HERE, "cedar/policies.cedar");
const CEDAR_SCHEMA = join(HERE, "cedar/schema.cedarschema");
const OPA_QUERY = "data.threads.owner_attested_close.decision";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const fileSha = (path) => sha256(readFileSync(path));
const rel = (path) => relative(REPO, path).split("\\").join("/");
const log = (message) => process.stderr.write(`[comparison] ${message}\n`);
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 64 << 20, ...opts });
const fail = (message) => { log(`FAILED: ${message}`); process.exit(1); };
const sortKeys = (value) => Array.isArray(value) ? value.map(sortKeys)
  : value && typeof value === "object"
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortKeys(value[key])])) : value;
const writeJson = (path, value) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(sortKeys(value), null, 2) + "\n");
};

// ---------------------------------------------------------------- engines --
async function ensureOpa() {
  const key = `${process.platform}-${process.arch}`;
  const asset = lock.opa.assets[key];
  if (!asset) fail(`no pinned OPA asset for ${key}`);
  const bin = join(TOOLS, "opa", `opa-${lock.opa.version}`);
  if (!existsSync(bin) || fileSha(bin) !== asset.sha256) {
    log(`downloading OPA ${lock.opa.version} for ${key}`);
    const response = await fetch(asset.url);
    if (!response.ok) fail(`OPA download returned ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (sha256(bytes) !== asset.sha256) fail("OPA checksum mismatch");
    mkdirSync(dirname(bin), { recursive: true });
    writeFileSync(bin, bytes);
    chmodSync(bin, 0o755);
  }
  const version = run(bin, ["version"]).stdout.match(/^Version: (\S+)/m)?.[1];
  if (version !== lock.opa.version) fail(`OPA reports ${version}, pinned ${lock.opa.version}`);
  return { bin, version, sha256: asset.sha256 };
}

function ensureCedar() {
  const root = join(TOOLS, "cedar");
  const bin = join(root, "bin", process.platform === "win32" ? "cedar.exe" : "cedar");
  const versionOf = () => existsSync(bin) ? run(bin, ["--version"]).stdout.trim().split(/\s+/).pop() : null;
  if (versionOf() !== lock.cedar.version) {
    log(`installing cedar-policy-cli ${lock.cedar.version} (cargo install --locked)`);
    const result = run("cargo", ["install", lock.cedar.crate, "--version", lock.cedar.version,
      "--locked", "--root", root], { stdio: "inherit" });
    if (result.status !== 0) fail("cargo install cedar-policy-cli failed");
  }
  const version = versionOf();
  if (version !== lock.cedar.version) fail(`cedar reports ${version}, pinned ${lock.cedar.version}`);
  return { bin, version, sha256: fileSha(bin) };
}

function buildThreads() {
  if (process.env.COMPARISON_THREADS_BIN) return { bin: process.env.COMPARISON_THREADS_BIN, build: "supplied" };
  const target = process.env.CARGO_TARGET_DIR ?? join(REPO, "target");
  const bin = join(target, "debug", "examples",
    process.platform === "win32" ? "owner_attested_close_eval.exe" : "owner_attested_close_eval");
  log("building the Threads adapter (cargo build --locked --example owner_attested_close_eval)");
  const result = run("cargo", ["build", "--locked", "-p", "coven-threads-core", "--example",
    "owner_attested_close_eval"], { cwd: REPO });
  if (result.status !== 0 || !existsSync(bin)) {
    return { bin: null, build: "failed", diagnostic: (result.stderr || "").trim().split("\n").slice(-6).join("\n") };
  }
  return { bin, build: "built", rustc: run("rustc", ["--version"], { cwd: REPO }).stdout.trim() };
}

// --------------------------------------------------------------- adapters --
function evalOpa(opa, input, policy = OPA_POLICY) {
  const result = run(opa.bin, ["eval", "--format", "json", "--stdin-input", "--data", policy, OPA_QUERY],
    { input: JSON.stringify(input) });
  let native;
  try { native = JSON.parse(result.stdout); } catch { native = { stdout: result.stdout }; }
  native.exit = result.status;
  if (result.stderr) native.stderr = result.stderr.trim();
  const value = native.result?.[0]?.expressions?.[0]?.value;
  // `undefined` (no result) is kept distinct natively and fails closed.
  const nativeDecision = result.status !== 0 ? "error" : value === undefined ? "undefined"
    : value.allow === true ? "allow" : "deny";
  return {
    native, native_decision: nativeDecision, diagnostics: value?.deny ?? [],
    decision: nativeDecision === "allow" ? "permit" : "deny",
  };
}

function evalCedar(cedar, input, policy = CEDAR_POLICY) {
  const dir = mkdtempSync(join(tmpdir(), "threads-cedar-"));
  try {
    const { entities, request } = toCedar(input);
    writeFileSync(join(dir, "entities.json"), JSON.stringify(entities));
    writeFileSync(join(dir, "request.json"), JSON.stringify(request));
    // Relative paths from a per-case working directory keep native diagnostics
    // free of random temporary paths, so reruns are byte-identical.
    return cedarAuthorize(cedar, policy, "entities.json", "request.json", { entities, request }, dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

function cedarAuthorize(cedar, policy, entitiesPath, requestPath, adapterOutput = null, cwd = undefined) {
  const result = run(cedar.bin, ["authorize", "--verbose", "--policies", policy, "--schema", CEDAR_SCHEMA,
    "--entities", entitiesPath, "--request-json", requestPath], { cwd });
  // CLI contract: ALLOW exits 0, DENY exits 2, a request/entity/schema error exits 1.
  const nativeDecision = result.status === 0 && /^ALLOW/m.test(result.stdout) ? "allow"
    : result.status === 2 && /^DENY/m.test(result.stdout) ? "deny" : "error";
  const out = `${result.stdout}${result.stderr}`.replaceAll(REPO, "<repo>");
  const determining = [...out.matchAll(/^\s*([a-z0-9-]+-[a-z0-9-]+)\s*$/gm)].map((m) => m[1])
    .filter((id) => id.startsWith("permit-") || id.startsWith("forbid-"));
  return {
    native: { exit: result.status, output: out.trim(), adapter_output: adapterOutput },
    native_decision: nativeDecision,
    diagnostics: nativeDecision === "error" ? [out.trim().split("\n").find((l) => /×|error/i.test(l))?.trim() ?? "error"]
      : determining,
    decision: nativeDecision === "allow" ? "permit" : "deny",
  };
}

function evalThreadsBatch(threads, batch, env = {}) {
  const result = run(threads.bin, [], {
    input: JSON.stringify({ cases: batch.map(({ id, input }) => ({ id, input })) }),
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) throw new Error(`Threads adapter exited ${result.status}: ${result.stderr.trim()}`);
  const parsed = JSON.parse(result.stdout);
  return new Map(parsed.results.map((entry) => [entry.id, { ...entry, engine: parsed.engine, version: parsed.version }]));
}

function threadsVerdict(entry) {
  if (!entry) return { native_decision: "missing", decision: "deny", diagnostics: ["no result"], native: null };
  const permit = entry.validator?.decision === "permit" && entry.store?.decision === "permit";
  return {
    native: entry,
    native_decision: `validator:${entry.validator?.decision} store:${entry.store?.decision}` +
      (entry.store?.stage ? `@${entry.store.stage}` : ""),
    diagnostics: [entry.validator?.diagnostic, entry.store?.diagnostic].filter(Boolean),
    decision: permit ? "permit" : "deny",
  };
}

// ------------------------------------------------------------- controls ---
function opaControls(opa) {
  const result = run(opa.bin, ["test", "--verbose", join(HERE, "opa")]);
  // `opa test` runs tests concurrently: strip timings and sort the per-test
  // entries so reruns are byte-identical. The summary line is kept as is.
  const raw = `${result.stdout}${result.stderr}`.replaceAll(REPO, "<repo>")
    .replace(/ \([0-9.]+[a-zµ]*s\)$/gm, "");
  const lines = raw.split("\n");
  const entries = []; const rest = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (/\.rego:\d+:$/.test(lines[i]) && i + 1 < lines.length) { entries.push(`${lines[i]}\n${lines[i + 1]}`); i += 1; }
    else rest.push(lines[i]);
  }
  const out = [...entries.sort(), ...rest].join("\n");
  writeFileSync(join(RESULTS, "raw/opa/controls.txt"), out);
  const passed = Number(out.match(/PASS: (\d+)\/(\d+)/)?.[1] ?? 0);
  const total = Number(out.match(/PASS: (\d+)\/(\d+)/)?.[2] ?? out.match(/FAIL: \d+\/(\d+)/)?.[1] ?? 0);
  return { command: "opa test --verbose comparison/opa", exit: result.status, passed, total, evidence: "comparison/results/raw/opa/controls.txt" };
}

function cedarControls(cedar) {
  const validate = run(cedar.bin, ["validate", "--schema", CEDAR_SCHEMA, "--policies", CEDAR_POLICY]);
  const lines = [`$ cedar validate (exit ${validate.status})`, `${validate.stdout}${validate.stderr}`.trim()];
  let passed = 0; const controls = [];
  for (const name of ["positive-owner-attested", "negative-non-owner", "negative-existing-terminal", "negative-window-live"]) {
    const dir = join(HERE, "cedar/controls", name);
    const expected = readFileSync(join(dir, "expected"), "utf8").trim();
    const verdict = cedarAuthorize(cedar, CEDAR_POLICY, join(dir, "entities.json"), join(dir, "request.json"));
    const ok = verdict.native_decision.toUpperCase() === expected;
    if (ok) passed += 1;
    controls.push({ name, expected, observed: verdict.native_decision.toUpperCase(), ok });
    lines.push(`$ cedar authorize ${name}: expected ${expected}, exit ${verdict.native.exit}`, verdict.native.output);
  }
  writeFileSync(join(RESULTS, "raw/cedar/controls.txt"), lines.join("\n") + "\n");
  return {
    command: "cedar validate + cedar authorize comparison/cedar/controls/*", validate_exit: validate.status,
    passed: passed + (validate.status === 0 ? 1 : 0), total: controls.length + 1, controls,
    evidence: "comparison/results/raw/cedar/controls.txt",
  };
}

// ------------------------------------------------------------ mutations ---
function withMutatedFile(source, transform, fn) {
  const dir = mkdtempSync(join(tmpdir(), "threads-mutation-"));
  try {
    const path = join(dir, source.split(/[\\/]/).pop());
    const original = readFileSync(source, "utf8");
    const mutated = transform(original);
    if (mutated === original) throw new Error(`mutation did not change ${rel(source)}`);
    writeFileSync(path, mutated);
    return fn(path);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
// Removes every rule body for one deny message: `... if {` blocks up to their
// closing brace at column 0, or a one-line `... if expr`.
const removeRegoRule = (ruleId) => (text) => text.replace(
  new RegExp(`deny contains "${ruleId}" if (\\{\\n[\\s\\S]*?\\n\\}|[^\\n]*)\\n`, "g"), "");
const removeCedarPolicy = (policyId) => (text) => text.replace(
  new RegExp(`@id\\("${policyId}"\\)[\\s\\S]*?\\};\\n`), "");
const removeCedarLine = (line) => (text) => text.replace(`${line}\n`, "");
const replaceCedarText = (from, to) => (text) => text.replace(from, to);

function engineMutations(engine, evaluate, specs) {
  return specs.map(({ rule, removed, transform, policy, case_id }) => {
    const c = cases.find((x) => x.id === case_id);
    const baseline = evaluate(c.input, policy);
    const mutated = withMutatedFile(policy, transform, (path) => evaluate(c.input, path));
    // A mutant that no longer compiles or validates denies by failing closed;
    // that is not a surviving rule, so it is reported as an invalid mutant.
    const valid = mutated.native_decision !== "error" && mutated.native_decision !== "undefined";
    return {
      engine, rule, removed, case_id, expected: c.expected.decision,
      baseline: baseline.decision, mutated: mutated.decision, mutated_native: mutated.native_decision,
      flipped: valid && baseline.decision === c.expected.decision && mutated.decision !== c.expected.decision,
      ...(valid ? {} : { status: "invalid-mutant" }),
    };
  });
}

// --------------------------------------------------------- restart replay --
const freePort = () => new Promise((resolve, reject) => {
  const server = createServer();
  server.listen(0, "127.0.0.1", () => { const { port } = server.address(); server.close(() => resolve(port)); });
  server.on("error", reject);
});
async function opaServerQuery(opa, inputs) {
  const port = await freePort();
  const child = spawn(opa.bin, ["run", "--server", "--addr", `127.0.0.1:${port}`, "--log-level", "error", OPA_POLICY],
    { stdio: "ignore" });
  try {
    for (let i = 0; i < 100; i += 1) {
      try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) break; } catch { /* starting */ }
      await new Promise((r) => setTimeout(r, 100));
    }
    const answers = [];
    for (const input of inputs) {
      const response = await fetch(`http://127.0.0.1:${port}/v1/data/threads/owner_attested_close/decision`,
        { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ input }) });
      const body = await response.json();
      answers.push({ status: response.status, result: body.result ?? null, decision: body.result?.allow ? "permit" : "deny" });
    }
    return { pid_scope: "one opa run --server process", answers };
  } finally { child.kill("SIGTERM"); }
}

async function restartReplay(opa, cedar, threads) {
  const c = cases.find((x) => x.id === "p1-owner-valid");
  const after = JSON.parse(JSON.stringify(c.input));
  // The committed close, as the store would hold it: the next id and the
  // window's binding fields.
  after.history.push({
    id: after.history.length + 1, familiar_id: c.input.resource.familiar_id, ward_hash: c.input.resource.ward_hash,
    files_touched: c.input.resource.files_touched, channel: c.input.resource.channel,
    event_type: "proposal_outcome_unresolved", proposal_id: c.input.resource.proposal_id,
    decision: "recovery_unresolved", approver: c.input.principal,
    detail: { reason: "recovery_unresolved", replay_hash_matched: null, rationale: c.input.rationale,
      attestation: c.input.attestation },
    submitted_at: c.input.attestation.staged_at, decided_at: c.input.trusted_now,
  });
  const opaFirst = await opaServerQuery(opa, [c.input]);
  const opaSecond = await opaServerQuery(opa, [c.input, after]);
  const replay = {
    case_id: c.id,
    meaning: "Same supplied snapshot before and after an engine restart, then a snapshot that contains the " +
      "terminal. Shows a repeatable decision over supplied data. It is not durable enforcement: OPA and " +
      "Cedar persist nothing, and nothing here writes a store.",
    opa: {
      before_restart: opaFirst.answers[0].decision, after_restart: opaSecond.answers[0].decision,
      updated_snapshot: opaSecond.answers[1].decision, mode: "opa run --server, stopped and restarted",
    },
    cedar: {
      before_restart: evalCedar(cedar, c.input).decision, after_restart: evalCedar(cedar, c.input).decision,
      updated_snapshot: evalCedar(cedar, after).decision, mode: "one cedar authorize process per call",
    },
  };
  if (threads.bin) {
    const first = threadsVerdict(evalThreadsBatch(threads, [{ id: "r", input: c.input }]).get("r"));
    const second = evalThreadsBatch(threads, [{ id: "r", input: c.input }, { id: "u", input: after }]);
    replay.threads = {
      before_restart: first.decision, after_restart: threadsVerdict(second.get("r")).decision,
      updated_snapshot: threadsVerdict(second.get("u")).decision,
      updated_snapshot_native: threadsVerdict(second.get("u")).native_decision,
      mode: "one adapter process per call, fresh in-memory SQLite store each time",
    };
  } else replay.threads = "pending: adapter not built";
  replay.exactly_once_persistence = {
    opa: "requires host integration; untested", cedar: "requires host integration; untested",
    threads: "store trigger is exercised in the adapter's disposable SQLite store only; the durable " +
      "daemon boundary is tested separately (comparison/README.md, Durable boundary)",
  };
  return replay;
}

// --------------------------------------------------------- enforcement ---
const ENFORCEMENT = {
  H7: "Coven authenticates the owner; all three engines compare a fixture-supplied identity",
  H1: "Threads: validator + store trigger at insert; OPA/Cedar: supplied snapshot only, host must enforce",
  H2: "Threads: single-terminal store trigger at insert; OPA/Cedar: supplied snapshot only, host must enforce",
  H5: "Threads: validator + store trigger at insert; OPA/Cedar: supplied snapshot only, host must enforce",
  H6: "Threads: validator + store trigger (intent row); OPA/Cedar: supplied snapshot only",
  default: "Threads validator + store trigger; OPA/Cedar policy over supplied input; Coven owns the write",
};

// The rule an engine itself names for a denial. A Cedar deny with no
// determining forbid is a default deny (no satisfied permit) and names no
// rule; a native error names none either. Neither counts as rule agreement.
const CEDAR_RULES = {
  "forbid-existing-terminal": "H2", "forbid-apply-evidence": "H2", "forbid-opening-count": "H1",
  "forbid-submission-count": "H5", "forbid-intent-count": "H6", "forbid-window-live": "H4",
  "forbid-intent-contradiction": "H6", "forbid-binding-mismatch": "R4",
};
function namedRules(engine, verdict) {
  if (verdict.decision === "permit") return [];
  if (engine === "opa") return [...new Set(verdict.diagnostics.map((d) => d.split(":")[0]))].sort();
  if (engine === "cedar") {
    return verdict.native_decision === "error" ? []
      : [...new Set(verdict.diagnostics.map((id) => CEDAR_RULES[id]).filter(Boolean))].sort();
  }
  const rule = verdict.native?.validator?.rule;
  return rule && rule !== "adapter" ? [rule] : [];
}

// ------------------------------------------------------------------ main --
async function main() {
  // Checked before this run rewrites its own outputs; results/ is excluded.
  const treeDirty = run("git", ["status", "--porcelain", "--", "crates", "comparison", ":!comparison/results"],
    { cwd: REPO }).stdout.trim() !== "";
  rmSync(RESULTS, { recursive: true, force: true });
  for (const engine of ["opa", "cedar", "threads"]) mkdirSync(join(RESULTS, "raw", engine), { recursive: true });
  const opa = await ensureOpa();
  const cedar = ensureCedar();
  const threads = buildThreads();
  log(`OPA ${opa.version}, Cedar ${cedar.version}, Threads adapter ${threads.build}`);

  const controls = { opa: opaControls(opa), cedar: cedarControls(cedar) };
  if (controls.opa.exit !== 0 || controls.opa.passed !== controls.opa.total || controls.opa.total === 0) fail("OPA controls failed");
  if (controls.cedar.passed !== controls.cedar.total) fail("Cedar controls failed");

  let threadsResults = new Map();
  let threadsError = null;
  if (threads.bin) {
    try { threadsResults = evalThreadsBatch(threads, cases); } catch (error) { threadsError = String(error.message); }
  }

  const rows = [];
  for (const c of cases) {
    const verdicts = { opa: evalOpa(opa, c.input), cedar: evalCedar(cedar, c.input) };
    verdicts.threads = threads.bin && !threadsError ? threadsVerdict(threadsResults.get(c.id)) : null;
    const row = { id: c.id, pair: c.pair, varies: c.varies, description: c.description, expected: c.expected, engines: {} };
    for (const [engine, verdict] of Object.entries(verdicts)) {
      const evidence = `comparison/results/raw/${engine}/${c.id}.json`;
      if (verdict === null) { row.engines[engine] = { status: "pending", evidence: null }; continue; }
      writeJson(join(REPO, evidence), { id: c.id, input_sha256: sha256(JSON.stringify(c.input)), native: verdict.native });
      const rules = namedRules(engine, verdict);
      row.engines[engine] = {
        native_decision: verdict.native_decision, diagnostics: verdict.diagnostics, decision: verdict.decision,
        match: verdict.decision === c.expected.decision, rules,
        rule_match: c.expected.decision === "deny" && rules.includes(c.expected.rule), evidence,
      };
      if (engine === "threads") row.engines[engine].store_stage = verdict.native?.store?.stage ?? null;
    }
    row.enforcement_owner = ENFORCEMENT[c.expected.rule] ?? ENFORCEMENT.default;
    rows.push(row);
  }

  const mutations = [
    ...engineMutations("opa", (input, policy) => evalOpa(opa, input, policy), [
      { rule: "H7", removed: 'deny contains "H7:not_owner"', transform: removeRegoRule("H7:not_owner"), policy: OPA_POLICY, case_id: "p1-non-owner" },
      { rule: "H2", removed: 'deny contains "H2:existing_terminal"', transform: removeRegoRule("H2:existing_terminal"), policy: OPA_POLICY, case_id: "p4-existing-revalidation-failed" },
      { rule: "H2", removed: 'deny contains "H2:apply_evidence"', transform: removeRegoRule("H2:apply_evidence"), policy: OPA_POLICY, case_id: "p4-apply-audit-no-terminal" },
      { rule: "H5", removed: 'deny contains "H5:submission_unbound"', transform: removeRegoRule("H5:submission_unbound"), policy: OPA_POLICY, case_id: "p4-receipt-after-opening" },
      { rule: "H8", removed: 'deny contains "H8:receipt_after_marker"', transform: removeRegoRule("H8:receipt_after_marker"), policy: OPA_POLICY, case_id: "p3-post-marker-ineligible" },
    ]),
    ...engineMutations("cedar", (input, policy) => evalCedar(cedar, input, policy), [
      { rule: "H7", removed: "permit: principal == resource.owner", transform: removeCedarLine("  principal == resource.owner &&"), policy: CEDAR_POLICY, case_id: "p1-non-owner" },
      { rule: "H2", removed: 'policy @id("forbid-existing-terminal")', transform: removeCedarPolicy("forbid-existing-terminal"), policy: CEDAR_POLICY, case_id: "p4-existing-revalidation-failed" },
      { rule: "H2", removed: 'policy @id("forbid-apply-evidence")', transform: removeCedarPolicy("forbid-apply-evidence"), policy: CEDAR_POLICY, case_id: "p4-apply-audit-no-terminal" },
      { rule: "H5", removed: "permit: submission.row.id < opening.row.id", transform: removeCedarLine("  resource.submission.row.id < resource.opening.row.id &&"), policy: CEDAR_POLICY, case_id: "p4-receipt-after-opening" },
      { rule: "H8", removed: "permit: submission.row.id <= store_marker_audit_id", transform: replaceCedarText("      resource.submission.row.id <= context.attestation.store_marker_audit_id)", "      true)"), policy: CEDAR_POLICY, case_id: "p3-post-marker-ineligible" },
    ]),
  ];
  const threadsMutator = join(HERE, "threads", "mutate.mjs");
  if (existsSync(threadsMutator)) {
    const { runThreadsMutations } = await import(pathToFileURL(threadsMutator).href);
    const results = await runThreadsMutations({ repo: REPO, cases, threads, evalThreadsBatch, threadsVerdict });
    for (const m of results) mutations.push({ engine: "threads", ...m });
  } else {
    mutations.push({ engine: "threads", status: "pending", note: "comparison/threads/mutate.mjs not present" });
  }

  const replay = await restartReplay(opa, cedar, threads);

  const engines = ["threads", "opa", "cedar"];
  const summary = {};
  for (const engine of engines) {
    const evaluated = rows.filter((r) => r.engines[engine].status !== "pending");
    summary[engine] = {
      total: cases.length, evaluated: evaluated.length,
      matched: evaluated.filter((r) => r.engines[engine].match).length,
      mismatched: evaluated.filter((r) => !r.engines[engine].match).map((r) => r.id),
      native_errors: evaluated.filter((r) => /error|undefined|missing/.test(r.engines[engine].native_decision)).map((r) => r.id),
      pending: cases.length - evaluated.length,
    };
    const denials = evaluated.filter((r) => r.expected.decision === "deny");
    summary[engine].rule_agreement = {
      expected_denials: denials.length,
      named_expected_rule: denials.filter((r) => r.engines[engine].rule_match).length,
      named_other_rule: denials.filter((r) => !r.engines[engine].rule_match && r.engines[engine].rules.length > 0)
        .map((r) => `${r.id}:${r.engines[engine].rules.join("+")}`),
      named_no_rule: denials.filter((r) => r.engines[engine].rules.length === 0).map((r) => r.id),
    };
  }
  // Threads store path: a refusal while seeding means the store rejected the
  // supplied history itself, before the candidate close was offered.
  summary.threads.store_seed_refusals = rows.filter((r) => r.engines.threads.store_stage === "seed").map((r) => r.id);
  const untested = [
    "exactly-once persistence for OPA and Cedar: requires host integration; untested",
    "owner authentication: fixture-supplied identity in every engine (Coven owns authentication)",
    "concurrent writers: no engine in this harness is exercised under concurrent inserts",
  ];

  const header = {
    // The last commit that changed any input (not results/), so committing
    // regenerated results does not change the header of the next rerun.
    threads_commit: run("git", ["log", "-1", "--format=%H", "--", "Cargo.toml", "Cargo.lock", "crates", "comparison",
      ":!comparison/results"], { cwd: REPO }).stdout.trim(),
    threads_tree_dirty: treeDirty,
    engines: {
      opa: { version: opa.version, binary_sha256: opa.sha256 },
      cedar: { version: cedar.version, binary_sha256: cedar.sha256 },
      threads: { build: threads.build, rustc: threads.rustc ?? null, diagnostic: threads.diagnostic ?? threadsError },
    },
    digests: Object.fromEntries([
      "corpus/cases.json", "opa/policy.rego", "opa/policy_test.rego", "cedar/policies.cedar",
      "cedar/schema.cedarschema", "cedar/adapter.mjs", "run.mjs", "engines.lock.json",
    ].map((path) => [path, fileSha(join(HERE, path))])),
    node: process.version, platform: `${process.platform}-${process.arch}`,
  };
  writeJson(join(RESULTS, "results.json"), { header, summary, controls, cases: rows, mutations, restart_replay: replay, untested });
  writeFileSync(join(RESULTS, "matrix.md"), renderMatrix({ header, summary, controls, rows, mutations, replay, untested }));
  log(`wrote ${rel(join(RESULTS, "results.json"))} and ${rel(join(RESULTS, "matrix.md"))}`);
  for (const engine of engines) {
    const s = summary[engine];
    log(`${engine}: ${s.matched}/${s.total} matched expected` + (s.pending ? `, ${s.pending} pending` : "") +
      (s.mismatched.length ? `, mismatches: ${s.mismatched.join(", ")}` : ""));
  }
  // 0: every engine evaluated every case, all matched, every mutation flipped.
  // 2: a mismatch, or a mutation whose flip differs from its expectation
  //    (single-layer Threads mutants are expected NOT to flip: defense in depth).
  // 3: complete otherwise, but something is pending (never reported as green).
  const unexpected = engines.some((e) => summary[e].mismatched.length > 0) ||
    mutations.some((m) => m.status === "invalid-mutant" ||
      (m.status !== "pending" && m.flipped !== (m.expect_flip ?? true)));
  const incomplete = engines.some((e) => summary[e].pending > 0) ||
    mutations.some((m) => m.status === "pending") || typeof replay.threads === "string";
  if (incomplete && !unexpected) log("INCOMPLETE: pending items are listed in results/matrix.md");
  process.exit(unexpected ? 2 : incomplete ? 3 : 0);
}

function renderMatrix({ header, summary, controls, rows, mutations, replay, untested }) {
  const cell = (e) => e.status === "pending" ? "pending"
    : `${e.match ? "✓" : "✗"} ${e.decision} (${e.native_decision})${e.rules?.length ? ` [${e.rules.join(", ")}]` : ""}`;
  const lines = [
    "# Owner-attested close: engine comparison matrix", "",
    `Generated by \`node comparison/run.mjs\` from inputs at Threads \`${header.threads_commit}\`` +
      `${header.threads_tree_dirty ? " (uncommitted changes in crates/ or comparison/)" : ""}. ` +
      `OPA ${header.engines.opa.version}, Cedar ${header.engines.cedar.version}, Threads adapter ${header.engines.threads.build}.`, "",
    "## Summary", "",
    "| Engine | Matched expected | Mismatches | Native errors or undefined (decision still deny) | Pending |",
    "| --- | --- | --- | --- | --- |",
    ...["threads", "opa", "cedar"].map((e) => {
      const s = summary[e];
      return `| ${e} | ${s.matched}/${s.total} | ${s.mismatched.length ? s.mismatched.join(", ") : "0"} | ${s.native_errors.length}/${s.evaluated} | ${s.pending} |`;
    }), "",
    "## Rule-level agreement", "",
    "Of the cases whose expected outcome is deny, how many denials name the expected rule. Decision agreement " +
      "above is the verdict; this is the reason. A Cedar default deny (no permit satisfied) names no rule, and " +
      "the Threads validator stops at its first failing rule, so a different named rule is not a wrong verdict.", "",
    "| Engine | Named the expected rule | Named another rule | Named no rule |", "| --- | --- | --- | --- |",
    ...["threads", "opa", "cedar"].map((e) => {
      const a = summary[e].rule_agreement;
      return `| ${e} | ${a.named_expected_rule}/${a.expected_denials} | ${a.named_other_rule.length}/${a.expected_denials} | ${a.named_no_rule.length}/${a.expected_denials} |`;
    }), "",
    `Threads store refused the supplied history while seeding (before the close was offered): ` +
      `${summary.threads.store_seed_refusals.length}/${summary.threads.total}` +
      (summary.threads.store_seed_refusals.length ? ` (${summary.threads.store_seed_refusals.map((id) => `\`${id}\``).join(", ")})` : "") + ".", "",
    `Own controls: OPA ${controls.opa.passed}/${controls.opa.total} (\`${controls.opa.evidence}\`); ` +
      `Cedar ${controls.cedar.passed}/${controls.cedar.total} incl. \`cedar validate\` (\`${controls.cedar.evidence}\`).`, "",
    "## Cases", "",
    "| Case | Varies | Expected | Threads | OPA | Cedar | Enforcement owner |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...rows.map((r) => `| \`${r.id}\` | ${r.varies} | ${r.expected.decision} (${r.expected.rule}) | ` +
      `${cell(r.engines.threads)} | ${cell(r.engines.opa)} | ${cell(r.engines.cedar)} | ${r.enforcement_owner} |`), "",
    "Raw native output per case: `comparison/results/raw/<engine>/<case>.json`.", "",
    "## Rule-removal mutations", "",
    "| Engine | Rule | Removed | Case | Baseline | Mutated | Comparison test fails | Expected to fail |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...mutations.map((m) => m.status === "pending" ? `| ${m.engine} | — | — | — | — | — | pending: ${m.note} | |`
      : `| ${m.engine} | ${m.rule} | ${m.removed ?? m.layer} | \`${m.case_id}\` | ${m.baseline} | ${m.mutated} | ${m.flipped ? "yes" : "no"} | ${(m.expect_flip ?? true) ? "yes" : "no (other layer still enforces)"} |`), "",
    "## Restart replay", "", replay.meaning, "",
    "| Engine | Before restart | After restart | Snapshot with terminal |", "| --- | --- | --- | --- |",
    ...["threads", "opa", "cedar"].map((e) => typeof replay[e] === "string" ? `| ${e} | ${replay[e]} | | |`
      : `| ${e} | ${replay[e].before_restart} | ${replay[e].after_restart} | ${replay[e].updated_snapshot} |`), "",
    "## Untested", "", ...untested.map((u) => `- ${u}`), "",
  ];
  return lines.join("\n");
}

main().catch((error) => fail(error.stack ?? String(error)));
