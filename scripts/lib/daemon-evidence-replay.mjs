// Offline, read-only replay of retained Coven Threads daemon journeys.
// It recounts opened windows and their closes from the audit rows each journey
// retained. It describes evidence; it grants no authority and qualifies nothing.

import { existsSync, lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { closeRules, terminals } from "./daemon-window-terminals.mjs";

const KNOWN_EVENTS = new Set([...terminals, "proposal_submitted", "proposal_window_opened", "validation_verdict", "apply_audit"]);

export const LIMITS = [
  "A journey retains audit rows only where its test asserted a terminal or captured the store, so a journey without rows is not evidence of a clean one. Journeys whose captures still show an open window are listed separately.",
  "A window without a terminal can be the expected outcome of a damaged-history journey; read the journey before calling it a defect.",
  "This replay describes retained evidence and qualifies nothing: no reliability window, requalification or Phase 5 criterion.",
];

const refuse = message => { throw new Error(`evidence replay refused: ${message}`); };
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);

function regular(path) {
  if (!lstatSync(path).isFile()) refuse(`evidence is not a regular file: ${path}`);
  return readFileSync(path, "utf8");
}

function json(text, where) {
  try { return JSON.parse(text); } catch { return refuse(`invalid JSON in ${where}`); }
}

// Lifecycle snapshots keep every SQLite column as null, {integer},
// {real_bits}, {text_hex} or {blob_hex}, so no value is lost to JSON.
function column(value) {
  if (value === null) return null;
  if (!object(value)) return refuse("unknown column encoding");
  const [kind, ...more] = Object.keys(value);
  if (more.length === 0) {
    if (kind === "integer") return value[kind];
    if (kind === "real_bits" || kind === "blob_hex") return value;
    if (kind === "text_hex" && typeof value[kind] === "string" && /^([0-9a-f]{2})*$/.test(value[kind])) {
      try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(Buffer.from(value[kind], "hex")); } catch { /* refused below */ }
    }
  }
  return refuse("unknown column encoding");
}

const OPEN_STATE = "veto_window_open";

// Whether any capture of this journey reports a veto window as open.
function mentionsOpenWindow(value) {
  if (Array.isArray(value)) return value.some(mentionsOpenWindow);
  if (!object(value)) return false;
  return value.state === OPEN_STATE || Object.values(value).some(mentionsOpenWindow);
}

function checkedRows(rows, where) {
  const ids = new Set();
  for (const row of rows) {
    if (!object(row) || !Number.isSafeInteger(row.id) || row.id <= 0 || ids.has(row.id) || typeof row.event_type !== "string") {
      refuse(`ambiguous audit row in ${where}`);
    }
    ids.add(row.id);
  }
  return [...rows].sort((a, b) => a.id - b.id);
}

export function snapshotRows(rows, source) {
  return checkedRows(rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, column(value)]))), source);
}

function* storeStates(value, path = "") {
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) yield* storeStates(item, `${path}/${index}`);
  } else if (object(value)) {
    if (Array.isArray(value.audit_all_columns)) yield { path, rows: value.audit_all_columns };
    for (const [key, item] of Object.entries(value)) yield* storeStates(item, `${path}/${key}`);
  }
}

// The final audit file wins. Otherwise use the snapshot whose store had gone
// furthest, and refuse if two different stores had gone equally far.
function retainedRows(directory) {
  const audit = join(directory, "state/ward-audit.jsonl");
  if (existsSync(audit)) {
    const text = regular(audit);
    // Coven writes a <capture-error: …> or <unavailable: …> marker instead of
    // rows when it could not read the store; that journey has no rows.
    if (text.startsWith("<")) return { source: null, rows: [], unavailable: true };
    const lines = text.split("\n").filter(Boolean);
    if (lines.length > 0) return { source: "state/ward-audit.jsonl", rows: checkedRows(lines.map(line => json(line, audit)), audit) };
  }
  let best = null;
  for (const name of readdirSync(directory).filter(entry => /^audit-lifecycle-.*\.json$/.test(entry)).sort()) {
    const file = join(directory, name);
    for (const state of storeStates(json(regular(file), file))) {
      const source = `${name}#${state.path}`;
      const rows = snapshotRows(state.rows, source);
      const last = rows.at(-1)?.id ?? 0;
      if (best && last === best.last && !isDeepStrictEqual(rows, best.rows)) best = { ...best, conflict: source };
      if (!best || last > best.last) best = { source, rows, last };
    }
  }
  if (best?.conflict) refuse(`two different store states are equally advanced: ${best.source} and ${best.conflict}`);
  return best ? { source: best.source, rows: best.rows } : null;
}

export function detail(row) {
  try {
    const value = JSON.parse(row.detail);
    return object(value) ? value : {};
  } catch { return {}; }
}

function closeOf(row) {
  const own = detail(row);
  const close = row.event_type === "proposal_approved" ? own.window_close : own;
  return object(close) ? close : {};
}

