//! Approval, consumption-snapshot and dispatch refusals that the Rust port
//! enforces but that no conformance vector reaches. Each test starts from
//! artifacts that pass, changes one thing, signs again and expects the exact
//! code.

#[path = "support/automation_authority.rs"]
mod support;

use coven_threads_core::automation_authority::{
    evaluate_authorization, validate_approval, verify_dispatch, Domain,
};
use serde_json::{json, Value};
use support::{altered, code, digest, keyring, resign, sign_as, vector, Ring, BOB, THREADS};

/// A `verify_dispatch` bundle from a vector body, signed by the test keys.
fn bundle(name: &str) -> Value {
    let body = vector(name);
    relink(&json!({
        "request": body["request"],
        "decision": body["decision"],
        "approval": body["approval"],
        "approval_authorization_request": body["approval_authorization_request"],
        "approval_authorization_decision": body["approval_authorization_decision"],
        "lifecycle_events": body["events"],
        "consumption_snapshot": body["consumption_snapshot"],
        "snapshot": body["snapshot"],
    }))
}

/// The decision the profile computes for `request`, signed by Threads.
fn decide(request: &Value, policy: &Value) -> Value {
    let decision = evaluate_authorization(request, policy, &keyring(), &Ring).unwrap();
    sign_as(&decision, Domain::Decision, THREADS)
}

/// `bundle` signed again from the requests up: both decisions are computed
/// again and every digest that binds a changed artifact is replaced, so a
/// change to one artifact is the only thing wrong with the result.
fn relink(bundle: &Value) -> Value {
    let mut bundle = bundle.clone();
    let mut answered = [Value::Null, Value::Null];
    for (request, decision, policy) in [
        ("request", "decision", "policy_snapshot"),
        (
            "approval_authorization_request",
            "approval_authorization_decision",
            "approval_authorization_policy_snapshot",
        ),
    ] {
        if bundle[request].is_null() {
            continue;
        }
        bundle[request] = resign(&bundle[request], Domain::Request);
        bundle[decision] = decide(&bundle[request], &bundle["snapshot"][policy]);
        // A recurring approval answers the grant, any other the dispatch.
        answered = [
            json!(digest(&bundle[request], Domain::Request)),
            json!(digest(&bundle[decision], Domain::Decision)),
        ];
    }
    let [request_digest, decision_digest] = answered;
    let mut approval_digest = Value::Null;
    if !bundle["approval"].is_null() {
        bundle["approval"] = altered(&bundle["approval"], Domain::Approval, |approval| {
            approval["request_digest"] = request_digest.clone();
            approval["decision_digest"] = decision_digest.clone();
        });
        approval_digest = json!(digest(&bundle["approval"], Domain::Approval));
    }
    let mut head = Value::Null;
    for event in bundle["lifecycle_events"].as_array_mut().unwrap() {
        *event = altered(event, Domain::ApprovalEvent, |event| {
            event["request_digest"] = request_digest.clone();
            event["decision_digest"] = decision_digest.clone();
            event["previous_event_digest"] = head.clone();
            if !event["approval_digest"].is_null() {
                event["approval_digest"] = approval_digest.clone();
            }
            if !event["consumption"].is_null() {
                event["consumption"]["request_digest"] = request_digest.clone();
                event["consumption"]["decision_digest"] = decision_digest.clone();
            }
        });
        head = json!(digest(event, Domain::ApprovalEvent));
    }
    let adopted = json!([{
        "request_digest": digest(&bundle["request"], Domain::Request),
        "nonce": bundle["request"]["replay"]["nonce"],
        "adoption_key": bundle["request"]["replay"]["adoption_key"],
    }]);
    bundle["consumption_snapshot"] = altered(
        &bundle["consumption_snapshot"],
        Domain::ConsumptionSnapshot,
        |snapshot| {
            snapshot["request_adoptions"] = adopted;
            for committed in snapshot["approval_heads"].as_array_mut().unwrap() {
                committed["head_event_digest"] = head.clone();
            }
        },
    );
    bundle
}

