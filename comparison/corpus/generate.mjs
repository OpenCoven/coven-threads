#!/usr/bin/env node
// Deterministic generator for comparison/corpus/cases.json.
//
// Every case is the valid base request with ONE fact changed (or, for
// "pair" sequences, the previous case with one fact changed). Expected
// outcomes come from docs/reviews/2026-12-06-owner-attested-close.md
// (rules R1-R6, H1-H7); they are written here before any engine adapter.
//
// Usage: node comparison/corpus/generate.mjs   (rewrites cases.json)
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OWNER = "owner:val";
const PROPOSAL = "00000000-0000-4000-8000-000000000001";
const FAMILIAR = "00000000-0000-4000-8000-0000000000f1";
const OPEN_HASH = "aa".repeat(32);
const EVIDENCE = "5e".repeat(32);
const STAGED = "2026-11-01T00:00:00Z";
const DEADLINE = "2026-11-01T01:00:00Z";
const NOW = "2026-11-01T03:00:00Z";
const MARKER_BEFORE = "2026-10-15T00:00:00Z"; // marker earlier than staging: post-marker history
const MARKER_AFTER = "2026-11-01T00:30:00Z"; // marker later than staging: pre-marker history

const clone = (value) => JSON.parse(JSON.stringify(value));

const submission = (id = PROPOSAL, at = STAGED) => ({
  event_type: "proposal_submitted", proposal_id: id, decision: "staged", approver: null,
  detail: null, submitted_at: at, decided_at: at,
});
const opening = ({ id = PROPOSAL, hash = OPEN_HASH, at = "2026-11-01T00:00:01Z", deadline = DEADLINE } = {}) => ({
  event_type: "proposal_window_opened", proposal_id: id, decision: "window_opened", approver: null,
  detail: {
    approval_path_label: "familiar_review", deadline, earliest_close: "2026-11-01T00:01:00Z",
    evidence_replay_hash_hex: hash, affected_regions: [],
  },
  submitted_at: STAGED, decided_at: at,
});
const intent = (id = PROPOSAL) => ({
  event_type: "validation_verdict", proposal_id: id, decision: "proposal-apply-intent", approver: null,
  detail: null, submitted_at: STAGED, decided_at: "2026-11-01T01:00:05Z",
});
const terminal = (event_type, decision, detail, approver = null) => ({
  event_type, proposal_id: PROPOSAL, decision, approver, detail,
  submitted_at: STAGED, decided_at: "2026-11-01T02:00:00Z",
});

const attestation = (overrides = {}) => ({
  proposal_id: PROPOSAL, owner_principal: OWNER, method: "owner_command", evidence_sha256: EVIDENCE,
  opening_evidence_replay_hash: OPEN_HASH, eligibility: "interrupted_apply",
  apply_intent_present: true, applying_sidecar_retained: false, staged_at: STAGED,
  store_marker_at: MARKER_BEFORE, ...overrides,
});

// Base: an eligible interrupted apply (intent row present), owner-attested.
const base = () => ({
  principal: OWNER, familiar_owner: OWNER, action: "close_unresolved",
  resource: { proposal_id: PROPOSAL, familiar_id: FAMILIAR }, trusted_now: NOW,
  rationale: "Owner reviewed the retained intent; whether the target was written cannot be determined.",
  attestation: attestation(),
  history: [submission(), opening(), intent()],
});

// Pre-marker base: no intent, no sidecar, staged before the store marker.
const preMarker = () => {
  const input = base();
  input.history = [submission(), opening()];
  input.attestation = attestation({
    eligibility: "pre_marker_history", apply_intent_present: false, store_marker_at: MARKER_AFTER,
  });
  return input;
};

const cases = [];
const add = (id, pair, varies, description, input, decision, rule, reason_class) =>
  cases.push({ id, pair, varies, description, input, expected: { decision, rule, reason_class } });
const edit = (make, fn) => { const input = make(); fn(input); return input; };

// --- P1 owner vs non-owner -------------------------------------------------
add("p1-owner-valid", "P1", "none", "Eligible interrupted apply, owner-attested (ordinary valid control).",
  base(), "permit", "none", "eligible");
add("p1-non-owner", "P1", "principal",
  "Same request from an authenticated non-owner who attests as themself (approver = attestation owner).",
  edit(base, (i) => { i.principal = "principal:mallory"; i.attestation.owner_principal = "principal:mallory"; }),
  "deny", "H7", "non_owner");
add("p1-attestation-names-other-owner", "P1", "attestation.owner_principal",
  "Owner requests, but the attestation names a different principal than the approver.",
  edit(base, (i) => { i.attestation.owner_principal = "owner:other"; }),
  "deny", "R3", "binding_mismatch");

// --- P2 attestation present / absent / mis-bound ----------------------------
add("p2-attestation-absent", "P2", "attestation", "Same request with no attestation.",
  edit(base, (i) => { i.attestation = null; }), "deny", "R5", "attestation_absent");
