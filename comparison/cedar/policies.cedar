// Owner-attested recovery_unresolved close, as Cedar policies.
// Rules R1-R6 and H1-H7: docs/reviews/2026-12-06-owner-attested-close.md.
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
  // R6: eligibility matches the facts.
  (
    (context.attestation.eligibility == "interrupted_apply" &&
      (context.attestation.apply_intent_present ||
        context.attestation.applying_sidecar_retained)) ||
    (context.attestation.eligibility == "pre_marker_history" &&
      context.attestation has store_marker_at &&
      context.attestation.staged_at < context.attestation.store_marker_at)
  ) &&
  // H3: bound to this window.
  resource has opening_evidence_hash &&
  context.attestation.opening_evidence_replay_hash == resource.opening_evidence_hash &&
  // H4: trusted time not before the deadline.
  resource has deadline &&
  context.trusted_now >= resource.deadline &&
  // H5: attested staging time equals the submission receipt.
  resource has submission_staged_at &&
  context.attestation.staged_at == resource.submission_staged_at &&
  // H6: attested intent agrees with the committed intent row.
  context.attestation.apply_intent_present == resource.intent_row_present
};

// H2: any existing terminal, including a veto or a legacy untyped close.
@id("forbid-existing-terminal")
forbid (principal, action == Action::"close_unresolved", resource)
when { resource.terminal_count > 0 };

// H1: no opening, or a duplicate opening (integrity incident).
@id("forbid-opening-count")
forbid (principal, action == Action::"close_unresolved", resource)
when { resource.opening_count != 1 };

// H5: missing or duplicate submission receipt.
@id("forbid-submission-count")
forbid (principal, action == Action::"close_unresolved", resource)
when { resource.submission_count != 1 };

// H4: the window is still live.
@id("forbid-window-live")
forbid (principal, action == Action::"close_unresolved", resource)
when { resource has deadline && context.trusted_now < resource.deadline };

// H6: the attestation contradicts the committed intent evidence.
@id("forbid-intent-contradiction")
forbid (principal, action == Action::"close_unresolved", resource)
when {
  context has attestation &&
  context.attestation.apply_intent_present != resource.intent_row_present
};

// R4: attestation bound to a different proposal.
@id("forbid-binding-mismatch")
forbid (principal, action == Action::"close_unresolved", resource)
when {
  context has attestation &&
  context.attestation.proposal_id != resource.proposal_id
};
