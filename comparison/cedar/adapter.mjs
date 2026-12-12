// Shared comparison input -> Cedar request and entities.
//
// ADAPTER WORK (Cedar cannot express it; every item is named in the schema):
//   history aggregation: opening_count, terminal_count, apply_audit_count,
//                        submission_count, intent_count (counts over rows)
//   uniqueness-derived:  opening, submission, intent records (present only
//                        when exactly one such row exists)
//   encoding:            a row's window fields [familiar_id, files_touched,
//                        channel] as JSON text (Cedar has no ordered list or
//                        null); the policy compares the encodings
//   format checks:       evidence_sha256_lower_hex64, rationale_nonblank,
//                        intent detail_is_object
// The adapter authenticates nothing, stores nothing and implements no policy
// rule: it never decides permit or deny. Raw values that are ill-typed pass
// through unchanged, so Cedar's own schema validation reports them.

const TERMINALS = new Set([
  "proposal_approved", "proposal_rejected", "proposal_vetoed", "proposal_outcome_unresolved",
]);

const datetime = (value) =>
  typeof value === "string" ? { __extn: { fn: "datetime", arg: value } } : value;
const principal = (id) => ({ __entity: { type: "Principal", id: String(id) } });
const windowText = (row) =>
  JSON.stringify([row?.familiar_id ?? null, row?.files_touched ?? null, row?.channel ?? null]);
const binding = (row) => ({ id: row.id, window: windowText(row), ward_hash: row.ward_hash });

export function toCedar(input) {
  const pid = input?.resource?.proposal_id;
  const own = (input.history ?? []).filter((row) => row.proposal_id === pid);
  const openings = own.filter((row) => row.event_type === "proposal_window_opened");
  const submissions = own.filter((row) => row.event_type === "proposal_submitted");
  const intents = own.filter((row) => row.decision === "proposal-apply-intent");
  const window = {
    proposal_id: pid,
    owner: principal(input.familiar_owner),
    opening_count: openings.length,
    terminal_count: own.filter((row) => TERMINALS.has(row.event_type)).length,
    apply_audit_count: own.filter((row) => row.event_type === "apply_audit").length,
    submission_count: submissions.length,
    intent_count: intents.length,
  };
  if (openings.length === 1) {
    const [o] = openings;
    window.opening = {
      row: binding(o), evidence_hash: o.detail?.evidence_replay_hash_hex,
      deadline: datetime(o.detail?.deadline), submitted_at: datetime(o.submitted_at),
    };
  }
  if (submissions.length === 1) {
    window.submission = { row: binding(submissions[0]), submitted_at: datetime(submissions[0].submitted_at) };
  }
  if (intents.length === 1) {
    const [i] = intents;
    window.intent = {
      row: binding(i), event_type: i.event_type,
      detail_is_object: i.detail !== null && typeof i.detail === "object" && !Array.isArray(i.detail),
    };
  }

  const context = {
    trusted_now: datetime(input.trusted_now),
    // Blank means ASCII whitespace only, as in the contract. String.trim()
    // also strips Unicode spaces such as U+00A0 (comparison/README.md).
    rationale_nonblank: typeof input.rationale === "string" && !/^[ \t\n\f\r]*$/.test(input.rationale),
    close_window: windowText(input.resource),
    close_ward_hash: input.resource?.ward_hash,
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
    if (a.store_marker_audit_id === null || a.store_marker_audit_id === undefined) delete attestation.store_marker_audit_id;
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