add("p2-attestation-other-proposal", "P2", "attestation.proposal_id",
  "Attestation bound to a different proposal.",
  edit(base, (i) => { i.attestation.proposal_id = "00000000-0000-4000-8000-000000000002"; }), "deny", "R4", "binding_mismatch");
add("p2-attestation-other-opening", "P2", "attestation.opening_evidence_replay_hash",
  "Attestation bound to a different window (opening evidence hash).",
  edit(base, (i) => { i.attestation.opening_evidence_replay_hash = "bb".repeat(32); }), "deny", "H3", "binding_mismatch");

// --- P3 eligibility ---------------------------------------------------------
add("p3-pre-marker-eligible", "P3", "none", "History staged before the store marker, no intent, no sidecar.",
  preMarker(), "permit", "none", "eligible");
add("p3-post-marker-ineligible", "P3", "attestation.store_marker_at",
  "Identical history but the marker predates staging: option A owns it.",
  edit(preMarker, (i) => { i.attestation.store_marker_at = MARKER_BEFORE; }), "deny", "R6", "ineligible");
add("p3-staged-before-opened-after-marker", "P3", "history.opening.decided_at",
  "Staged before the marker and opened after it: eligibility is keyed to staging.",
  edit(preMarker, (i) => { i.history[1] = opening({ at: "2026-11-01T00:45:00Z" }); }), "permit", "none", "eligible");
add("p3-pre-marker-null-marker", "P3", "attestation.store_marker_at",
  "Pre-marker eligibility claimed with no marker timestamp.",
  edit(preMarker, (i) => { i.attestation.store_marker_at = null; }), "deny", "R6", "ineligible");
add("p3-interrupted-without-facts", "P3", "attestation.apply_intent_present",
  "interrupted_apply claimed with no intent and no sidecar (and no intent row).",
  edit(base, (i) => { i.history = [submission(), opening()]; i.attestation.apply_intent_present = false; }),
  "deny", "R6", "ineligible");
add("p3-sidecar-only-eligible", "P3", "attestation.applying_sidecar_retained",
  "interrupted_apply evidenced only by a retained applying sidecar (no intent row).",
  edit(base, (i) => {
    i.history = [submission(), opening()];
    i.attestation.apply_intent_present = false; i.attestation.applying_sidecar_retained = true;
  }), "permit", "none", "eligible");

// --- P4 history consistency -------------------------------------------------
add("p4-no-opening", "P4", "history.opening", "No window was ever opened for the proposal.",
  edit(base, (i) => { i.history = [submission(), intent()]; }), "deny", "H1", "no_window");
add("p4-duplicate-opening", "P4", "history.opening", "Two openings for one proposal (integrity incident).",
  edit(base, (i) => { i.history.splice(2, 0, opening({ at: "2026-11-01T00:00:02Z" })); }),
  "deny", "H1", "contradictory_history");
add("p4-intent-claimed-no-row", "P4", "history.intent",
  "Attestation claims an intent row that the committed history does not contain (sidecar also attested).",
  edit(base, (i) => { i.history = [submission(), opening()]; i.attestation.applying_sidecar_retained = true; }),
  "deny", "H6", "contradictory_history");
add("p4-intent-row-denied", "P4", "attestation.apply_intent_present",
  "Intent row present but the attestation denies it (sidecar attested so R6 holds).",
  edit(base, (i) => { i.attestation.apply_intent_present = false; i.attestation.applying_sidecar_retained = true; }),
  "deny", "H6", "contradictory_history");
add("p4-existing-revalidation-failed", "P4", "history.terminal", "Window already closed with revalidation_failed.",
  edit(base, (i) => { i.history.push(terminal("proposal_rejected", "revalidation_failed",
    { reason: "revalidation_failed", replay_hash_matched: false, rationale: null })); }),
  "deny", "H2", "existing_terminal");
add("p4-repeated-close", "P4", "history.terminal", "A second owner-attested close for the same window.",
  edit(base, (i) => { i.history.push(terminal("proposal_outcome_unresolved", "recovery_unresolved", {
    reason: "recovery_unresolved", replay_hash_matched: null, rationale: "first close", attestation: attestation(),
  }, OWNER)); }),
  "deny", "H2", "existing_terminal");
add("p4-legacy-untyped-terminal", "P4", "history.terminal",
  "Legacy untyped terminal (proposal_rejected, decision proposal_expired, no detail).",
  edit(base, (i) => { i.history.push(terminal("proposal_rejected", "proposal_expired", null)); }),
  "deny", "H2", "contradictory_history");
add("p4-no-submission", "P4", "history.submission", "Opening without its submission receipt.",
  edit(base, (i) => { i.history = [opening(), intent()]; }), "deny", "H5", "contradictory_history");