const blank = text => /^[ \t\n\f\r]*$/.test(text);

// The rules of scripts/lib/daemon-window-terminals.mjs, plus the owner
// attestation's binding to this proposal and its opening.
function followsCloseContract(row, proposal, opening) {
  const close = closeOf(row), rule = closeRules.get(close.reason);
  if (!rule || rule[0] !== row.event_type || (close.replay_hash_matched ?? null) !== rule[1]) return false;
  if (row.decision !== (row.event_type === "proposal_approved" ? "approved" : close.reason)) return false;
  if (close.rationale !== null && close.rationale !== undefined && typeof close.rationale !== "string") return false;
  if (close.reason !== "recovery_unresolved") return true;
  const { approver } = row, attestation = close.attestation;
  return object(attestation) && attestation.method === "owner_command" && typeof approver === "string" && !blank(approver) &&
    attestation.owner_principal === approver && attestation.proposal_id === proposal &&
    typeof close.rationale === "string" && !blank(close.rationale) &&
    attestation.opening_evidence_replay_hash === detail(opening).evidence_replay_hash_hex;
}

const expired = row => row.event_type === "proposal_expired" || row.decision === "proposal-expired";

function boundHash(submissions, openings) {
  const bytes = submissions.length === 1 ? detail(submissions[0]).classification?.evidence_replay_hash : null;
  if (!Array.isArray(bytes) || bytes.length !== 32 || !bytes.every(byte => Number.isInteger(byte) && byte >= 0 && byte <= 255)) return false;
  const hex = Buffer.from(bytes).toString("hex");
  return openings.every(row => detail(row).evidence_replay_hash_hex === hex);
}

// An apply intent between the opening and the close.
function followsIntent(rows, opening, close) {
  return rows.some(row => {
    if (row.id <= opening.id || row.id >= close.id || row.event_type !== "validation_verdict" || row.decision !== "proposal-apply-intent") return false;
    const { recoveryCommitment, beforeImages } = detail(row);
    return Array.isArray(recoveryCommitment) && recoveryCommitment.length === 32 && Array.isArray(beforeImages);
  });
}

const windowEvent = row => row.event_type === "proposal_window_opened" || terminals.has(row.event_type);

export function windows(rows) {
  const byProposal = new Map();
  for (const row of rows) {
    if (typeof row.proposal_id !== "string" || !row.proposal_id) continue;
    if (!byProposal.has(row.proposal_id)) byProposal.set(row.proposal_id, []);
    byProposal.get(row.proposal_id).push(row);
  }
  const result = [], orphanCloses = [];
  for (const [proposal, own] of byProposal) {
    const openings = own.filter(row => row.event_type === "proposal_window_opened");
    if (openings.length === 0) {
      if (own.some(row => terminals.has(row.event_type))) orphanCloses.push(proposal);
      continue;
    }
    const submissions = own.filter(row => row.event_type === "proposal_submitted");
    const closes = own.filter(row => terminals.has(row.event_type));
    const reasons = closes.map(row => closeOf(row).reason ?? null);
    result.push({
      proposal, approval_path: detail(openings[0]).approval_path_label ?? null,
      submissions: submissions.length, openings: openings.length,
      terminals: closes.map((row, index) => ({ event: row.event_type, reason: reasons[index], approver: row.approver ?? null })),
      terminal_before_opening: closes.some(row => row.id < openings[0].id),
      submission_after_opening: submissions.some(row => row.id > openings[0].id),
      hash_bound: boundHash(submissions, openings),
      close_contract: !own.some(expired) && closes.every(row => followsCloseContract(row, proposal, openings[0])),
      applied_after_intent: closes.every((row, index) => reasons[index] !== "applied" || followsIntent(own, openings[0], row)),
    });
  }
  return { windows: result, orphanCloses,
    unattributed: rows.filter(row => windowEvent(row) && (typeof row.proposal_id !== "string" || !row.proposal_id)).map(row => row.id) };
}

const tally = values => {
  const counts = new Map();
  for (const value of values) counts.set(String(value), (counts.get(String(value)) ?? 0) + 1);
  return Object.fromEntries([...counts].sort(([a], [b]) => a < b ? -1 : 1));
};

