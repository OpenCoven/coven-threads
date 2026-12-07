# Owner-attested recovery_unresolved close, as Rego (OPA 1.x syntax).
#
# Mirrors rules R1-R6 and H1-H7 of
# docs/reviews/2026-12-06-owner-attested-close.md over the shared comparison
# input (comparison/corpus/cases.json). R1 (event/reason/decision tags) and R2
# (no replay result) are fixed by the action "close_unresolved" and are checked
# as the action name only.
#
# Everything is evaluated over the history snapshot the caller supplies. OPA
# stores nothing: uniqueness (H1, H2, H5) is decided against that snapshot,
# not enforced against concurrent writers.
package threads.owner_attested_close

default allow := false

allow if count(deny) == 0

decision := {"allow": allow, "deny": sort([m | some m in deny])}

pid := input.resource.proposal_id

att := input.attestation

terminal_types := {"proposal_approved", "proposal_rejected", "proposal_vetoed", "proposal_outcome_unresolved"}

own := [r | some r in input.history; r.proposal_id == pid]

openings := [r | some r in own; r.event_type == "proposal_window_opened"]

submissions := [r | some r in own; r.event_type == "proposal_submitted"]

terminals := [r | some r in own; r.event_type in terminal_types]

intent_rows := [r | some r in own; r.event_type == "validation_verdict"; r.decision == "proposal-apply-intent"]

hex64(s) if {
	is_string(s)
	regex.match(`^[0-9a-f]{64}$`, s)
}

# time.parse_rfc3339_ns errors on bad input; outside strict-builtin-errors
# mode that makes the expression undefined, so is_time is simply not true.
is_time(s) if {
	is_string(s)
	time.parse_rfc3339_ns(s)
}

attested(field) := object.get(att, field, null) if is_object(att)

# --- R1 ---------------------------------------------------------------------
deny contains "R1:unsupported_action" if input.action != "close_unresolved"

# --- R3 approver binding ----------------------------------------------------
deny contains "R3:approver_empty" if {
	not is_string(input.principal)
}

deny contains "R3:approver_empty" if {
	is_string(input.principal)
	trim_space(input.principal) == ""
}

deny contains "R3:approver_mismatch" if {
	is_object(att)
	attested("owner_principal") != input.principal
}

# --- R4 proposal binding ----------------------------------------------------
deny contains "R4:proposal_mismatch" if {
	is_object(att)
	attested("proposal_id") != pid
}

# --- R5 owner ceremony evidence --------------------------------------------
deny contains "R5:attestation_absent" if not is_object(att)

deny contains "R5:method_not_owner_command" if {
	is_object(att)
	attested("method") != "owner_command"
}

deny contains "R5:evidence_invalid" if {
	is_object(att)
	not hex64(attested("evidence_sha256"))
}

deny contains "R5:rationale_empty" if not is_string(input.rationale)

deny contains "R5:rationale_empty" if {
	is_string(input.rationale)
	trim_space(input.rationale) == ""
}

# --- R6 eligibility matches the facts ---------------------------------------
deny contains "R6:facts_ill_typed" if {
	is_object(att)
	some field in ["apply_intent_present", "applying_sidecar_retained"]
	not is_boolean(attested(field))
}

deny contains "R6:unknown_eligibility" if {
	is_object(att)
	not attested("eligibility") in {"interrupted_apply", "pre_marker_history"}
}

deny contains "R6:interrupted_apply_without_facts" if {
	attested("eligibility") == "interrupted_apply"
	attested("apply_intent_present") != true
	attested("applying_sidecar_retained") != true
}

deny contains "R6:pre_marker_not_before_marker" if {
	attested("eligibility") == "pre_marker_history"
	not staged_before_marker
}

staged_before_marker if {
	is_time(attested("store_marker_at"))
	is_time(attested("staged_at"))
	time.parse_rfc3339_ns(attested("store_marker_at")) > time.parse_rfc3339_ns(attested("staged_at"))
}

# --- H1 exactly one opening -------------------------------------------------
deny contains "H1:opening_count" if count(openings) != 1

# --- H2 no existing terminal of any kind ------------------------------------
deny contains "H2:existing_terminal" if count(terminals) > 0

# --- H3 attestation bound to this window -----------------------------------
deny contains "H3:opening_mismatch" if {
	is_object(att)
	count(openings) == 1
	openings[0].detail.evidence_replay_hash_hex != attested("opening_evidence_replay_hash")
}

# --- H4 trusted time not before the deadline --------------------------------
deny contains "H4:trusted_time_invalid" if not is_time(input.trusted_now)

deny contains "H4:deadline_invalid" if {
	count(openings) == 1
	not is_time(openings[0].detail.deadline)
}

deny contains "H4:window_live" if {
	count(openings) == 1
	is_time(input.trusted_now)
	is_time(openings[0].detail.deadline)
	time.parse_rfc3339_ns(input.trusted_now) < time.parse_rfc3339_ns(openings[0].detail.deadline)
}

# --- H5 exactly one submission receipt, matching staged_at ------------------
deny contains "H5:submission_count" if count(submissions) != 1

deny contains "H5:staged_at_mismatch" if {
	is_object(att)
	count(submissions) == 1
	not same_instant(submissions[0].submitted_at, attested("staged_at"))
}

same_instant(a, b) if {
	is_time(a)
	is_time(b)
	time.parse_rfc3339_ns(a) == time.parse_rfc3339_ns(b)
}

# --- H6 attested intent agrees with the committed intent row ----------------
# Two explicit rules: a nested comparison `a != (count(x) > 0)` is not a
# boolean-valued term in Rego (see README, idiom mismatches).
deny contains "H6:intent_contradiction" if {
	attested("apply_intent_present") == true
	count(intent_rows) == 0
}

deny contains "H6:intent_contradiction" if {
	attested("apply_intent_present") == false
	count(intent_rows) > 0
}

# --- H7 principal is the authenticated familiar owner -----------------------
deny contains "H7:not_owner" if input.principal != input.familiar_owner
