//! Request, decision and proposal refusals that the Rust port enforces but
//! that no conformance vector reaches. Each test starts from an artifact that
//! passes, changes one thing, signs again and expects the exact code.

#[path = "support/automation_authority.rs"]
mod support;

use coven_threads_core::automation_authority::{
    adopt_authorization_request, validate_authorization_request, Domain,
};
use serde_json::{json, Value};
use support::{altered, code, keyring, resign, vector, Ring};

/// A valid R1 request that writes one file.
fn request() -> Value {
    resign(
        &vector("02-r1-narrow-recurring-permit")["request"],
        Domain::Request,
    )
}

fn refusal(request: &Value) -> Option<&'static str> {
    code(validate_authorization_request(request, &keyring(), &Ring))
}

#[test]
fn a_request_must_expire_after_it_is_issued() {
    let valid = request();
    assert_eq!(refusal(&valid), None);
    for expires_at in ["2026-09-03T13:00:00Z", "2026-09-03T12:59:59Z"] {
        let request = altered(&valid, Domain::Request, |request| {
            request["replay"]["expires_at"] = json!(expires_at);
        });
        assert_eq!(
            refusal(&request),
            Some("request_invalid_interval"),
            "issued at 13:00:00, expires at {expires_at}"
        );
    }
}

#[test]
fn an_expired_request_is_not_adoptable() {
    let request = request();
    let adopt = |now: &str| {
        code(adopt_authorization_request(
            &request,
            None,
            &keyring(),
            &Ring,
            Some(&json!(now)),
        ))
    };
    assert_eq!(adopt("2026-09-03T13:59:59Z"), None);
    // The expiry instant itself is already too late.
    assert_eq!(adopt("2026-09-03T14:00:00Z"), Some("request_expired"));
}

#[test]
fn the_declared_risk_covers_every_requested_capability() {
    let with = |capabilities: Value| {
        altered(&request(), Domain::Request, |request| {
            request["requested_capabilities"] = capabilities;
        })
    };
    assert_eq!(
        refusal(&with(json!(["analysis.read", "artifact.write"]))),
        None
    );
    // `state.mutate` has an R2 floor; the request and its action are R1.
    assert_eq!(
        refusal(&with(json!(["artifact.write", "state.mutate"]))),
        Some("capability_risk_underclassified")
    );
}

fn with_scopes(scopes: Value) -> Value {
    altered(&request(), Domain::Request, |request| {
        request["scopes"] = scopes;
    })
}

fn file_scope(root: &str, path: &str, recursive: bool) -> Value {
    json!({
        "kind": "filesystem",
        "root": root,
        "path": path,
        "access": "write",
        "recursive": recursive,
    })
}

#[test]
fn unknown_and_repeated_scopes_are_refused() {
    let first = file_scope("workspace", "reports/a.md", false);
    let second = file_scope("workspace", "reports/b.md", false);
    assert_eq!(refusal(&with_scopes(json!([first, second]))), None);
    assert_eq!(
        refusal(&with_scopes(json!([first, second, first]))),
        Some("scope_duplicate")
    );
    assert_eq!(
        refusal(&with_scopes(
            json!([first, {"kind": "database", "name": "reports"}])
        )),
        Some("scope_kind_unknown")
    );
}

#[test]
fn filesystem_scopes_stay_inside_their_root() {
    let refusal_of = |root: &str, path: &str, recursive: bool| {
        refusal(&with_scopes(json!([file_scope(root, path, recursive)])))
    };
    for root in ["project", "workspace"] {
        assert_eq!(refusal_of(root, "reports/daily.md", false), None);
    }
    assert_eq!(
        refusal_of("home", "reports/daily.md", false),
        Some("schema_enum")
    );
    for path in [
        "/etc/passwd",
        "\\etc\\passwd",
        "../other/file.md",
        "reports/../../file.md",
        ".",
    ] {
        assert_eq!(
            refusal_of("workspace", path, false),
            Some("scope_too_broad"),
            "{path}"
        );
    }
    // A recursive grant names at least two levels; one level is fine alone.
    assert_eq!(refusal_of("workspace", "reports/2026", true), None);
    assert_eq!(refusal_of("workspace", "reports", false), None);
    for path in ["reports", "reports/"] {
        assert_eq!(
            refusal_of("workspace", path, true),
            Some("scope_too_broad"),
            "recursive {path}"
        );
    }
}