/** Replay every journey under `root`, or under `root/journeys` when that exists. */
export function replayEvidence(root, { inspect } = {}) {
  const nested = join(root, "journeys");
  const base = existsSync(nested) && lstatSync(nested).isDirectory() ? nested : root;
  const journeys = [], scenarios = new Set(), tierLoad = [];
  for (const entry of readdirSync(base).sort()) {
    const directory = join(base, entry);
    if (!lstatSync(directory).isDirectory()) {
      if (base === nested || lstatSync(directory).isSymbolicLink()) refuse(`not a journey folder: ${entry}`);
      continue;
    }
    const manifestPath = join(directory, "manifest.json");
    if (!existsSync(manifestPath)) refuse(`journey folder without a manifest: ${entry}`);
    const manifest = json(regular(manifestPath), manifestPath);
    if (typeof manifest.scenario !== "string" || !manifest.scenario) refuse(`manifest without a scenario: ${entry}`);
    if (scenarios.has(manifest.scenario)) refuse(`duplicate scenario: ${manifest.scenario}`);
    scenarios.add(manifest.scenario);
    const retained = retainedRows(directory);
    const found = windows(retained?.rows ?? []);
    const openWithoutRows = !retained?.source && readdirSync(directory).some(name => name.endsWith(".json") &&
      lstatSync(join(directory, name)).isFile() && mentionsOpenWindow(json(regular(join(directory, name)), join(directory, name))));
    journeys.push({
      scenario: manifest.scenario, result: manifest.result ?? null, platform: manifest.platform ?? null,
      coven_commit: manifest.coven_commit ?? null, coven_dirty: manifest.coven_dirty ?? null,
      threads_commit: manifest.threads_commit ?? null, threads_dirty: manifest.threads_dirty ?? null,
      source: retained?.source ?? null, audit_rows: retained?.rows.length ?? 0, audit_capture_unavailable: retained?.unavailable === true,
      open_window_without_rows: openWithoutRows,
      unknown_events: [...new Set((retained?.rows ?? []).map(row => row.event_type).filter(event => !KNOWN_EVENTS.has(event)))].sort(),
      windows: found.windows, terminals_without_opening: found.orphanCloses, unattributed_rows: found.unattributed,
    });
    inspect?.({ directory, manifest, rows: retained?.rows ?? [], journey: journeys.at(-1) });
    if (manifest.scenario.startsWith("approval_tier_load_")) {
      const path = join(directory, "response.json");
      const response = existsSync(path) ? json(regular(path), path) : null;
      tierLoad.push({ scenario: manifest.scenario, status: response?.status ?? null, error_code: response?.body?.error?.code ?? null });
    }
  }
  if (journeys.length === 0) refuse("no journeys found");
  journeys.sort((a, b) => a.scenario < b.scenario ? -1 : 1);
  tierLoad.sort((a, b) => a.scenario < b.scenario ? -1 : 1);

  const all = journeys.flatMap(journey => journey.windows.map(window => ({ scenario: journey.scenario, window })));
  const where = test => all.filter(({ window }) => test(window)).map(({ scenario, window }) => ({ scenario, proposal: window.proposal }));
  const closedOnce = all.map(({ window }) => window).filter(window => window.terminals.length === 1);
  const summary = {
    journeys: journeys.length,
    not_passed: journeys.filter(journey => journey.result !== "passed").map(journey => journey.scenario),
    platforms: tally(journeys.map(journey => journey.platform)),
    coven_commits: tally(journeys.map(journey => journey.coven_commit)), coven_dirty: tally(journeys.map(journey => journey.coven_dirty)),
    threads_commits: tally(journeys.map(journey => journey.threads_commit)), threads_dirty: tally(journeys.map(journey => journey.threads_dirty)),
    journeys_with_audit_rows: journeys.filter(journey => journey.source !== null).length,
    journeys_without_audit_rows: journeys.filter(journey => journey.source === null).map(journey => journey.scenario),
    audit_capture_unavailable: journeys.filter(journey => journey.audit_capture_unavailable).map(journey => journey.scenario),
    open_window_without_rows: journeys.filter(journey => journey.open_window_without_rows).map(journey => journey.scenario),
    unknown_events: [...new Set(journeys.flatMap(journey => journey.unknown_events))].sort(),
    windows_opened: all.length,
    approval_paths: tally(all.map(({ window }) => window.approval_path)),
    terminals_per_window: tally(all.map(({ window }) => window.terminals.length)),
    closes_by_reason: tally(closedOnce.map(window => window.terminals[0].reason)),
    closes_by_event: tally(closedOnce.map(window => window.terminals[0].event)),
    zero_terminal: where(window => window.terminals.length === 0),
    multi_terminal: where(window => window.terminals.length > 1),
    multi_opening: where(window => window.openings > 1),
    not_one_submission: where(window => window.submissions !== 1),
    terminal_before_opening: where(window => window.terminal_before_opening),
    submission_after_opening: where(window => window.submission_after_opening),
    terminals_without_opening: journeys.flatMap(journey => journey.terminals_without_opening.map(proposal => ({ scenario: journey.scenario, proposal }))),
    unattributed_rows: journeys.flatMap(journey => journey.unattributed_rows.map(audit_id => ({ scenario: journey.scenario, audit_id }))),
    hash_binding_failures: where(window => !window.hash_bound),
    close_contract_failures: where(window => !window.close_contract),
    applied_without_intent: where(window => !window.applied_after_intent),
    tier_load: tierLoad,
  };
  return { schema_version: "opencoven.threads-evidence-replay/v1", limits: LIMITS, summary, journeys };
}
