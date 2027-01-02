//! Evidence-read refusals that the Rust port enforces but that no conformance
//! vector reaches. Each test starts from a read that is authorized, changes
//! one thing, signs the token again and expects the exact code.

#[path = "support/automation_authority.rs"]
mod support;

use coven_threads_core::automation_authority::{authorize_evidence_read, Domain};
use serde_json::{json, Value};
use support::{altered, code, keyring, resign, sign_as, vector, Ring, BOB};

const NOW: &str = "2026-09-03T13:05:00Z";

/// Alice's token to read her own internal evidence, kept 90 days, and a piece
/// of evidence that it covers.
fn self_read() -> (Value, Value) {
    let body = vector("18-authorized-evidence-read");
    (
        resign(&body["read"], Domain::EvidenceRead),
        body["evidence"].clone(),
    )
}

fn refusal_at(read: &Value, evidence: &Value, now: Option<&Value>) -> Option<&'static str> {
    code(authorize_evidence_read(
        read,
        evidence,
        &keyring(),
        &Ring,
        now,
    ))
}

fn refusal(read: &Value, evidence: &Value) -> Option<&'static str> {
    refusal_at(read, evidence, Some(&json!(NOW)))
}

#[test]
fn a_read_must_be_signed_by_the_principal_it_names() {
    let (read, evidence) = self_read();
    assert_eq!(refusal(&read, &evidence), None);
    let signed_by_bob = sign_as(&read, Domain::EvidenceRead, BOB);
    assert_eq!(
        refusal(&signed_by_bob, &evidence),
        Some("evidence_reader_mismatch")
    );
}

#[test]
fn a_read_covers_only_its_own_subject_and_automation() {
    let (read, evidence) = self_read();
    assert_eq!(refusal(&read, &evidence), None);
    for (name, value) in [
        ("principal_id", json!("principal:bob")),
        ("principal_id", Value::Null),
        ("automation_id", json!("automation:other")),
        ("automation_id", Value::Null),
    ] {
        let mut other = evidence.clone();
        other[name] = value;
        assert_eq!(
            refusal(&read, &other),
            Some("evidence_subject_mismatch"),
            "{name}: {}",
            other[name]
        );
    }
}

#[test]
fn a_read_covers_no_evidence_above_its_sensitivity() {
    let (read, evidence) = self_read();
    for (sensitivity, expected) in [
        ("public", None),
        ("internal", None),
        ("confidential", Some("evidence_sensitivity_denied")),
        ("restricted", Some("evidence_sensitivity_denied")),
    ] {
        let mut evidence = evidence.clone();
        evidence["sensitivity"] = json!(sensitivity);
        assert_eq!(refusal(&read, &evidence), expected, "{sensitivity}");
    }
}

#[test]
fn a_read_covers_only_the_retention_classes_it_lists() {
    let (read, evidence) = self_read();
    for (retention, expected) in [
        ("authority_evidence_90d", None),
        // Neither a shorter nor a longer class is implied by the one listed.
        ("ephemeral_24h", Some("evidence_retention_denied")),
        ("authority_evidence_1y", Some("evidence_retention_denied")),
    ] {
        let mut evidence = evidence.clone();
        evidence["retention"] = json!(retention);
        assert_eq!(refusal(&read, &evidence), expected, "{retention}");
    }
}

#[test]
fn a_read_must_expire_after_it_is_issued() {
    let (read, evidence) = self_read();
    assert_eq!(refusal(&read, &evidence), None);
    for expires_at in ["2026-09-03T13:00:00Z", "2026-09-03T12:59:59Z"] {
        let read = altered(&read, Domain::EvidenceRead, |read| {
            read["expires_at"] = json!(expires_at);
        });
        assert_eq!(
            refusal(&read, &evidence),
            Some("evidence_read_invalid_interval"),
            "issued at 13:00:00, expires at {expires_at}"
        );
    }
}

#[test]
fn a_read_is_not_authorized_without_the_current_time() {
    let (read, evidence) = self_read();
    assert_eq!(refusal(&read, &evidence), None);
    for now in [None, Some(&Value::Null), Some(&json!(""))] {
        assert_eq!(
            refusal_at(&read, &evidence, now),
            Some("evidence_read_time_required"),
            "{now:?}"
        );
    }
}