#[test]
fn network_scopes_need_https_a_real_port_a_narrow_path_and_listed_methods() {
    let valid = resign(
        &vector("04-r3-publication-proposal-only")["request"],
        Domain::Request,
    );
    assert_eq!(refusal(&valid), None);
    let with = |field: &str, value: Value| {
        refusal(&altered(&valid, Domain::Request, |request| {
            request["scopes"][0][field] = value;
        }))
    };
    assert_eq!(with("port", json!(65_535)), None);
    assert_eq!(with("methods", json!(["GET", "POST", "PUT"])), None);

    for scheme in ["http", "HTTPS", "ftp"] {
        assert_eq!(
            with("scheme", json!(scheme)),
            Some("scope_insecure_network"),
            "{scheme}"
        );
    }
    for port in [0, 65_536] {
        assert_eq!(with("port", json!(port)), Some("schema_integer"), "{port}");
    }
    for prefix in ["/", "v1/releases"] {
        assert_eq!(
            with("path_prefix", json!(prefix)),
            Some("scope_too_broad"),
            "{prefix}"
        );
    }
    for method in ["DELETE", "*", "post"] {
        assert_eq!(
            with("methods", json!(["GET", method])),
            Some("schema_enum"),
            "{method}"
        );
    }
}

#[test]
fn a_request_needs_a_known_key_and_algorithm() {
    let valid = request();
    assert_eq!(refusal(&valid), None);
    // `integrity` is outside the signed digest, so both edits leave the
    // signature itself valid for Alice's key.
    let with = |field: &str, value: &str| {
        let mut request = valid.clone();
        request["integrity"][field] = json!(value);
        refusal(&request)
    };
    assert_eq!(
        with("key_id", "key:principal:mallory"),
        Some("integrity_key_unknown")
    );
    for algorithm in ["none", "ES256", "Ed25519"] {
        assert_eq!(
            with("alg", algorithm),
            Some("integrity_algorithm_unknown"),
            "{algorithm}"
        );
    }
}

#[test]
fn malformed_fields_are_refused_under_a_valid_signature() {
    let valid = request();
    assert_eq!(refusal(&valid), None);
    let with = |change: &dyn Fn(&mut Value)| {
        refusal(&altered(&valid, Domain::Request, |request| change(request)))
    };
    assert_eq!(
        with(&|request| {
            request["familiar"]
                .as_object_mut()
                .unwrap()
                .remove("embodiment_digest");
        }),
        Some("schema_required")
    );
    for digest in ["33".repeat(32), format!("sha256:{}", "AB".repeat(32))] {
        assert_eq!(
            with(&|request| request["action"]["digest"] = json!(digest)),
            Some("schema_digest"),
            "{digest}"
        );
    }
    for attempt in [json!(0), json!(-1), json!(1.5), json!("1")] {
        assert_eq!(
            with(&|request| request["execution"]["attempt"] = attempt.clone()),
            Some("schema_integer"),
            "{attempt}"
        );
    }
    assert_eq!(
        with(&|request| request["data"]["sensitivity"] = json!("secret")),
        Some("schema_enum")
    );
    assert_eq!(
        with(&|request| {
            request["requested_capabilities"] = json!(["artifact.write", "artifact.write"]);
        }),
        Some("schema_duplicate_item")
    );
}

fn evaluate(request: &Value, policy: &Value) -> Result<Value, &'static str> {
    coven_threads_core::automation_authority::evaluate_authorization(
        request,
        policy,
        &keyring(),
        &Ring,
    )
    .map_err(|error| error.code.as_str())
}

#[test]
fn an_expired_request_is_not_evaluated() {
    let request = request();
    let mut policy = vector("02-r1-narrow-recurring-permit")["policy"].clone();
    policy["now"] = json!("2026-09-03T13:59:59Z");
    assert_eq!(evaluate(&request, &policy).unwrap()["outcome"], "permit");
    policy["now"] = json!("2026-09-03T14:00:00Z");
    assert_eq!(evaluate(&request, &policy), Err("request_expired"));
}

