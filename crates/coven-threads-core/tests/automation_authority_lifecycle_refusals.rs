//! Approval lifecycle refusals that the Rust port enforces but that no
//! conformance vector reaches. Each test starts from a chain that applies,
//! changes one thing, signs again and expects the exact code.

#[path = "support/automation_authority.rs"]
mod support;

use coven_threads_core::automation_authority::{
    apply_lifecycle_event, apply_lifecycle_event_for_request, consume_decision, validate_proposal,
    verify_lifecycle_chain, verify_lifecycle_chain_for_request, AuthorityResult, Domain,
    LifecycleState,
};
use serde_json::{json, Value};
use support::{
    altered, code, digest, keyring, resign, sign_as, vector, Ring, ALICE, AUDITOR, OWNER,
};

/// The vectors whose request ends before it was approved.
const ENDED_BEFORE_APPROVAL: [&str; 2] = ["11-requested-rejected", "11-requested-expired"];

/// An approval and the signed events that concern it, with the vector's own
/// request if it has one.
#[derive(Clone)]
struct Chain {
    request: Option<Value>,
    approval: Value,
    events: Vec<Value>,
}

impl Chain {
    /// A vector's chain, signed with the test keys.
    fn of(name: &str) -> Self {
        let body = vector(name);
        Self {
            request: body.get("request").cloned(),
            approval: resign(&body["approval"], Domain::Approval),
            events: body["events"]
                .as_array()
                .unwrap()
                .iter()
                .map(|event| resign(event, Domain::ApprovalEvent))
                .collect(),
        }
    }

    /// This chain with the event at `index` changed. The later events bind the
    /// new digest of the one before them, so only the change itself is wrong.
    fn with(&self, index: usize, change: impl FnOnce(&mut Value)) -> Self {
        let mut chain = self.clone();
        chain.events[index] = altered(&self.events[index], Domain::ApprovalEvent, change);
        for later in index + 1..chain.events.len() {
            let previous = digest(&chain.events[later - 1], Domain::ApprovalEvent);
            chain.events[later] = altered(&chain.events[later], Domain::ApprovalEvent, |event| {
                event["previous_event_digest"] = json!(previous);
            });
        }
        chain
    }

    /// This chain with its last event changed.
    fn with_last(&self, change: impl FnOnce(&mut Value)) -> Self {
        self.with(self.events.len() - 1, change)
    }

    fn apply(
        &self,
        state: Option<&LifecycleState>,
        event: &Value,
        approval: Option<&Value>,
    ) -> AuthorityResult<LifecycleState> {
        apply_lifecycle_event_for_request(
            state,
            event,
            approval,
            self.request.as_ref(),
            &keyring(),
            &Ring,
        )
    }

    /// The state before the last event. The earlier events must apply.
    fn head(&self) -> Option<LifecycleState> {
        let (_, earlier) = self.events.split_last().unwrap();
        earlier.iter().fold(None, |state, event| {
            Some(
                apply_lifecycle_event(
                    state.as_ref(),
                    event,
                    Some(&self.approval),
                    &keyring(),
                    &Ring,
                )
                .unwrap(),
            )
        })
    }

    /// The code that refuses the last event.
    fn refusal_given(&self, approval: Option<&Value>) -> Option<&'static str> {
        code(self.apply(self.head().as_ref(), self.events.last().unwrap(), approval))
    }

    fn refusal(&self) -> Option<&'static str> {
        self.refusal_given(Some(&self.approval))
    }
}

/// A digest that no artifact here has.
fn other_digest() -> Value {
    json!(format!("sha256:{}", "e".repeat(64)))
}

#[test]
fn an_event_must_start_from_the_current_state() {
    let chain = Chain::of("11-requested-revoked");
    assert_eq!(chain.refusal(), None);

    // A second `request` is a known transition, but not from `requested`.
    let again = chain.with_last(|event| {
        for name in [
            "from_state",
            "to_state",
            "event",
            "execution_phase",
            "dispatch_disposition",
        ] {
            event[name] = chain.events[0][name].clone();
        }
    });
    assert_eq!(again.refusal(), Some("lifecycle_state_forged"));

    // Nor may a chain open by claiming that the approval was requested.
    let mut opening = chain.with_last(|event| {
        event["sequence"] = json!(1);
        event["previous_event_digest"] = Value::Null;
    });
    opening.events.remove(0);
    assert_eq!(opening.refusal(), Some("lifecycle_state_forged"));
}

