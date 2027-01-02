// Stronger, fixture-specific checks on the raw replay. No authority is inferred
// from the names, diagnostics or owner fields in an exported row.
import { createHash } from "node:crypto";
import { isDeepStrictEqual as equal } from "node:util";
import { approvalPath, cases } from "./daemon-recovery-cases.mjs";
import { detail, windows } from "./daemon-evidence-replay.mjs";
import { terminals } from "./daemon-window-terminals.mjs";

const owner = "owner:local-ipc";
const hex = s => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
const reason = s => typeof s === "string" && s.trim() && Buffer.byteLength(s) <= 4096;
const bytes = b => Array.isArray(b) && b.length === 32 && b.every(n => Number.isInteger(n) && n >= 0 && n < 256);
const sameScope = (a, b) => ["channel", "familiar_id", "files_touched"].every(k =>
  typeof a[k] === "string" && a[k] && a[k] === b[k]) &&
  (a.decision === "proposal-apply-intent" || equal(a.ward_hash, b.ward_hash));
const time = s => typeof s === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(s) ? Date.parse(s) : NaN;

// The Rust time tuples use ordinal day. These clocked fixtures use UTC and
// integral seconds. Compare the original duration, not just the two deadlines.
function tuple(ms) {
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  return [year, Math.floor((ms - Date.UTC(year, 0, 1)) / 86400000) + 1,
    d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), 0, 0, 0, 0];
}

function timing(submit, opening, close, name) {
  const s = detail(submit), o = detail(opening), path = s.classification?.approval_path;
  const auto = path?.kind === "auto_regression", start = time(submit.submitted_at);
  const due = start + (auto ? 3600 : 7200) * 1000, visible = start + (auto ? 60 : 1800) * 1000;
  if (!(Number.isFinite(start) && (auto || path?.kind === "familiar_coherence") &&
      o.approval_path_label === (auto ? "auto" : "familiar_review") &&
      equal(path.veto?.duration, { secs: (due - start) / 1000, nanos: 0 }) &&
      equal(path.veto?.min_visible, { secs: (visible - start) / 1000, nanos: 0 }) &&
      submit.decided_at === submit.submitted_at && opening.submitted_at === submit.submitted_at &&
      opening.decided_at === submit.submitted_at &&
      equal(s.veto_deadline, tuple(due)) && equal(s.earliest_close, tuple(visible)) &&
      time(o.deadline) === due && time(o.earliest_close) === visible)) return false;
  if (!close) return true;
  const at = time(close.decided_at);
  if (!(at >= time(opening.decided_at))) return false;
  if (close.decision === "vetoed") return at < due;
  // Explicit rejection on contradictory pending state occurs at the request.
  return close.decision === "superseded" || name === "changed-human-path-opened-window" || at >= due;
}

function validIntent(intent, opening, close) {
  const d = detail(intent);
  return intent.event_type === "validation_verdict" && intent.id > opening.id &&
    (!close || (intent.id < close.id && time(intent.decided_at) <= time(close.decided_at))) &&
    time(intent.decided_at) >= time(detail(opening).deadline) && d.decision === "approve" &&
    intent.approver === null && bytes(d.weaveHash) &&
    (!intent.ward_hash || Buffer.from(d.weaveHash).toString("hex") === intent.ward_hash.blob_hex) &&
    bytes(d.recoveryCommitment) && Array.isArray(d.beforeImages) && d.beforeImages.length > 0 &&
    d.beforeImages.every(image => typeof image?.target === "string" && image.target.length > 0 &&
      image.resolved === image.target && image.contents?.encoding === "utf8" && typeof image.contents.data === "string") &&
    JSON.stringify(d.beforeImages.map(image => image.target)) === opening.files_touched;
}

function validReceipt(row, submit, opening) {
  const d = detail(row);
  return row.event_type === "validation_verdict" && row.approver === owner && Object.keys(d).length === 3 &&
    d.envelopeSha256 === detail(submit).windowReplayV1 && d.evidenceReplayHash === detail(opening).evidence_replay_hash_hex &&
    reason(d.rationale);
}

