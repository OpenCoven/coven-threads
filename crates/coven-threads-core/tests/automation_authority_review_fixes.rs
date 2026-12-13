//! The three profile rules the 2026-12-13 conformance review found the
//! reference and this port both breaking (AA-047, AA-055, AA-076). Each test
//! mirrors one in `profiles/automation-authority/v1/tests/profile.test.mjs`.
//!
//! The checked-in vectors were signed with keys that were not kept, so the
//! tests re-sign vector bodies with fixed-seed keys under the same key ids.

use std::fs;
use std::path::Path;

use coven_threads_core::automation_authority::{
    apply_lifecycle_event, canonical_digest, evaluate_authorization, sign_artifact,
    strict_parse_json, validate_authorization_request, ArtifactSigner, Domain, Keyring,
    LifecycleState, SignatureVerifier,
};
use ring::signature::{Ed25519KeyPair, KeyPair, UnparsedPublicKey, ED25519};
use serde_json::{json, Value};

struct Ring;

impl SignatureVerifier for Ring {
    fn verify_ed25519(
        &self,
        public_key: &[u8; 32],
        message: &[u8; 32],
        signature: &[u8; 64],
    ) -> bool {
        UnparsedPublicKey::new(&ED25519, public_key)
            .verify(message, signature)
            .is_ok()
    }
}

struct Signer {
    key_id: &'static str,
    pair: Ed25519KeyPair,
}

impl Signer {
    fn new(key_id: &'static str, seed: u8) -> Self {
        let pair = Ed25519KeyPair::from_seed_unchecked(&[seed; 32]).expect("a 32-byte seed");
        Self { key_id, pair }
    }

    fn public_key_pem(&self) -> String {
        let mut spki = vec![
            0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00,
        ];
        spki.extend_from_slice(self.pair.public_key().as_ref());
        format!(
            "-----BEGIN PUBLIC KEY-----\n{}\n-----END PUBLIC KEY-----\n",
            base64(&spki)
        )
    }
}

impl ArtifactSigner for Signer {
    fn key_id(&self) -> &str {
        self.key_id
    }

    fn sign_ed25519(&self, message: &[u8; 32]) -> [u8; 64] {
        self.pair
            .sign(message)
            .as_ref()
            .try_into()
            .expect("an Ed25519 signature is 64 bytes")
    }
}

fn base64(bytes: &[u8]) -> String {
    const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::new();
    for chunk in bytes.chunks(3) {
        let block = chunk
            .iter()
            .enumerate()
            .fold(0_u32, |block, (index, byte)| {
                block | u32::from(*byte) << (16 - 8 * index)
            });
        for position in 0..4 {
            if position <= chunk.len() {
                out.push(char::from(
                    ALPHABET[(block >> (18 - 6 * position) & 63) as usize],
                ));
            } else {
                out.push('=');
            }
        }
    }
    out
}

struct Keys {
    alice: Signer,
    authority: Signer,
    keyring: Keyring,
}

fn keys() -> Keys {
    let alice = Signer::new("key:principal:alice", 21);
    let authority = Signer::new("key:threads:test-authority", 22);
    let keyring = Keyring::new(vec![
        (
            alice.key_id.to_owned(),
            json!({
                "role": "principal",
                "principal_id": "principal:alice",
                "public_key_pem": alice.public_key_pem(),
            }),
        ),
        (
            authority.key_id.to_owned(),
            json!({
                "role": "threads_authority",
                "public_key_pem": authority.public_key_pem(),
            }),
        ),
    ]);
    keyring.validate().expect("the test keyring is valid");
    Keys {
        alice,
        authority,
        keyring,
    }
}

fn vector(name: &str) -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../profiles/automation-authority/v1/vectors")
        .join(name);
    strict_parse_json(&fs::read_to_string(path).unwrap()).unwrap()
}

fn unsigned(value: &Value) -> Value {
    let mut value = value.clone();
    value.as_object_mut().unwrap().remove("integrity");
    value
}

fn code(
    result: Result<impl Sized, coven_threads_core::automation_authority::AuthorityError>,
) -> Option<&'static str> {
    result.err().map(|error| error.code.as_str())
}

