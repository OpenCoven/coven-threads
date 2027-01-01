//! Approval, consumption-snapshot and dispatch refusals that the Rust port
//! enforces but that no conformance vector reaches. Each test starts from
//! artifacts that pass, changes one thing, signs again and expects the exact
//! code.

#[path = "support/automation_authority.rs"]
mod support;

use coven_threads_core::automation_authority::{validate_approval, Domain};
use serde_json::{json, Value};
use support::{altered, code, keyring, resign, vector, Ring, BOB};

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