#[test]
fn an_event_must_bind_the_digest_of_the_event_before_it() {
    let chain = Chain::of("11-requested-revoked");
    assert_eq!(chain.refusal(), None);
    for previous in [other_digest(), Value::Null] {
        let chain = chain.with_last(|event| event["previous_event_digest"] = previous.clone());
        assert_eq!(
            chain.refusal(),
            Some("lifecycle_chain_mismatch"),
            "previous digest {previous}"
        );
    }

    let mut first = chain.clone();
    first.events.truncate(1);
    assert_eq!(first.refusal(), None);
    let first = first.with_last(|event| event["previous_event_digest"] = other_digest());
    assert_eq!(first.refusal(), Some("lifecycle_chain_mismatch"));
}

#[test]
fn an_event_cannot_change_the_approval_the_chain_concerns() {
    let chain = Chain::of("11-requested-revoked");
    assert_eq!(chain.refusal(), None);
    for (name, value) in [
        ("approval_id", json!("approval:other")),
        ("request_digest", other_digest()),
        ("decision_digest", other_digest()),
    ] {
        let chain = chain.with_last(|event| event[name] = value);
        assert_eq!(
            chain.refusal(),
            Some("lifecycle_subject_mismatch"),
            "{name}"
        );
    }
}

#[test]
fn a_no_launch_disposition_must_name_the_single_use_approvals_run() {
    for name in ["11-requested-rejected", "11-requested-expired"] {
        let chain = Chain::of(name);
        assert_eq!(chain.refusal(), None, "{name}");
        for (member, value) in [("occurrence_id", "occ:other"), ("run_id", "run:other")] {
            let chain = chain.with_last(|event| {
                event["occurrence_disposition"][member] = json!(value);
            });
            assert_eq!(
                chain.refusal(),
                Some("lifecycle_occurrence_mismatch"),
                "{name}: {member}"
            );
        }
    }
}

#[test]
fn a_transition_from_approval_needs_the_approval_itself() {
    // The last events of these chains are `approve` and `revoke`.
    let chain = Chain::of("16-revocation-queued");
    let mut approving = chain.clone();
    approving.events.truncate(2);
    for chain in [approving, chain] {
        assert_eq!(chain.refusal(), None);
        for absent in [None, Some(&Value::Null)] {
            assert_eq!(
                chain.refusal_given(absent),
                Some("lifecycle_approval_missing")
            );
        }
    }
}

#[test]
fn a_transition_from_approval_must_bind_the_approval_given() {
    let mut chain = Chain::of("16-revocation-queued");
    chain.events.truncate(2);
    assert_eq!(chain.refusal(), None);
    for (name, value) in [
        ("approval_id", json!("approval:other")),
        ("approval_digest", other_digest()),
        ("approval_digest", Value::Null),
        ("request_digest", other_digest()),
        ("decision_digest", other_digest()),
    ] {
        let chain = chain.with_last(|event| event[name] = value);
        assert_eq!(
            chain.refusal(),
            Some("lifecycle_approval_mismatch"),
            "{name}"
        );
    }

    // Another valid approval of the same operation is not the one bound.
    let other = altered(&chain.approval, Domain::Approval, |approval| {
        approval["nonce"] = json!("approval-nonce:other");
    });
    assert_eq!(
        chain.refusal_given(Some(&other)),
        Some("lifecycle_approval_mismatch")
    );
}

#[test]
fn an_event_before_approval_cannot_claim_an_approval_digest() {
    let revoked = Chain::of("11-requested-revoked");
    let mut requested = revoked.clone();
    requested.events.truncate(1);
    for chain in [requested, revoked] {
        assert_eq!(chain.refusal(), None);
        // Even the right digest is a claim that approval already happened.
        let claimed = digest(&chain.approval, Domain::Approval);
        let chain = chain.with_last(|event| event["approval_digest"] = json!(claimed));
        assert_eq!(chain.refusal(), Some("lifecycle_approval_premature"));
    }
}