/// A copy of `bundle` with `change` applied, signed and linked again.
fn relinked(bundle: &Value, change: impl FnOnce(&mut Value)) -> Value {
    let mut copy = bundle.clone();
    change(&mut copy);
    relink(&copy)
}

fn dispatch_refusal(bundle: &Value) -> Option<&'static str> {
    code(verify_dispatch(bundle, &keyring(), &Ring))
}

/// The second occurrence launched under one recurring approval of an R2
/// operation. The first, `occ:daily:0001`, is already consumed.
fn recurring() -> Value {
    bundle("10-recurring-approval-reuses-bounded-authority")
}

/// Alice's valid single-use approval of one R2 operation.
fn approval() -> Value {
    resign(
        &vector("03-human-per-run-principal-dispatch")["approval"],
        Domain::Approval,
    )
}

fn approval_refusal(approval: &Value) -> Option<&'static str> {
    code(validate_approval(approval, &keyring(), &Ring, None))
}

#[test]
fn an_approval_must_expire_after_it_is_issued() {
    let valid = approval();
    assert_eq!(approval_refusal(&valid), None);
    for expires_at in ["2026-09-03T13:05:00Z", "2026-09-03T13:04:59Z"] {
        let approval = altered(&valid, Domain::Approval, |approval| {
            approval["issued_at"] = json!("2026-09-03T13:05:00Z");
            approval["expires_at"] = json!(expires_at);
        });
        assert_eq!(
            approval_refusal(&approval),
            Some("approval_invalid_interval"),
            "issued at 13:05:00, expires at {expires_at}"
        );
    }
}

#[test]
fn an_approval_names_the_principal_and_key_that_signed_it() {
    let valid = approval();
    assert_eq!(approval_refusal(&valid), None);
    // Alice's key still signs both of these.
    let other_principal = altered(&valid, Domain::Approval, |approval| {
        approval["approving_principal"]["id"] = json!("principal:bob");
    });
    assert_eq!(
        approval_refusal(&other_principal),
        Some("approval_principal_mismatch")
    );
    let other_key = altered(&valid, Domain::Approval, |approval| {
        approval["approving_principal"]["key_ref"] = json!(BOB);
    });
    assert_eq!(approval_refusal(&other_key), Some("approval_key_mismatch"));
}

#[test]
fn an_approval_use_is_single_or_a_bounded_recurring_one() {
    let single_use = approval();
    assert_eq!(approval_refusal(&single_use), None);
    let unknown = altered(&single_use, Domain::Approval, |approval| {
        approval["use"]["kind"] = json!("standing");
    });
    assert_eq!(approval_refusal(&unknown), Some("approval_use_unknown"));

    let recurring = recurring()["approval"].clone();
    let with = |field: &str, value: Value| {
        approval_refusal(&altered(&recurring, Domain::Approval, |approval| {
            approval["use"][field] = value;
        }))
    };
    assert_eq!(approval_refusal(&recurring), None);
    assert_eq!(with("max_uses", json!(366)), None);
    assert_eq!(with("max_uses", json!(367)), Some("approval_use_too_broad"));
    assert_eq!(with("occurrence_prefix", json!("occ:dail")), None);
    for prefix in ["occ:dai", "occ:daily:*"] {
        assert_eq!(
            with("occurrence_prefix", json!(prefix)),
            Some("approval_use_too_broad"),
            "prefix {prefix}"
        );
    }
}

#[test]
fn a_recurring_approval_covers_only_occurrences_under_its_prefix() {
    let valid = recurring();
    assert_eq!(dispatch_refusal(&valid), None);
    for (prefix, outside) in [
        ("occ:daily:0001", "the occurrence to launch"),
        ("occ:daily:0002", "the occurrence already consumed"),
    ] {
        let bundle = relinked(&valid, |bundle| {
            bundle["approval"]["use"]["occurrence_prefix"] = json!(prefix);
        });
        assert_eq!(
            dispatch_refusal(&bundle),
            Some("approval_occurrence_out_of_scope"),
            "{outside} is outside {prefix}"
        );
    }
}
