//! Approval, consumption-snapshot and dispatch refusals that the Rust port
//! enforces but that no conformance vector reaches. Each test starts from
//! artifacts that pass, changes one thing, signs again and expects the exact
//! code.

#[path = "support/automation_authority.rs"]
mod support;

use std::collections::HashSet;

use coven_threads_core::automation_authority::{
    canonical_digest, consume_decision, evaluate_authorization, validate_approval, verify_dispatch,
    Domain,
};
use serde_json::{json, Value};
use support::{
    altered, code, digest, keyring, resign, sign_as, vector, Ring, ALICE, AUDITOR, BOB, OWNER,
    THREADS,
};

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

#[test]
fn a_dispatch_checks_a_rejection_against_the_request_the_approval_answers() {
    // A recurring approval answers the grant request, and a single-use one the
    // dispatch's own. The invalid state shows that the whole chain was accepted.
    for (bundle, answered) in [
        (recurring(), "approval_authorization_request"),
        (per_run(&recurring()), "request"),
    ] {
        assert_eq!(dispatch_refusal(&bundle), None, "{answered}");
        let execution = bundle[answered]["execution"].clone();
        let rejected = |run_id: &Value| {
            relinked(&bundle, |bundle| {
                let mut reject = vector("11-requested-rejected")["events"][1].clone();
                reject["approval_id"] = bundle["approval"]["approval_id"].clone();
                reject["occurrence_disposition"]["occurrence_id"] =
                    execution["occurrence_id"].clone();
                reject["occurrence_disposition"]["run_id"] = run_id.clone();
                let request = bundle["lifecycle_events"][0].clone();
                bundle["lifecycle_events"] = json!([request, reject]);
                bundle["consumption_snapshot"]["approval_heads"][0]["usage_count"] = json!(0);
            })
        };
        assert_eq!(
            dispatch_refusal(&rejected(&execution["run_id"])),
            Some("approval_state_invalid"),
            "{answered}"
        );
        assert_eq!(
            dispatch_refusal(&rejected(&json!("run:other"))),
            Some("lifecycle_occurrence_mismatch"),
            "{answered}"
        );
    }
}

#[test]
fn a_recurring_approval_names_no_single_run() {
    let valid = recurring()["approval"].clone();
    assert_eq!(approval_refusal(&valid), None);
    for (field, value) in [
        ("occurrence_id", json!("occ:daily:0002")),
        ("run_id", json!("run:daily:0002")),
        ("attempt", json!(1)),
        ("fence_generation", json!(4)),
    ] {
        let approval = altered(&valid, Domain::Approval, |approval| {
            approval[field] = value;
        });
        assert_eq!(
            approval_refusal(&approval),
            Some("approval_recurring_shape_invalid"),
            "{field} is set"
        );
    }
}

/// `bundle`, whose approval is recurring, with a single-use one instead.
fn per_run(bundle: &Value) -> Value {
    relinked(bundle, |bundle| {
        bundle["approval"]["use"] = json!({"kind": "single_use"});
        for field in ["occurrence_id", "run_id", "attempt", "fence_generation"] {
            bundle["approval"][field] = bundle["request"]["execution"][field].clone();
        }
        bundle["approval_authorization_request"] = Value::Null;
        bundle["approval_authorization_decision"] = Value::Null;
        bundle["snapshot"]["approval_authorization_policy_snapshot"] = Value::Null;
        // Keep `request` and `approve`, and drop the consumption.
        bundle["lifecycle_events"]
            .as_array_mut()
            .unwrap()
            .truncate(2);
        bundle["consumption_snapshot"]["approval_heads"][0]["usage_count"] = json!(0);
    })
}

/// `recurring`, for the operation that `request` asks for.
fn recurring_for(request: &Value, approver: &str, key_id: &str) -> Value {
    relinked(&recurring(), |bundle| {
        let runtime = &request["context"]["runtime"]["capabilities"];
        for name in ["request", "approval_authorization_request"] {
            for field in ["action", "requested_capabilities", "scopes", "conditions"] {
                bundle[name][field] = request[field].clone();
            }
            bundle[name]["context"]["runtime"]["capabilities"] = runtime.clone();
        }
        for policy in ["policy_snapshot", "approval_authorization_policy_snapshot"] {
            bundle["snapshot"][policy]["protected_owner_approval"] = json!(true);
        }
        bundle["snapshot"]["runtime_capabilities"] = runtime.clone();
        let approval = &mut bundle["approval"];
        approval["capabilities"] = request["requested_capabilities"].clone();
        approval["scopes"] = request["scopes"].clone();
        approval["runtime_capabilities"] = runtime.clone();
        approval["approving_principal"] = json!({"id": approver, "key_ref": key_id});
        approval["integrity"]["key_id"] = json!(key_id);
    })
}