#[test]
fn single_use_consumption_must_match_the_approved_operation() {
    let chain = Chain::of("10-single-use-approval-consumed");
    assert_eq!(chain.refusal(), None);
    for (name, value) in [
        ("request_digest", other_digest()),
        ("decision_digest", other_digest()),
        ("occurrence_id", json!("occ:other")),
        ("run_id", json!("run:other")),
        ("attempt", json!(2)),
        ("fence_generation", json!(5)),
    ] {
        let chain = chain.with_last(|event| event["consumption"][name] = value);
        assert_eq!(
            chain.refusal(),
            Some("approval_consumption_mismatch"),
            "{name}"
        );
    }
}

#[test]
fn a_rejection_or_expiry_must_identify_the_occurrence_it_stops() {
    for (name, other, refusal) in [
        (
            "11-requested-rejected",
            "expired_no_launch",
            "rejection_occurrence_missing",
        ),
        (
            "11-requested-expired",
            "rejected_no_launch",
            "expiration_occurrence_missing",
        ),
    ] {
        let chain = Chain::of(name);
        assert_eq!(chain.refusal(), None, "{name}");
        let unnamed = chain.with_last(|event| event["occurrence_disposition"] = Value::Null);
        assert_eq!(unnamed.refusal(), Some(refusal), "{name}: none");
        // The other kind's disposition does not stand in for this one.
        let swapped = chain.with_last(|event| {
            event["occurrence_disposition"]["disposition"] = json!(other);
        });
        assert_eq!(swapped.refusal(), Some(refusal), "{name}: {other}");
    }
}

#[test]
fn only_a_rejection_or_expiry_carries_a_no_launch_occurrence() {
    let disposition =
        Chain::of("11-requested-rejected").events[1]["occurrence_disposition"].clone();
    // The last events are `revoke` and `consume`.
    for name in ["11-requested-revoked", "10-single-use-approval-consumed"] {
        let chain = Chain::of(name);
        assert_eq!(chain.refusal(), None, "{name}");
        let chain = chain.with_last(|event| {
            event["occurrence_disposition"] = disposition.clone();
        });
        assert_eq!(
            chain.refusal(),
            Some("lifecycle_occurrence_disposition_unexpected"),
            "{name}"
        );
    }
}

#[test]
fn a_revocation_before_launch_must_cancel_the_launch() {
    for phase in ["not_started", "queued", "dispatching"] {
        let chain = Chain::of("16-revocation-queued")
            .with_last(|event| event["execution_phase"] = json!(phase));
        assert_eq!(chain.refusal(), None, "{phase}");
        for disposition in [
            "not_applicable",
            "launch_authorized",
            "request_cooperative_cancel",
            "external_effects_not_rolled_back",
        ] {
            let chain = chain.with_last(|event| event["dispatch_disposition"] = json!(disposition));
            assert_eq!(
                chain.refusal(),
                Some("revocation_disposition_invalid"),
                "{phase}: {disposition}"
            );
        }
    }
}

#[test]
fn a_revocation_without_a_pending_or_running_launch_has_one_disposition() {
    let chain = Chain::of("11-requested-revoked");
    for (phase, allowed) in [
        ("completed", "external_effects_not_rolled_back"),
        ("not_applicable", "not_applicable"),
    ] {
        for disposition in [
            "not_applicable",
            "launch_authorized",
            "cancel_before_launch",
            "request_cooperative_cancel",
            "external_effects_not_rolled_back",
            "no_launch_rejected",
            "no_launch_expired",
        ] {
            let revoked = chain.with_last(|event| {
                event["execution_phase"] = json!(phase);
                event["dispatch_disposition"] = json!(disposition);
            });
            let expected = (disposition != allowed).then_some("revocation_disposition_invalid");
            assert_eq!(revoked.refusal(), expected, "{phase} {disposition}");
        }
    }
}

#[test]
fn ending_a_request_before_approval_must_name_that_requests_run() {
    for name in ENDED_BEFORE_APPROVAL {
        let chain = Chain::of(name);
        assert_eq!(chain.refusal_given(None), None, "{name}");
        for field in ["occurrence_id", "run_id"] {
            let other =
                chain.with_last(|event| event["occurrence_disposition"][field] = json!("other:1"));
            assert_eq!(
                other.refusal_given(None),
                Some("lifecycle_occurrence_mismatch"),
                "{name} {field}"
            );
        }
    }
}

