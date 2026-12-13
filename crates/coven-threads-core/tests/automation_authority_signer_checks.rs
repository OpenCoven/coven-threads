//! Two request-authentication refusals in the automation-authority profile
//! that no conformance vector reaches (found by mutation, 2026-12-13):
//!
//! - a request signed by a key that carries the requester's `principal_id`
//!   but is not a `principal` key (spec: "Requests MUST authenticate the
//!   requesting principal");
//! - a signature whose Base64 passes the shape check but does not re-encode
//!   to the same text (spec: decoders "MUST reject any spelling that does not
//!   decode and re-encode to the identical text").
//!
//! The checked-in vectors were signed with keys that were not kept, so these
//! tests sign with their own fixed-seed keys and a keyring built here.

use std::fs;
use std::path::Path;

use coven_threads_core::automation_authority::{
    sign_artifact, strict_parse_json, validate_authorization_request, ArtifactSigner, Domain,
    Keyring, SignatureVerifier,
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
        // SubjectPublicKeyInfo for Ed25519 is a fixed 12-byte prefix and the key.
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

const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

fn base64(bytes: &[u8]) -> String {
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

/// A valid request from the profile's own vectors, unsigned and re-addressed
/// to `principal`.
fn unsigned_request(principal: &str) -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../profiles/automation-authority/v1/vectors/02-r1-narrow-recurring-permit.json");
    let vector = strict_parse_json(&fs::read_to_string(path).unwrap()).unwrap();
    let mut request = vector["request"].clone();
    let fields = request.as_object_mut().unwrap();
    fields.remove("integrity");
    fields["principal"]["id"] = json!(principal);
    request
}

fn keyring(records: &[(&Signer, &str, &str)]) -> Keyring {
    let keyring = Keyring::new(
        records
            .iter()
            .map(|(signer, role, principal)| {
                (
                    signer.key_id.to_owned(),
                    json!({
                        "role": role,
                        "principal_id": principal,
                        "public_key_pem": signer.public_key_pem(),
                    }),
                )
            })
            .collect(),
    );
    keyring.validate().expect("the test keyring is valid");
    keyring
}

fn refusal(request: &Value, keyring: &Keyring) -> Option<&'static str> {
    validate_authorization_request(request, keyring, &Ring)
        .err()
        .map(|error| error.code.as_str())
}

#[test]
fn a_request_signed_by_a_non_principal_key_of_the_same_principal_is_refused() {
    let owner = Signer::new("key:test:owner", 7);
    let request = sign_artifact(
        &unsigned_request("principal:owner"),
        Domain::Request,
        &owner,
    )
    .unwrap();

    // Control: the same key, bytes and principal pass as a principal key.
    let as_principal = keyring(&[(&owner, "principal", "principal:owner")]);
    assert_eq!(refusal(&request, &as_principal), None);

    for role in ["protected_owner", "auditor"] {
        let other_role = keyring(&[(&owner, role, "principal:owner")]);
        assert_eq!(
            refusal(&request, &other_role),
            Some("integrity_role_mismatch"),
            "a {role} key authenticated a request"
        );
    }
}

#[test]
fn a_signature_that_does_not_reencode_to_the_same_text_is_refused() {
    let alice = Signer::new("key:test:alice", 11);
    let keys = keyring(&[(&alice, "principal", "principal:alice")]);
    let request = sign_artifact(
        &unsigned_request("principal:alice"),
        Domain::Request,
        &alice,
    )
    .unwrap();
    assert_eq!(refusal(&request, &keys), None);

    // 64 bytes fill 85 sextets and 2 bits of the 86th; its low 4 bits must be
    // zero. Setting one keeps the shape (86 symbols and "==") and the decoded
    // bytes, so only the re-encoding check can see it.
    let signature = request["integrity"]["signature_b64"].as_str().unwrap();
    let last = ALPHABET
        .iter()
        .position(|symbol| *symbol == signature.as_bytes()[85])
        .unwrap();
    assert_eq!(last & 15, 0, "a canonical signature ends in zero bits");
    let mut altered = request.clone();
    altered["integrity"]["signature_b64"] = json!(format!(
        "{}{}==",
        &signature[..85],
        char::from(ALPHABET[last | 1])
    ));
    assert_eq!(
        refusal(&altered, &keys),
        Some("integrity_signature_noncanonical")
    );
}