#[test]
fn a_recurring_approval_needs_an_r2_decision_that_allows_it() {
    let valid = recurring();
    assert_eq!(dispatch_refusal(&valid), None);
    // The grant still allows recurring use. This run's own decision does not.
    let not_allowed = relinked(&valid, |bundle| {
        bundle["snapshot"]["policy_snapshot"]["recurring_approval_allowed"] = json!(false);
    });
    assert_eq!(
        dispatch_refusal(&not_allowed),
        Some("approval_recurring_not_allowed")
    );

    // R3 and R4 stay per-run even under a policy that allows recurring use.
    let mut publish = vector("04-r3-publication-proposal-only")["request"].clone();
    publish["action"]["proposal_safe"] = json!(false);
    let identity = vector("05-r4-without-owner-reject")["request"].clone();
    for (risk, request, approver, key_id) in [
        ("R3", publish, "principal:alice", ALICE),
        ("R4", identity, "principal:owner", OWNER),
    ] {
        assert_eq!(request["action"]["risk_class"], risk);
        let bundle = recurring_for(&request, approver, key_id);
        assert_eq!(dispatch_refusal(&per_run(&bundle)), None, "{risk} per run");
        assert_eq!(
            dispatch_refusal(&bundle),
            Some("approval_recurring_not_allowed"),
            "{risk} recurring"
        );
    }
}

#[test]
fn a_recurring_approval_is_bound_to_the_grant_that_allowed_it() {
    const REQUEST: &str = "approval_authorization_request";
    const DECISION: &str = "approval_authorization_decision";
    const POLICY: &str = "approval_authorization_policy_snapshot";
    const MISMATCH: Option<&str> = Some("approval_recurring_authorization_mismatch");
    let valid = recurring();
    assert_eq!(dispatch_refusal(&valid), None);

    let grant_forbids_recurring = relinked(&valid, |bundle| {
        bundle["snapshot"][POLICY]["recurring_approval_allowed"] = json!(false);
    });
    assert_eq!(dispatch_refusal(&grant_forbids_recurring), MISMATCH);

    // Another grant for the same operation, which the approval does not name.
    let mut other_grant = valid.clone();
    other_grant[REQUEST] = altered(&valid[REQUEST], Domain::Request, |request| {
        request["principal"]["authorization_proof_ref"] = json!("proof:another-grant");
    });
    other_grant[DECISION] = decide(&other_grant[REQUEST], &valid["snapshot"][POLICY]);
    assert_eq!(dispatch_refusal(&other_grant), MISMATCH);

    let other_digest = json!(format!("sha256:{}", "7".repeat(64)));
    for (field, value) in [
        ("/familiar/id", json!("familiar:other")),
        ("/familiar/embodiment_digest", other_digest.clone()),
        ("/automation/id", json!("automation:other")),
        ("/automation/definition_revision", json!(8)),
        ("/automation/definition_digest", other_digest.clone()),
        ("/action/digest", other_digest.clone()),
        ("/context/project_id", json!("project:other")),
        ("/context/workspace_id", json!("workspace:other")),
        ("/context/runtime/id", json!("runtime:other")),
        ("/context/runtime/descriptor_digest", other_digest),
    ] {
        let other = relinked(&valid, |bundle| {
            let bound = bundle[REQUEST].pointer_mut(field).unwrap();
            assert_ne!(*bound, value, "{field} must change");
            *bound = value;
        });
        assert_eq!(dispatch_refusal(&other), MISMATCH, "{field}");
    }
    let other_principal = relinked(&valid, |bundle| {
        bundle[REQUEST]["principal"]["id"] = json!("principal:bob");
        bundle[REQUEST]["integrity"]["key_id"] = json!(BOB);
    });
    assert_eq!(dispatch_refusal(&other_principal), MISMATCH);

    let other_scope = relinked(&valid, |bundle| {
        bundle[REQUEST]["scopes"][0]["path"] = json!("state/schema-v3.sqlite");
    });
    assert_eq!(dispatch_refusal(&other_scope), MISMATCH);
}

#[test]
fn a_single_use_approval_carries_no_recurring_grant() {
    let valid = bundle("03-human-per-run-principal-dispatch");
    assert_eq!(dispatch_refusal(&valid), None);
    let grant = recurring();
    let mut with_request = valid.clone();
    with_request["approval_authorization_request"] =
        grant["approval_authorization_request"].clone();
    let mut with_decision = valid.clone();
    with_decision["approval_authorization_decision"] =
        grant["approval_authorization_decision"].clone();
    let mut with_policy = valid.clone();
    with_policy["snapshot"]["approval_authorization_policy_snapshot"] =
        grant["snapshot"]["approval_authorization_policy_snapshot"].clone();
    for bundle in [with_request, with_decision, with_policy] {
        assert_eq!(
            dispatch_refusal(&bundle),
            Some("approval_recurring_authorization_unexpected")
        );
    }
}