#[test]
fn no_approval_replaces_the_request_that_is_ended_before_approval() {
    let recurring = vector("10-recurring-approval-reuses-bounded-authority")["approval"].clone();
    for name in ENDED_BEFORE_APPROVAL {
        let chain = Chain::of(name);
        let refusals = |chain: &Chain, approval: &Value| {
            [None, Some(Value::Null), chain.request.clone()].map(|request| {
                let chain = Chain {
                    request,
                    ..chain.clone()
                };
                chain.refusal_given(Some(approval))
            })
        };
        let missing = Some("lifecycle_request_missing");

        let mut recurring = recurring.clone();
        recurring["request_digest"] = chain.approval["request_digest"].clone();
        for approval in [&Value::Null, &chain.approval, &recurring] {
            assert_eq!(
                refusals(&chain, approval),
                [missing, missing, None],
                "{name}"
            );
        }

        // An approval can agree with the event about a run that the request
        // does not name, whether nobody signed it or the approver did.
        let forged = chain.with_last(|event| {
            event["occurrence_disposition"]["run_id"] = json!("run:forged");
        });
        let signed = altered(&chain.approval, Domain::Approval, |approval| {
            approval["run_id"] = json!("run:forged");
        });
        let unsigned = json!({
            "use": {"kind": "single_use"},
            "request_digest": chain.approval["request_digest"],
            "occurrence_id": chain.approval["occurrence_id"],
            "run_id": "run:forged",
        });
        for approval in [&signed, &unsigned] {
            assert_eq!(
                refusals(&forged, approval),
                [missing, missing, Some("lifecycle_occurrence_mismatch")],
                "{name}"
            );
        }
    }
}

#[test]
fn a_request_that_is_given_must_be_the_one_every_event_binds() {
    for name in [
        "10-single-use-approval-consumed",
        "11-requested-rejected",
        "11-requested-revoked",
        "16-revocation-queued",
    ] {
        let mut chain = Chain::of(name);
        let request = vector("11-requested-rejected")["request"].clone();
        let mut other = request.clone();
        other["execution"]["attempt"] = json!(2);
        while !chain.events.is_empty() {
            chain.request = Some(request.clone());
            assert_eq!(chain.refusal(), None, "{name}");
            for wrong in [
                other.clone(),
                json!({"hello": 1}),
                json!([]),
                json!("request"),
                json!(0),
                json!(false),
            ] {
                let refusal = code(apply_lifecycle_event_for_request(
                    chain.head().as_ref(),
                    chain.events.last().unwrap(),
                    Some(&chain.approval),
                    Some(&wrong),
                    &keyring(),
                    &Ring,
                ));
                assert_eq!(
                    refusal,
                    Some("lifecycle_request_mismatch"),
                    "{name}: {} events, {wrong}",
                    chain.events.len()
                );
            }
            chain.events.pop();
        }
    }
}

#[test]
fn the_forms_without_a_request_cannot_end_one_before_approval() {
    for name in ENDED_BEFORE_APPROVAL {
        let chain = Chain::of(name);
        let events = json!(chain.events);
        let approval = Some(&chain.approval);
        let missing = Some("lifecycle_request_missing");
        let (ring, keys) = (&Ring, keyring());
        let head = chain.head();
        let last = &chain.events[1];
        assert_eq!(
            code(apply_lifecycle_event(
                head.as_ref(),
                last,
                approval,
                &keys,
                ring
            )),
            missing
        );
        assert_eq!(
            code(verify_lifecycle_chain(&events, approval, &keys, ring, None)),
            missing
        );
        let verify = |request: Option<&Value>| {
            code(verify_lifecycle_chain_for_request(
                &events, approval, request, &keys, ring, None,
            ))
        };
        assert_eq!(verify(chain.request.as_ref()), None);
        assert_eq!(verify(Some(&json!({}))), Some("lifecycle_request_mismatch"));
    }
}

#[test]
fn an_approved_single_use_approval_names_the_run_its_expiry_ends() {
    let revoked = Chain::of("16-revocation-queued");
    let expiry = Chain::of("11-requested-expired").events[1].clone();
    let expired = revoked.with_last(|event| {
        for name in [
            "to_state",
            "event",
            "execution_phase",
            "dispatch_disposition",
            "occurrence_disposition",
        ] {
            event[name] = expiry[name].clone();
        }
    });
    assert_eq!(expired.refusal(), None);
    let other = expired.with_last(|event| {
        event["occurrence_disposition"]["run_id"] = json!("run:other");
    });
    assert_eq!(other.refusal(), Some("lifecycle_occurrence_mismatch"));
}