#[test]
fn network_scopes_refuse_ip_literals_and_loopback_or_link_local_names() {
    let keys = keys();
    let base = unsigned(&vector("02-r1-narrow-recurring-permit.json")["request"]);
    let network = |host: &str| {
        let mut request = base.clone();
        request["action"] = json!({
            "type": "network.fetch",
            "digest": format!("sha256:{}", "33".repeat(32)),
            "risk_class": "R3",
            "proposal_safe": true,
        });
        request["requested_capabilities"] = json!(["network.fetch"]);
        request["context"]["runtime"]["capabilities"] = json!(["network.fetch"]);
        request["scopes"] = json!([{
            "kind": "network",
            "scheme": "https",
            "host": host,
            "port": 443,
            "path_prefix": "/v1/releases",
            "methods": ["GET"],
        }]);
        sign_artifact(&request, Domain::Request, &keys.alice).unwrap()
    };
    for host in ["api.example.com", "xn--bcher-kva.example"] {
        assert_eq!(
            code(validate_authorization_request(
                &network(host),
                &keys.keyring,
                &Ring
            )),
            None,
            "{host}"
        );
    }
    for host in [
        "localhost",
        "0.0.0.0",
        "127.0.0.1",
        "10.0.0.1",
        "192.168.1.1",
        "169.254.169.254",
        "2130706433",
        "0x7f000001",
        "x.localhost",
        "printer.local",
        "intranet",
        ".example.com",
        "example.com.",
        "a..example.com",
        "-a.example.com",
    ] {
        assert_eq!(
            code(validate_authorization_request(
                &network(host),
                &keys.keyring,
                &Ring
            )),
            Some("scope_too_broad"),
            "{host}"
        );
    }
}

#[test]
fn new_or_imported_automations_need_review_without_escaping_the_risk_rules() {
    let keys = keys();
    let source = vector("02-r1-narrow-recurring-permit.json");
    let base = unsigned(&source["request"]);
    let policy = &source["policy"];
    let decide = |risk: &str, proposal_safe: bool, snapshot: &Value, runtime: Option<Value>| {
        let mut request = base.clone();
        if let Some(capabilities) = runtime {
            request["context"]["runtime"]["capabilities"] = capabilities;
        }
        request["action"]["risk_class"] = json!(risk);
        request["action"]["proposal_safe"] = json!(proposal_safe);
        request["conditions"] = if risk == "R2" {
            json!([
                "automation_imported",
                "deterministic_validation",
                "rollback_plan"
            ])
        } else {
            json!(["automation_imported"])
        };
        let request = sign_artifact(&request, Domain::Request, &keys.alice).unwrap();
        evaluate_authorization(&request, snapshot, &keys.keyring, &Ring).map(|decision| {
            (
                decision["outcome"].as_str().unwrap().to_owned(),
                decision["reason_codes"][0].as_str().unwrap().to_owned(),
            )
        })
    };
    let outcome = |risk: &str, proposal_safe: bool, snapshot: &Value| {
        decide(risk, proposal_safe, snapshot, None).unwrap()
    };
    let with = |field: &str, value: Value| {
        let mut snapshot = policy.clone();
        snapshot[field] = value;
        snapshot
    };
    let expect = |pair: (&str, &str)| (pair.0.to_owned(), pair.1.to_owned());
    assert_eq!(
        outcome("R1", true, policy),
        expect((
            "requires_approval",
            "new_or_imported_automation_review_required"
        ))
    );
    assert_eq!(
        outcome("R1", true, &with("recurring_grants", json!([]))),
        expect((
            "requires_approval",
            "new_or_imported_automation_review_required"
        ))
    );
    assert_eq!(
        outcome("R2", false, policy),
        expect((
            "requires_approval",
            "new_or_imported_automation_review_required"
        ))
    );
    assert_eq!(
        outcome("R3", true, policy),
        expect(("degrade_to_proposal", "risk_r3_proposal_only"))
    );
    assert_eq!(
        outcome("R3", false, policy),
        expect(("requires_approval", "risk_r3_per_run_approval"))
    );
    assert_eq!(
        outcome("R4", false, policy),
        expect(("reject", "risk_r4_protected_owner_missing"))
    );
    assert_eq!(
        outcome("R4", false, &with("protected_owner_approval", json!(true))),
        expect(("requires_approval", "risk_r4_protected_owner_per_run"))
    );
    // A runtime without the requested capability refuses only approval
    // candidates; above R2 the import flag does not make one.
    let lacking = || Some(json!(["network.fetch"]));
    assert_eq!(
        decide("R3", true, policy, lacking()).ok(),
        Some(expect(("degrade_to_proposal", "risk_r3_proposal_only")))
    );
    assert_eq!(
        decide("R4", false, policy, lacking()).ok(),
        Some(expect(("reject", "risk_r4_protected_owner_missing")))
    );
    assert_eq!(
        code(decide("R1", true, policy, lacking())),
        Some("runtime_capability_missing")
    );
}