/// An R1 operation that a recurring policy grant permits without approval.
/// The vector lacks only the adoption record, which `relink` writes.
fn permit() -> Value {
    bundle("10-dispatch-requires-request-adoption")
}

#[test]
fn a_dispatch_carries_an_approval_exactly_when_its_decision_requires_one() {
    let approved = bundle("03-human-per-run-principal-dispatch");
    assert_eq!(dispatch_refusal(&approved), None);
    let mut unapproved = approved.clone();
    unapproved["approval"] = Value::Null;
    assert_eq!(dispatch_refusal(&unapproved), Some("approval_required"));

    let permitted = permit();
    assert_eq!(dispatch_refusal(&permitted), None);
    let source = recurring();
    for field in [
        "approval",
        "approval_authorization_request",
        "approval_authorization_decision",
        "lifecycle_events",
    ] {
        let mut bundle = permitted.clone();
        bundle[field] = source[field].clone();
        assert_eq!(
            dispatch_refusal(&bundle),
            Some("approval_unexpected"),
            "a permit with {field}"
        );
    }
    let mut with_policy = permitted.clone();
    with_policy["snapshot"]["approval_authorization_policy_snapshot"] =
        source["snapshot"]["approval_authorization_policy_snapshot"].clone();
    assert_eq!(dispatch_refusal(&with_policy), Some("approval_unexpected"));
}

#[test]
fn an_approval_holds_only_under_the_policy_and_manifest_it_names() {
    let valid = bundle("03-human-per-run-principal-dispatch");
    assert_eq!(dispatch_refusal(&valid), None);
    let other_digest = format!("sha256:{}", "7".repeat(64));
    for (field, value) in [
        ("policy", "policy:2026-09-02"),
        ("policy_digest", &other_digest),
        ("manifest", "manifest:0"),
        ("manifest_digest", &other_digest),
    ] {
        let bundle = relinked(&valid, |bundle| {
            bundle["approval"]["versions"][field] = json!(value);
        });
        assert_eq!(
            dispatch_refusal(&bundle),
            Some("approval_policy_changed"),
            "{field}"
        );
    }
}

#[test]
fn a_dispatch_is_refused_when_its_target_has_drifted_since_the_request() {
    let valid = permit();
    assert_eq!(dispatch_refusal(&valid), None);
    let other_digest = json!(format!("sha256:{}", "7".repeat(64)));
    for (field, value, refusal) in [
        (
            "familiar_embodiment_digest",
            other_digest.clone(),
            "dispatch_familiar_changed",
        ),
        (
            "automation_id",
            json!("automation:weekly-report"),
            "dispatch_automation_mismatch",
        ),
        (
            "definition_revision",
            json!(8),
            "dispatch_definition_changed",
        ),
        (
            "definition_digest",
            other_digest,
            "dispatch_definition_changed",
        ),
        (
            "occurrence_id",
            json!("occ:2026-09-04"),
            "dispatch_occurrence_mismatch",
        ),
        ("run_id", json!("run:02"), "dispatch_run_mismatch"),
        ("attempt", json!(2), "dispatch_attempt_mismatch"),
    ] {
        let mut bundle = valid.clone();
        assert_ne!(bundle["snapshot"][field], value);
        bundle["snapshot"][field] = value;
        assert_eq!(dispatch_refusal(&bundle), Some(refusal), "{field}");
    }
}

#[test]
fn a_rejected_or_proposal_only_decision_neither_dispatches_nor_is_consumed() {
    let consumption_refusal = |bundle: &Value| {
        code(consume_decision(
            &bundle["decision"],
            None,
            &keyring(),
            &Ring,
        ))
    };
    for (proposal_safe, outcome, refusal) in [
        (true, "degrade_to_proposal", "proposal_dispatch_forbidden"),
        (false, "reject", "dispatch_rejected"),
    ] {
        let permitted = relinked(&permit(), |bundle| {
            bundle["request"]["action"]["proposal_safe"] = json!(proposal_safe);
        });
        assert_eq!(permitted["decision"]["outcome"], "permit");
        assert_eq!(dispatch_refusal(&permitted), None);
        assert_eq!(consumption_refusal(&permitted), None);

        // The same request, once the policy no longer grants it.
        let ungranted = relinked(&permitted, |bundle| {
            bundle["snapshot"]["policy_snapshot"]["recurring_grants"] = json!([]);
        });
        assert_eq!(ungranted["decision"]["outcome"], outcome);
        assert_eq!(dispatch_refusal(&ungranted), Some(refusal));
        assert_eq!(
            consumption_refusal(&ungranted),
            Some("decision_not_consumable"),
            "{outcome}"
        );
    }
}