#[test]
fn a_recurring_grant_permits_only_what_it_was_issued_for() {
    let request = request();
    let policy = vector("02-r1-narrow-recurring-permit")["policy"].clone();
    let permitted = evaluate(&request, &policy).unwrap();
    assert_eq!(permitted["outcome"], "permit");
    assert_eq!(permitted["granted_capabilities"], json!(["artifact.write"]));

    let other_scope = file_scope("workspace", "reports/other.md", false);
    for (field, value) in [
        ("principal_id", json!("principal:bob")),
        ("familiar_id", json!("familiar:other")),
        ("automation_id", json!("automation:other")),
        (
            "definition_digest",
            json!(format!("sha256:{}", "9".repeat(64))),
        ),
        ("action_type", json!("analysis.read")),
        ("risk_classes", json!(["R0"])),
        // Evaluation happens at 13:05:00; a grant ends at its expiry instant.
        ("expires_at", json!("2026-09-03T13:05:00Z")),
        ("uses", json!(31)),
        ("scopes", json!([other_scope])),
    ] {
        let mut policy = policy.clone();
        policy["recurring_grants"][0][field] = value;
        let decision = evaluate(&request, &policy).unwrap();
        assert_eq!(decision["outcome"], "degrade_to_proposal", "{field}");
        assert_eq!(
            decision["reason_codes"],
            json!(["no_matching_authority"]),
            "{field}"
        );
        assert_eq!(decision["scopes"], json!([]), "{field}");
        assert_eq!(decision["granted_capabilities"], json!([]), "{field}");
    }
}

#[test]
fn only_a_decision_that_can_lead_to_a_launch_lists_granted_capabilities() {
    let base = vector("02-r1-narrow-recurring-permit");
    let mut elsewhere = base["policy"].clone();
    elsewhere["recurring_grants"][0]["scopes"] =
        json!([file_scope("workspace", "reports/other.md", false)]);
    let denied = json!([{
        "capability": "artifact.write",
        "reason_code": "capability_not_granted",
    }]);
    for (proposal_safe, outcome) in [(true, "degrade_to_proposal"), (false, "reject")] {
        let request = altered(&base["request"], Domain::Request, |request| {
            request["action"]["proposal_safe"] = json!(proposal_safe);
        });
        let decision = evaluate(&request, &elsewhere).unwrap();
        assert_eq!(decision["outcome"], outcome);
        assert_eq!(decision["granted_capabilities"], json!([]), "{outcome}");
        assert_eq!(decision["denied_capabilities"], denied, "{outcome}");
    }

    // An approval can still launch this one, so it keeps what its grant covers.
    let imported = altered(&base["request"], Domain::Request, |request| {
        request["conditions"] = json!(["automation_imported"]);
    });
    let decision = evaluate(&imported, &base["policy"]).unwrap();
    assert_eq!(decision["outcome"], "requires_approval");
    assert_eq!(decision["granted_capabilities"], json!(["artifact.write"]));
    assert_eq!(decision["denied_capabilities"], json!([]));
}

#[test]
fn a_grant_used_past_its_bound_is_refused() {
    let mut policy = vector("02-r1-narrow-recurring-permit")["policy"].clone();
    policy["recurring_grants"][0]["uses"] = json!(32);
    assert_eq!(
        evaluate(&request(), &policy),
        Err("recurring_grant_usage_invalid")
    );
}

#[test]
fn work_without_a_safe_proposal_form_never_becomes_a_proposal() {
    // R3: with a proposal form it degrades, without one it needs approval.
    let r3 = vector("04-r3-publication-proposal-only");
    let mut low_risk = vector("02-r1-narrow-recurring-permit");
    low_risk["policy"]["recurring_grants"] = json!([]);
    for (body, without_proposal) in [(&r3, "requires_approval"), (&low_risk, "reject")] {
        let outcome = |proposal_safe: bool| {
            let request = altered(&body["request"], Domain::Request, |request| {
                request["action"]["proposal_safe"] = json!(proposal_safe);
            });
            evaluate(&request, &body["policy"]).unwrap()["outcome"].clone()
        };
        assert_eq!(outcome(true), "degrade_to_proposal");
        assert_eq!(outcome(false), without_proposal);
    }
}

