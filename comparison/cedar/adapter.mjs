// Shared comparison input -> Cedar request and entities.
//
// ADAPTER WORK (Cedar cannot express it; every item is named in the schema):
//   history aggregation: opening_count, terminal_count, submission_count,
//                        intent_row_present (counts and existence over rows)
//   uniqueness-derived:  opening_evidence_hash, deadline, submission_staged_at
//                        (present only when exactly one row exists)
//   format checks:       evidence_sha256_lower_hex64, rationale_nonblank
// The adapter authenticates nothing, stores nothing and implements no policy
// rule: it never decides permit or deny. Raw values that are ill-typed pass
// through unchanged, so Cedar's own schema validation reports them.

const TERMINALS = new Set([
  "proposal_approved", "proposal_rejected", "proposal_vetoed", "proposal_outcome_unresolved",
]);

const datetime = (value) =>
  typeof value === "string" ? { __extn: { fn: "datetime", arg: value } } : value;
const principal = (id) => ({ __entity: { type: "Principal", id: String(id) } });

export function toCedar(input) {
  const pid = input?.resource?.proposal_id;
  const own = (input.history ?? []).filter((row) => row.proposal_id === pid);
  const openings = own.filter((row) => row.event_type === "proposal_window_opened");
  const submissions = own.filter((row) => row.event_type === "proposal_submitted");
  const window = {
    proposal_id: pid,
    owner: principal(input.familiar_owner),
    opening_count: openings.length,
    terminal_count: own.filter((row) => TERMINALS.has(row.event_type)).length,
    submission_count: submissions.length,
    intent_row_present: own.some((row) =>
      row.event_type === "validation_verdict" && row.decision === "proposal-apply-intent"),
  };
  if (openings.length === 1) {
    window.opening_evidence_hash = openings[0].detail?.evidence_replay_hash_hex;
    window.deadline = datetime(openings[0].detail?.deadline);
  }
  if (submissions.length === 1) window.submission_staged_at = datetime(submissions[0].submitted_at);

  const context = {
    trusted_now: datetime(input.trusted_now),
    rationale_nonblank: typeof input.rationale === "string" && input.rationale.trim() !== "",
    attestation_present: input.attestation !== null && typeof input.attestation === "object",
  };
  if (context.attestation_present) {
    const a = input.attestation;
    const attestation = {
      ...a,
      owner_principal: principal(a.owner_principal),
      evidence_sha256_lower_hex64:
        typeof a.evidence_sha256 === "string" && /^[0-9a-f]{64}$/.test(a.evidence_sha256),
      staged_at: datetime(a.staged_at),
    };
    if (a.store_marker_at === null || a.store_marker_at === undefined) delete attestation.store_marker_at;
    else attestation.store_marker_at = datetime(a.store_marker_at);
    if (a.evidence_sha256 === undefined) delete attestation.evidence_sha256;
    context.attestation = attestation;
  }
  const principals = new Set([String(input.principal), String(input.familiar_owner)]);
  if (context.attestation_present) principals.add(String(input.attestation.owner_principal));
  const entities = [
    ...[...principals].sort().map((id) => ({ uid: { type: "Principal", id }, attrs: {}, parents: [] })),
    { uid: { type: "Window", id: String(pid) }, attrs: window, parents: [] },
  ];
  const request = {
    principal: `Principal::${JSON.stringify(String(input.principal))}`,
    action: `Action::"close_unresolved"`,
    resource: `Window::${JSON.stringify(String(pid))}`,
    context,
  };
  return { entities, request };
}