function validReplacement(rows, name, opening, close) {
  const d = detail(close), id = d.replacementProposalId;
  const next = rows.filter(r => r.proposal_id === id);
  const submit = next.find(r => r.event_type === "proposal_submitted");
  const opened = next.find(r => r.event_type === "proposal_window_opened");
  const terminal = next.find(r => terminals.has(r.event_type));
  if (!id || id === opening.proposal_id || !submit || !opened || !terminal ||
      !sameScope(opening, submit) || !hex(d.replacementProposalRevision) ||
      close.approver !== owner || !reason(d.rationale) ||
      !(opening.id < submit.id && submit.id < close.id && close.id < terminal.id &&
        time(submit.submitted_at) <= time(close.decided_at))) return false;
  // Ordinary supersession submits the replacement before the original
  // closes, then opens it. Interrupted visibility requires fresh intake.
  return name === "explicit-supersession" ? close.id < opened.id :
    opened.id < close.id && time(submit.submitted_at) >= time(detail(opening).deadline);
}

// All three reviewed owner closes have a genuine interrupted apply. A
// pre-marker close would require its own reviewed case and marker proof.
function validAttestation(name, own, submit, opening, close, intents) {
  const d = detail(close), a = d.attestation;
  const digest = createHash("sha256").update(JSON.stringify([
    "coven:owner-close-outcome-unknown:v1", opening.proposal_id, owner, d.rationale,
  ])).digest("hex");
  return close.approver === owner && reason(d.rationale) && a?.evidence_sha256 === digest &&
    a.method === "owner_command" && a.owner_principal === owner && a.proposal_id === opening.proposal_id &&
    a.opening_evidence_replay_hash === detail(opening).evidence_replay_hash_hex &&
    a.staged_at === submit.submitted_at && a.eligibility === "interrupted_apply" &&
    a.apply_intent_present === true && a.applying_sidecar_retained === !name.endsWith("-partial-target") &&
    a.store_marker_audit_id === 0 && hex(opening.ward_hash?.blob_hex) && sameScope(close, opening) &&
    intents.length === 1 && validIntent(intents[0], opening, close) && !own.some(r => r.event_type === "apply_audit");
}