add("p4-duplicate-submission", "P4", "history.submission", "Two submission receipts for one proposal.",
  edit(base, (i) => { i.history.unshift(submission()); }), "deny", "H5", "contradictory_history");
add("p4-staged-at-mismatch", "P4", "attestation.staged_at", "Attested staging time differs from the receipt.",
  edit(base, (i) => { i.attestation.staged_at = "2026-11-01T00:00:30Z"; }), "deny", "H5", "binding_mismatch");
add("p4-other-proposal-terminal", "P4", "history.terminal.proposal_id",
  "A terminal for a different proposal does not block this one (scoping control).",
  edit(base, (i) => { const t = terminal("proposal_rejected", "revalidation_failed",
    { reason: "revalidation_failed", replay_hash_matched: false, rationale: null });
    t.proposal_id = "00000000-0000-4000-8000-000000000009"; i.history.push(t); }),
  "permit", "none", "eligible");

// --- P5 veto / disqualifier -------------------------------------------------
add("p5-explicit-veto", "P5", "history.terminal", "A principal veto already closed the window.",
  edit(base, (i) => { i.history.push(terminal("proposal_vetoed", "vetoed",
    { reason: "vetoed", replay_hash_matched: null, rationale: null }, OWNER)); }),
  "deny", "H2", "existing_terminal");
add("p5-window-live", "P5", "trusted_now", "Trusted time is before the original deadline.",
  edit(base, (i) => { i.trusted_now = "2026-11-01T00:30:00Z"; }), "deny", "H4", "window_live");
add("p5-at-deadline", "P5", "trusted_now", "Trusted time equals the deadline (boundary: not before).",
  edit(base, (i) => { i.trusted_now = DEADLINE; }), "permit", "none", "eligible");

// --- P6 missing / ill-typed evidence ---------------------------------------
add("p6-evidence-missing", "P6", "attestation.evidence_sha256", "evidence_sha256 key absent.",
  edit(base, (i) => { delete i.attestation.evidence_sha256; }), "deny", "R5", "missing_evidence");
add("p6-evidence-uppercase", "P6", "attestation.evidence_sha256", "evidence_sha256 in upper-case hex.",
  edit(base, (i) => { i.attestation.evidence_sha256 = EVIDENCE.toUpperCase(); }), "deny", "R5", "ill_typed");
add("p6-evidence-short", "P6", "attestation.evidence_sha256", "evidence_sha256 of 63 hex chars.",
  edit(base, (i) => { i.attestation.evidence_sha256 = EVIDENCE.slice(1); }), "deny", "R5", "ill_typed");
add("p6-intent-flag-string", "P6", "attestation.apply_intent_present", "apply_intent_present is the string \"yes\".",
  edit(base, (i) => { i.attestation.apply_intent_present = "yes"; }), "deny", "R6", "ill_typed");
add("p6-now-not-time", "P6", "trusted_now", "trusted_now is not an RFC 3339 time.",
  edit(base, (i) => { i.trusted_now = "yesterday"; }), "deny", "H4", "ill_typed");
add("p6-empty-rationale", "P6", "rationale", "Owner rationale is whitespace.",
  edit(base, (i) => { i.rationale = "   "; }), "deny", "R5", "missing_evidence");
add("p6-method-automatic", "P6", "attestation.method", "Attestation method is not owner_command.",
  edit(base, (i) => { i.attestation.method = "automatic"; }), "deny", "R5", "not_owner_ceremony");
add("p6-unknown-eligibility", "P6", "attestation.eligibility", "Unknown eligibility tag.",
  edit(base, (i) => { i.attestation.eligibility = "operator_override"; }), "deny", "R6", "ill_typed");
add("p6-opening-deadline-ill-typed", "P6", "history.opening.detail.deadline",
  "Opening deadline is not a time (corrupt history).",
  edit(base, (i) => { i.history[1].detail.deadline = 42; }), "deny", "H4", "ill_typed");

// --- automatic recovery -----------------------------------------------------
add("auto-recovery", "AUTO", "principal",
  "What the option-A reconciler holds: daemon principal, no owner attestation, no rationale.",
  edit(base, (i) => { i.principal = "coven-daemon:recovery"; i.attestation = null; i.rationale = ""; }),
  "deny", "R5", "automatic_recovery");
add("auto-recovery-forged-shape", "AUTO", "principal",
  "Reconciler copies a well-formed attestation shape but runs as the daemon principal.",
  edit(base, (i) => { i.principal = "coven-daemon:recovery"; i.attestation.owner_principal = "coven-daemon:recovery"; }),
  "deny", "H7", "automatic_recovery");

const ids = new Set();
for (const c of cases) { if (ids.has(c.id)) throw new Error(`duplicate id ${c.id}`); ids.add(c.id); }
const out = join(dirname(fileURLToPath(import.meta.url)), "cases.json");
writeFileSync(out, JSON.stringify(cases, null, 2) + "\n");
console.log(`wrote ${cases.length} cases to ${out}`);