#[test]
fn a_request_or_approval_has_no_dispatch_disposition() {
    let approving = {
        let mut chain = Chain::of("16-revocation-queued");
        chain.events.truncate(2);
        chain
    };
    let mut requesting = approving.clone();
    requesting.events.truncate(1);
    for chain in [requesting, approving] {
        assert_eq!(chain.refusal(), None);
        for (name, value) in [
            ("execution_phase", "queued"),
            ("dispatch_disposition", "launch_authorized"),
        ] {
            let chain = chain.with_last(|event| event[name] = json!(value));
            assert_eq!(
                chain.refusal(),
                Some("lifecycle_disposition_invalid"),
                "{name}"
            );
        }
    }
}

#[test]
fn a_consumption_must_bind_the_run_it_launches() {
    let chain = Chain::of("10-single-use-approval-consumed");
    assert_eq!(chain.refusal(), None);
    let chain = chain.with_last(|event| event["consumption"] = Value::Null);
    assert_eq!(chain.refusal(), Some("consumption_binding_missing"));
}

#[test]
fn a_consumption_must_authorize_the_launch_it_is_part_of() {
    let chain = Chain::of("10-single-use-approval-consumed");
    assert_eq!(chain.refusal(), None);
    for (name, value) in [
        ("execution_phase", "queued"),
        ("execution_phase", "running"),
        ("dispatch_disposition", "not_applicable"),
        ("dispatch_disposition", "cancel_before_launch"),
    ] {
        let chain = chain.with_last(|event| event[name] = json!(value));
        assert_eq!(
            chain.refusal(),
            Some("consumption_disposition_invalid"),
            "{name}: {value}"
        );
    }
}

#[test]
fn only_a_consumption_binds_a_run() {
    let consumption = Chain::of("10-single-use-approval-consumed").events[2]["consumption"].clone();
    // The last events are `reject`, `expire` and `revoke`.
    for name in [
        "11-requested-rejected",
        "11-requested-expired",
        "16-revocation-dispatching",
    ] {
        let chain = Chain::of(name);
        assert_eq!(chain.refusal(), None, "{name}");
        let chain = chain.with_last(|event| event["consumption"] = consumption.clone());
        assert_eq!(
            chain.refusal(),
            Some("lifecycle_consumption_unexpected"),
            "{name}"
        );
    }
}

/// The keys in the test keyring that are not the Threads authority's.
const OTHER_ROLES: [&str; 3] = [ALICE, OWNER, AUDITOR];

#[test]
fn only_the_threads_authority_signs_a_decision() {
    let decision = resign(
        &vector("10-decision-consumption-replay")["decision"],
        Domain::Decision,
    );
    let consume = |decision: &Value| code(consume_decision(decision, None, &keyring(), &Ring));
    assert_eq!(consume(&decision), None);
    for key_id in OTHER_ROLES {
        let forged = sign_as(&decision, Domain::Decision, key_id);
        assert_eq!(
            consume(&forged),
            Some("integrity_role_mismatch"),
            "{key_id}"
        );
    }
}

#[test]
fn only_the_threads_authority_signs_a_proposal() {
    let proposal = resign(
        &vector("09-proposal-has-no-protected-effect")["proposal"],
        Domain::Proposal,
    );
    let validate = |proposal: &Value| code(validate_proposal(proposal, &keyring(), &Ring));
    assert_eq!(validate(&proposal), None);
    for key_id in OTHER_ROLES {
        let forged = sign_as(&proposal, Domain::Proposal, key_id);
        assert_eq!(
            validate(&forged),
            Some("integrity_role_mismatch"),
            "{key_id}"
        );
    }
}

#[test]
fn only_the_threads_authority_signs_a_lifecycle_event() {
    let mut chain = Chain::of("16-revocation-queued");
    chain.events.truncate(2);
    assert_eq!(chain.refusal(), None);
    // ALICE approved this operation, yet cannot record that it is approved.
    for key_id in OTHER_ROLES {
        let mut forged = chain.clone();
        forged.events[1] = sign_as(&chain.events[1], Domain::ApprovalEvent, key_id);
        assert_eq!(
            forged.refusal(),
            Some("integrity_role_mismatch"),
            "{key_id}"
        );
    }
}