export function inspectHistory(name, rows, rules = cases) {
  const expected = rules.get(name);
  const findings = new Set(), check = (ok, code) => { if (!ok) findings.add(code); };
  const raw = windows(rows);
  check(expected, "unclassified");
  check(raw.windows.length === expected?.length, "window-count");
  const ids = new Set(raw.windows.map(w => w.proposal));
  const special = r => ["proposal-apply-intent", "proposal-restore"].includes(r.decision);
  check(!raw.orphanCloses.length && !raw.unattributed.length &&
    !rows.some(r => (special(r) || r.event_type === "apply_audit") && !ids.has(r.proposal_id)), "orphan");
  const submissions = rows.filter(r => r.event_type === "proposal_submitted");
  check(submissions.length === ids.size + Number(name === "restored-fresh-intake-lost-reply"), "submission");
  if (name === "restored-fresh-intake-lost-reply") {
    const [first, next] = submissions;
    const opening = rows.find(r => r.event_type === "proposal_window_opened");
    check(first && next && opening && next.proposal_id && next.proposal_id !== first.proposal_id &&
      next.id > opening.id && time(next.submitted_at) >= time(detail(opening).deadline) &&
      sameScope(first, next) && next.decision === "staged:scheduled" &&
      detail(next).classification?.proposal_id === next.proposal_id &&
      bytes(detail(next).classification?.evidence_replay_hash) && hex(detail(next).windowReplayV1), "replacement");
  }
  const result = raw.windows.map((w, index) => {
    const rule = expected?.[index];
    const own = rows.filter(r => r.proposal_id === w.proposal);
    const opening = own.find(r => r.event_type === "proposal_window_opened");
    const submit = own.find(r => r.event_type === "proposal_submitted");
    const closes = own.filter(r => terminals.has(r.event_type)), close = closes[0];
    const intents = own.filter(r => r.decision === "proposal-apply-intent");
    const receipts = own.filter(r => r.decision === "proposal-restore");
    const terminal = w.terminals.length === 1 ? w.terminals[0].reason : null;
    check(w.openings === (rule?.openings ?? 1), "opening-count");
    check(closes.length === Number(!!rule?.terminal) && terminal === rule?.terminal, "terminal");
    check(own.filter(r => r.event_type === "proposal_window_opened").every(r =>
      r.decision === opening.decision && r.submitted_at === opening.submitted_at && equal(detail(r), detail(opening))), "duplicate-detail");
    check(own.every(r => r.event_type !== "validation_verdict" || special(r)), "unexpected-row");
    check(w.hash_bound, "binding");
    check(w.approval_path === approvalPath(name), "approval-path");
    const byOwner = ["vetoed", "superseded", "recovery_unresolved"].includes(terminal) ||
      name === "changed-human-path-opened-window";
    check(w.close_contract && (!close || close.approver === (byOwner ? owner : null)) &&
      (terminal !== "applied" || detail(close).approval_path_label === w.approval_path), "close-contract");
    check(!w.terminal_before_opening && !w.submission_after_opening, "order");
    check(w.submissions === 1 && submit?.decision === "staged:scheduled" &&
      detail(submit).classification?.proposal_id === w.proposal && hex(detail(submit).windowReplayV1) &&
      JSON.stringify(detail(submit).classification?.affected_surfaces) === submit.files_touched, "submission");
    check(submit?.approver === null && opening.approver === null && opening.decision === "window-opened" && own.every(r =>
      (rule?.injected && r === intents[0]) || sameScope(r, opening)), "scope");
    check(submit && (rule?.injectedPrematureTerminal ? close?.decided_at === opening.decided_at &&
      close?.event_type === "proposal_rejected" && terminal === "evidence_diverged" &&
      timing(submit, opening, null, name) : timing(submit, opening, close, name)), "deadline");
    check(intents.length === Number(!!(rule?.intent || rule?.injected)) &&
      intents.every(r => rule?.injected ? r.detail === null && r.id > opening.id && r.event_type === "validation_verdict"
        : validIntent(r, opening, close)), "intent");
    const applies = own.filter(r => r.event_type === "apply_audit");
    check(applies.length === Number(!!rule?.applyAudit), "apply");
    check(!own.some(r => r.event_type === "apply_audit" && (terminal !== "applied" ||
      !intents.length || r.id <= intents[0].id || r.id >= close.id)), "apply");
    check(receipts.length === Number(!!rule?.restore), "restore-count");
    for (const r of receipts) {
      check(r.id > opening.id && (!close || r.id < close.id) && time(r.decided_at) >= time(opening.decided_at) &&
        (!close || time(r.decided_at) <= time(close.decided_at)), "restore-order");
      // This named synthetic fixture injects the exact malformed receipt body
      // between recovery decisions. It is expected to hold, not to authorize.
      check(submit && (rule?.injectedMalformedReceipt ? r.event_type === "validation_verdict" &&
        r.approver === owner && r.detail === "{}" : validReceipt(r, submit, opening)), "restore-detail");
      if (submit && rule?.rationale) {
        check(r.detail === JSON.stringify({ envelopeSha256: detail(submit).windowReplayV1,
          evidenceReplayHash: detail(opening).evidence_replay_hash_hex, rationale: rule.rationale }), "restore-detail");
      }
    }
    if (terminal === "superseded") check(validReplacement(rows, name, opening, close), "replacement");
    if (terminal === "recovery_unresolved") check(submit && validAttestation(name, own, submit, opening, close, intents), "attestation");
    return { proposal: w.proposal, openings: w.openings, terminal, terminal_count: closes.length,
      restore_ids: receipts.map(r => r.id), intent_ids: intents.map(r => r.id),
      disposition: rule?.disposition ?? "unclassified", route: rule?.route ?? null };
  });
  return { windows: result, findings: [...findings].sort() };
}
