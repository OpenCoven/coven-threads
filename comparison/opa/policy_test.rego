# OPA's own positive and negative controls for policy.rego (`opa test -v`).
# Run before the shared corpus: if these fail, the comparison is aborted.
package threads.owner_attested_close_test

import data.threads.owner_attested_close as p

pid := "00000000-0000-4000-8000-000000000001"

hash := concat("", [x | some _ in numbers.range(1, 32); x := "aa"])

evidence := concat("", [x | some _ in numbers.range(1, 32); x := "5e"])

familiar := "00000000-0000-4000-8000-0000000000f1"

ward := concat("", [x | some _ in numbers.range(1, 32); x := "cc"])

envelope := {"familiar_id": familiar, "ward_hash": ward, "files_touched": ["TOOLS.md"], "channel": "mutation"}

submission := object.union(envelope, {"id": 1, "event_type": "proposal_submitted", "proposal_id": pid, "decision": "staged:scheduled", "approver": null, "detail": null, "submitted_at": "2026-11-01T00:00:00Z", "decided_at": "2026-11-01T00:00:00Z"})

opening := object.union(envelope, {"id": 2, "event_type": "proposal_window_opened", "proposal_id": pid, "decision": "window-opened", "approver": null, "detail": {"approval_path_label": "familiar_review", "deadline": "2026-11-01T01:00:00Z", "earliest_close": "2026-11-01T00:01:00Z", "evidence_replay_hash_hex": hash, "affected_regions": []}, "submitted_at": "2026-11-01T00:00:00Z", "decided_at": "2026-11-01T00:00:01Z"})

intent := object.union(envelope, {"id": 3, "event_type": "validation_verdict", "proposal_id": pid, "decision": "proposal-apply-intent", "approver": null, "detail": {"synthetic": "applying-state"}, "submitted_at": "2026-11-01T01:00:05Z", "decided_at": "2026-11-01T01:00:05Z"})

attestation := {"proposal_id": pid, "owner_principal": "owner:val", "method": "owner_command", "evidence_sha256": evidence, "opening_evidence_replay_hash": hash, "eligibility": "interrupted_apply", "apply_intent_present": true, "applying_sidecar_retained": false, "staged_at": "2026-11-01T00:00:00Z", "store_marker_audit_id": null}

base := {"principal": "owner:val", "familiar_owner": "owner:val", "action": "close_unresolved", "resource": object.union(envelope, {"proposal_id": pid}), "trusted_now": "2026-11-01T03:00:00Z", "rationale": "outcome cannot be determined", "attestation": attestation, "history": [submission, opening, intent]}

test_positive_owner_attested_interrupted_apply if {
	p.allow with input as base
}

test_positive_decision_has_no_denials if {
	p.decision == {"allow": true, "deny": []} with input as base
}

test_negative_non_owner if {
	d := p.decision with input as object.union(base, {"principal": "principal:mallory", "attestation": object.union(attestation, {"owner_principal": "principal:mallory"})})
	d.deny == ["H7:not_owner"]
}

test_negative_attestation_absent if {
	not p.allow with input as object.union(base, {"attestation": null})
}

test_negative_existing_terminal if {
	veto := object.union(envelope, {"id": 4, "event_type": "proposal_vetoed", "proposal_id": pid, "decision": "vetoed", "approver": "owner:val", "detail": {"reason": "vetoed"}, "submitted_at": "2026-11-01T00:00:00Z", "decided_at": "2026-11-01T00:30:00Z"})
	d := p.decision with input as object.union(base, {"history": [submission, opening, intent, veto]})
	d.deny == ["H2:existing_terminal"]
}

test_negative_window_live if {
	d := p.decision with input as object.union(base, {"trusted_now": "2026-11-01T00:59:59Z"})
	d.deny == ["H4:window_live"]
}

test_negative_trusted_time_unparseable_is_deny_not_undefined if {
	d := p.decision with input as object.union(base, {"trusted_now": "yesterday"})
	d.allow == false
	d.deny == ["H4:trusted_time_invalid"]
}

test_negative_duplicate_opening if {
	d := p.decision with input as object.union(base, {"history": [submission, opening, object.union(opening, {"id": 4}), intent]})
	"H1:opening_count" in d.deny
}

test_negative_apply_evidence_without_terminal if {
	applied := object.union(envelope, {"id": 4, "event_type": "apply_audit", "proposal_id": pid, "decision": "applied", "approver": null, "detail": {"prev_sha256": null, "bytes_written": 12}, "submitted_at": "2026-11-01T01:00:06Z", "decided_at": "2026-11-01T01:00:06Z"})
	d := p.decision with input as object.union(base, {"history": [submission, opening, intent, applied]})
	d.deny == ["H2:apply_evidence"]
}

test_negative_close_unbound if {
	d := p.decision with input as object.union(base, {"resource": object.union(base.resource, {"channel": "chat"})})
	d.deny == ["H3:close_unbound"]
}

test_negative_receipt_after_opening if {
	d := p.decision with input as object.union(base, {"history": [object.union(submission, {"id": 4}), opening, intent]})
	d.deny == ["H5:submission_unbound"]
}

test_negative_intent_before_opening if {
	d := p.decision with input as object.union(base, {"history": [submission, opening, object.union(intent, {"id": 0})]})
	d.deny == ["H6:intent_malformed"]
}

test_positive_pre_marker_at_marker if {
	pre := object.union(attestation, {"eligibility": "pre_marker_history", "apply_intent_present": false, "store_marker_audit_id": 1})
	p.allow with input as object.union(base, {"attestation": pre, "history": [submission, opening]})
}

test_negative_receipt_after_marker if {
	pre := object.union(attestation, {"eligibility": "pre_marker_history", "apply_intent_present": false, "store_marker_audit_id": 0})
	d := p.decision with input as object.union(base, {"attestation": pre, "history": [submission, opening]})
	d.deny == ["H8:receipt_after_marker"]
}