#[test]
fn a_consumption_snapshot_is_unambiguous_current_and_signed_by_threads() {
    let valid = recurring();
    let with = |change: &dyn Fn(&mut Value)| {
        let mut bundle = valid.clone();
        bundle["consumption_snapshot"] = altered(
            &valid["consumption_snapshot"],
            Domain::ConsumptionSnapshot,
            change,
        );
        dispatch_refusal(&bundle)
    };
    assert_eq!(with(&|_| ()), None);

    let repeat = |snapshot: &mut Value, list: &str| {
        let entries = snapshot[list].as_array_mut().unwrap();
        entries.push(entries[0].clone());
    };
    assert_eq!(
        with(&|snapshot| repeat(snapshot, "request_adoptions")),
        Some("consumption_snapshot_duplicate")
    );
    // Two heads for one approval are ambiguous even when they disagree.
    assert_eq!(
        with(&|snapshot| {
            repeat(snapshot, "approval_heads");
            snapshot["approval_heads"][1]["usage_count"] = json!(0);
        }),
        Some("consumption_snapshot_duplicate")
    );

    // The dispatch happens at 13:06:00.
    let recorded_at = |time: &str| with(&|snapshot| snapshot["recorded_at"] = json!(time));
    assert_eq!(recorded_at("2026-09-03T13:06:00Z"), None);
    assert_eq!(
        recorded_at("2026-09-03T13:06:01Z"),
        Some("consumption_snapshot_from_future")
    );

    for key_id in [ALICE, OWNER, AUDITOR] {
        let mut bundle = valid.clone();
        bundle["consumption_snapshot"] = sign_as(
            &valid["consumption_snapshot"],
            Domain::ConsumptionSnapshot,
            key_id,
        );
        assert_eq!(
            dispatch_refusal(&bundle),
            Some("integrity_role_mismatch"),
            "signed by {key_id}"
        );
    }
}

#[test]
fn a_dispatch_binding_commits_to_the_request_decision_and_exact_snapshot() {
    let valid = permit();
    // Every one of these still dispatches.
    let bundles = [
        ("unchanged", valid.clone()),
        (
            "another dispatch time",
            relinked(&valid, |bundle| {
                bundle["snapshot"]["now"] = json!("2026-09-03T13:06:01Z");
            }),
        ),
        (
            "another consumption revision",
            relinked(&valid, |bundle| {
                bundle["snapshot"]["consumption_revision"] = json!(8);
                bundle["consumption_snapshot"]["store_revision"] = json!(8);
            }),
        ),
        (
            "another use count, and the same decision",
            relinked(&valid, |bundle| {
                bundle["snapshot"]["policy_snapshot"]["recurring_grants"][0]["uses"] = json!(2);
            }),
        ),
        (
            "another decision on the same request",
            relinked(&valid, |bundle| {
                bundle["snapshot"]["policy_snapshot"]["now"] = json!("2026-09-03T13:04:59Z");
            }),
        ),
        (
            "another request under the same snapshot",
            relinked(&valid, |bundle| {
                bundle["request"]["principal"]["authorization_proof_ref"] = json!("proof:another");
            }),
        ),
    ];
    let mut seen = HashSet::new();
    for (change, bundle) in &bundles {
        let binding = verify_dispatch(bundle, &keyring(), &Ring)
            .unwrap()
            .dispatch_binding_digest;
        // The snapshot repeats much of the request and fixes the decision, so
        // only the exact preimage shows that each of the three is bound.
        let expected = canonical_digest(
            &json!({
                "request_digest": digest(&bundle["request"], Domain::Request),
                "decision_digest": digest(&bundle["decision"], Domain::Decision),
                "snapshot": bundle["snapshot"],
            }),
            "opencoven:automation-dispatch-binding:v1",
        )
        .unwrap();
        assert_eq!(binding, format!("sha256:{expected}"), "{change}");
        assert!(seen.insert(binding), "{change} kept an earlier binding");
    }
}

#[test]
fn a_dispatch_is_refused_from_the_instant_its_request_expires() {
    let valid = permit();
    assert_eq!(
        valid["request"]["replay"]["expires_at"],
        "2026-09-03T14:00:00Z"
    );
    for (now, refusal) in [
        ("2026-09-03T13:59:59Z", None),
        ("2026-09-03T14:00:00Z", Some("request_expired")),
    ] {
        let mut bundle = valid.clone();
        bundle["snapshot"]["now"] = json!(now);
        assert_eq!(dispatch_refusal(&bundle), refusal, "at {now}");
    }
}
