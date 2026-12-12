// Owner-attested recovery_unresolved close, as Cedar policies.
// Rules R1-R6 and H1-H8: docs/reviews/2026-12-06-owner-attested-close.md.
// Cedar decides over the entities and context it is given. It stores
// nothing: uniqueness is decided against the adapter's aggregated snapshot.

@id("permit-owner-attested-close")
permit (
  principal,
  action == Action::"close_unresolved",
  resource
)
when {
  // H7: the principal is the authenticated familiar owner.
  principal == resource.owner &&
  // R5: attestation present, owner ceremony, evidence digest, rationale.
  context.attestation_present &&
  context has attestation &&
  context.attestation.method == "owner_command" &&
  context.attestation has evidence_sha256 &&
  context.attestation.evidence_sha256_lower_hex64 &&
  context.rationale_nonblank &&
  // R3 and R4: bound to the approver and to this proposal.
  context.attestation.owner_principal == principal &&
  context.attestation.proposal_id == resource.proposal_id &&
  // H3: bound to this window: the opening's evidence, and the close row
  // carries the opening's window fields and ward hash.
  resource has opening &&
  context.attestation.opening_evidence_replay_hash == resource.opening.evidence_hash &&
  context.close_window == resource.opening.row.window &&
  context.close_ward_hash == resource.opening.row.ward_hash &&
  // H4: trusted time not before the deadline.
  context.trusted_now >= resource.opening.deadline &&
  // H5: one receipt, committed before the opening, bound to it, and equal to
  // the attested staging time.
  resource has submission &&
  resource.submission.row.id < resource.opening.row.id &&
  resource.submission.row.window == resource.opening.row.window &&
  resource.submission.row.ward_hash == resource.opening.row.ward_hash &&
  resource.submission.submitted_at == resource.opening.submitted_at &&
  context.attestation.staged_at == resource.submission.submitted_at &&
  // R6 and H8: eligibility matches the facts; pre-marker eligibility follows
  // the committed receipt id.
  (
    (context.attestation.eligibility == "interrupted_apply" &&
      (context.attestation.apply_intent_present ||
        context.attestation.applying_sidecar_retained)) ||
    (context.attestation.eligibility == "pre_marker_history" &&
      context.attestation has store_marker_audit_id &&
      context.attestation.store_marker_audit_id >= 0 &&
      resource.submission.row.id <= context.attestation.store_marker_audit_id)
  ) &&
  // H6: attested intent agrees with the committed intent row, which is a
  // validation_verdict after the opening, bound to the window, with an
  // object detail.
  context.attestation.apply_intent_present == (resource.intent_count > 0) &&
  (resource.intent_count == 0 ||
    (resource has intent &&
      resource.intent.event_type == "validation_verdict" &&
      resource.intent.row.id > resource.opening.row.id &&
      resource.intent.row.window == resource.opening.row.window &&
      resource.intent.detail_is_object))
};

// H2: any existing terminal, including a veto or a legacy untyped close.
@id("forbid-existing-terminal")
forbid (principal, action == Action::"close_unresolved", resource)
when { resource.terminal_count > 0 };

// H2: apply evidence without a terminal is an integrity incident.
@id("forbid-apply-evidence")
forbid (principal, action == Action::"close_unresolved", resource)
when { resource.apply_audit_count > 0 };

// H1: no opening, or a duplicate opening (integrity incident).
@id("forbid-opening-count")
forbid (principal, action == Action::"close_unresolved", resource)
when { resource.opening_count != 1 };

// H5: missing or duplicate submission receipt.
@id("forbid-submission-count")
forbid (principal, action == Action::"close_unresolved", resource)
when { resource.submission_count != 1 };

// H6: more than one intent row.
@id("forbid-intent-count")
forbid (principal, action == Action::"close_unresolved", resource)
when { resource.intent_count > 1 };

// H4: the window is still live.
@id("forbid-window-live")
forbid (principal, action == Action::"close_unresolved", resource)
when { resource has opening && context.trusted_now < resource.opening.deadline };

// H6: the attestation contradicts the committed intent evidence.
@id("forbid-intent-contradiction")
forbid (principal, action == Action::"close_unresolved", resource)
when {
  context has attestation &&
  context.attestation.apply_intent_present != (resource.intent_count > 0)
};

// R4: attestation bound to a different proposal.
@id("forbid-binding-mismatch")
forbid (principal, action == Action::"close_unresolved", resource)
when {
  context has attestation &&
  context.attestation.proposal_id != resource.proposal_id
};
