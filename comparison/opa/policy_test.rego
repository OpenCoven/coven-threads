# OPA's own positive and negative controls for policy.rego (`opa test -v`).
# Run before the shared corpus: if these fail, the comparison is aborted.
package threads.owner_attested_close_test

import data.threads.owner_attested_close as p

pid := "00000000-0000-4000-8000-000000000001"

hash := concat("", [x | some _ in numbers.range(1, 32); x := "aa"])

evidence := concat("", [x | some _ in numbers.range(1, 32); x := "5e"])

submission := {"event_type": "proposal_submitted", "proposal_id": pid, "decision": "staged", "approver": null, "detail": null, "submitted_at": "2026-11-01T00:00:00Z", "decided_at": "2026-11-01T00:00:00Z"}

opening := {"event_type": "proposal_window_opened", "proposal_id": pid, "decision": "window_opened", "approver": null, "detail": {"approval_path_label": "familiar_review", "deadline": "2026-11-01T01:00:00Z", "earliest_close": "2026-11-01T00:01:00Z", "evidence_replay_hash_hex": hash, "affected_regions": []}, "submitted_at": "2026-11-01T00:00:00Z", "decided_at": "2026-11-01T00:00:01Z"}

intent := {"event_type": "validation_verdict", "proposal_id": pid, "decision": "proposal-apply-intent", "approver": null, "detail": null, "submitted_at": "2026-11-01T00:00:00Z", "decided_at": "2026-11-01T01:00:05Z"}

attestation := {"proposal_id": pid, "owner_principal": "owner:val", "method": "owner_command", "evidence_sha256": evidence, "opening_evidence_replay_hash": hash, "eligibility": "interrupted_apply", "apply_intent_present": true, "applying_sidecar_retained": false, "staged_at": "2026-11-01T00:00:00Z", "store_marker_at": "2026-10-15T00:00:00Z"}

base := {"principal": "owner:val", "familiar_owner": "owner:val", "action": "close_unresolved", "resource": {"proposal_id": pid, "familiar_id": "00000000-0000-4000-8000-0000000000f1"}, "trusted_now": "2026-11-01T03:00:00Z", "rationale": "outcome cannot be determined", "attestation": attestation, "history": [submission, opening, intent]}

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
	veto := {"event_type": "proposal_vetoed", "proposal_id": pid, "decision": "vetoed", "approver": "owner:val", "detail": {"reason": "vetoed"}, "submitted_at": "2026-11-01T00:00:00Z", "decided_at": "2026-11-01T00:30:00Z"}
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
	d := p.decision with input as object.union(base, {"history": [submission, opening, opening, intent]})
	"H1:opening_count" in d.deny
}