#[test]
fn a_recurring_approval_is_consumed_at_most_once_per_occurrence_and_run() {
    let keys = keys();
    let source = vector("10-recurring-approval-refuses-same-occurrence-replay.json");
    let approval = sign_artifact(
        &unsigned(&source["approval"]),
        Domain::Approval,
        &keys.alice,
    )
    .unwrap();
    let approval_digest = format!(
        "sha256:{}",
        canonical_digest(&approval, Domain::Approval.as_str()).unwrap()
    );
    let apply = |state: Option<&LifecycleState>, fields: Value| {
        let sequence = state.map_or(0, |state| state.sequence) + 1;
        let mut event = json!({
            "schema_version": "opencoven.automation-approval-event/v1",
            "event_id": format!("approval-event:{sequence}"),
            "approval_id": approval["approval_id"],
            "request_digest": approval["request_digest"],
            "decision_digest": approval["decision_digest"],
            "approval_digest": if sequence == 1 { Value::Null } else { json!(approval_digest) },
            "sequence": sequence,
            "previous_event_digest": state.map_or(Value::Null, |state| json!(state.last_event_digest)),
            "occurred_at": format!("2026-09-03T13:0{sequence}:00Z"),
            "actor": "threads_authority",
            "execution_phase": "not_applicable",
            "dispatch_disposition": "not_applicable",
            "consumption": null,
            "occurrence_disposition": null,
        });
        for (key, value) in fields.as_object().unwrap() {
            event[key] = value.clone();
        }
        let event = sign_artifact(&event, Domain::ApprovalEvent, &keys.authority).unwrap();
        apply_lifecycle_event(state, &event, Some(&approval), &keys.keyring, &Ring)
    };
    let consume = |changes: Value| {
        let mut consumption = json!({
            "request_digest": approval["request_digest"],
            "decision_digest": approval["decision_digest"],
            "occurrence_id": "occ:daily:0001",
            "run_id": "run:daily:0001",
            "attempt": 1,
            "fence_generation": 4,
        });
        for (key, value) in changes.as_object().unwrap() {
            consumption[key] = value.clone();
        }
        json!({
            "from_state": "approved",
            "to_state": "approved",
            "event": "consume",
            "execution_phase": "dispatching",
            "dispatch_disposition": "launch_authorized",
            "consumption": consumption,
        })
    };
    let requested = apply(
        None,
        json!({"from_state": "required", "to_state": "requested", "event": "request"}),
    )
    .unwrap();
    let approved = apply(
        Some(&requested),
        json!({"from_state": "requested", "to_state": "approved", "event": "approve"}),
    )
    .unwrap();
    let consumed = apply(Some(&approved), consume(json!({}))).unwrap();
    for retry in [
        json!({"attempt": 2}),
        json!({"fence_generation": 5}),
        json!({"request_digest": format!("sha256:{}", "99".repeat(32))}),
    ] {
        assert_eq!(
            code(apply(Some(&consumed), consume(retry.clone()))),
            Some("approval_replayed"),
            "{retry}"
        );
    }
    let next = apply(
        Some(&consumed),
        consume(json!({"occurrence_id": "occ:daily:0002", "run_id": "run:daily:0002"})),
    )
    .unwrap();
    assert_eq!(next.consumption_count, 2);
    // A recorded key that cannot name an occurrence and run refuses any
    // consumption.
    for recorded in [
        "not json",
        "{}",
        "null",
        r#"{"occurrence_id":1,"run_id":"run:daily:0002"}"#,
    ] {
        let mut state = consumed.clone();
        state.consumed_occurrences = vec![recorded.to_owned()];
        assert_eq!(
            code(apply(
                Some(&state),
                consume(json!({"occurrence_id": "occ:daily:0002", "run_id": "run:daily:0002"}))
            )),
            Some("approval_replayed"),
            "{recorded}"
        );
    }
}