fn decision_refusal(decision: &Value, change: impl FnOnce(&mut Value)) -> Option<&'static str> {
    code(coven_threads_core::automation_authority::validate_decision(
        &altered(decision, Domain::Decision, change),
        &keyring(),
        &Ring,
    ))
}

#[test]
fn a_signed_decision_still_needs_a_real_interval_producer_and_single_use() {
    let permit = vector("02-r1-narrow-recurring-permit")["decision"].clone();
    assert_eq!(decision_refusal(&permit, |_| {}), None);
    assert_eq!(
        decision_refusal(&permit, |decision| {
            decision["validity"]["not_after"] = decision["validity"]["not_before"].clone();
        }),
        Some("decision_invalid_interval")
    );
    assert_eq!(
        decision_refusal(&permit, |decision| {
            decision["producer"]["id"] = json!("coven-cave");
        }),
        Some("decision_producer_forged")
    );
    for dispatches in [0, 2] {
        assert_eq!(
            decision_refusal(&permit, |decision| {
                decision["replay"]["dispatches"] = json!(dispatches);
            }),
            Some("decision_replay_policy_invalid"),
            "{dispatches} dispatches"
        );
    }
}

#[test]
fn a_decision_carries_an_approval_profile_exactly_when_it_needs_approval() {
    let permit = vector("02-r1-narrow-recurring-permit")["decision"].clone();
    let needs_approval = vector("03-r2-requires-approval")["decision"].clone();
    let require = |profile: &str, recurring: bool| json!({"profile": profile, "recurring_allowed": recurring});
    let with = |decision: &Value, requirement: Value| {
        decision_refusal(decision, |decision| {
            decision["approval_requirement"] = requirement;
        })
    };
    assert_eq!(with(&permit, Value::Null), None);
    assert_eq!(with(&needs_approval, require("human_per_run", true)), None);
    assert_eq!(
        with(&needs_approval, require("protected_owner_per_run", false)),
        None
    );

    assert_eq!(
        with(&needs_approval, Value::Null),
        Some("decision_approval_profile_missing")
    );
    assert_eq!(
        with(&permit, require("human_per_run", false)),
        Some("decision_approval_profile_unexpected")
    );
    assert_eq!(
        with(&needs_approval, require("protected_owner_per_run", true)),
        Some("decision_recurring_approval_forbidden")
    );
}

#[test]
fn requests_and_decisions_from_another_profile_version_are_refused() {
    for version in ["1.0.1", "2.0.0", "1"] {
        assert_eq!(
            refusal(&altered(&request(), Domain::Request, |request| {
                request["versions"]["profile"] = json!(version);
            })),
            Some("profile_version_unknown"),
            "request at {version}"
        );
        let permit = vector("02-r1-narrow-recurring-permit")["decision"].clone();
        assert_eq!(
            decision_refusal(&permit, |decision| {
                decision["producer"]["verifier_profile"] =
                    json!(format!("automation-authority/{version}"));
            }),
            Some("profile_version_unknown"),
            "decision verified at {version}"
        );
    }
}

#[test]
fn a_signed_proposal_cannot_claim_it_ran_or_skip_a_new_adoption() {
    let valid = vector("09-proposal-has-no-protected-effect")["proposal"].clone();
    let with = |field: &str, value: Value| {
        code(coven_threads_core::automation_authority::validate_proposal(
            &altered(&valid, Domain::Proposal, |proposal| proposal[field] = value),
            &keyring(),
            &Ring,
        ))
    };
    assert_eq!(with("status", json!("not_executed")), None);
    assert_eq!(
        with("status", json!("executed")),
        Some("proposal_status_forged")
    );
    assert_eq!(
        with("result_claim", json!("succeeded")),
        Some("proposal_success_forged")
    );
    assert_eq!(
        with("requires_new_adoption", json!(false)),
        Some("proposal_adoption_required")
    );
}
