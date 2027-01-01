//! Shared support for the automation-authority refusal tests.
//!
//! The checked-in vectors were signed with keys that were not kept. To change
//! one field of a valid artifact and still reach the check behind the
//! signature, these helpers keep the vectors' key ids, roles and principals
//! but give each id a fixed-seed key made here, and sign again. An artifact's
//! digest leaves out `integrity`, so re-signing alone breaks no digest link.

#![allow(dead_code)] // Each test crate uses a part of this.

use std::fs;
use std::path::Path;

use coven_threads_core::automation_authority::{
    canonical_digest, sign_artifact, strict_parse_json, ArtifactSigner, AuthorityResult, Domain,
    Keyring, SignatureVerifier,
};
use ring::signature::{Ed25519KeyPair, KeyPair, UnparsedPublicKey, ED25519};
use serde_json::{json, Value};

pub const THREADS: &str = "key:threads:test-authority";
pub const ALICE: &str = "key:principal:alice";
pub const BOB: &str = "key:principal:bob";
pub const OWNER: &str = "key:protected-owner";
pub const AUDITOR: &str = "key:auditor";

const RECORDS: [(&str, u8, &str, Option<&str>); 5] = [
    (THREADS, 1, "threads_authority", None),
    (ALICE, 2, "principal", Some("principal:alice")),
    (BOB, 3, "principal", Some("principal:bob")),
    (OWNER, 4, "protected_owner", Some("principal:owner")),
    (AUDITOR, 5, "auditor", Some("principal:auditor")),
];

pub struct Ring;

impl SignatureVerifier for Ring {
    fn verify_ed25519(&self, key: &[u8; 32], message: &[u8; 32], signature: &[u8; 64]) -> bool {
        UnparsedPublicKey::new(&ED25519, key)
            .verify(message, signature)
            .is_ok()
    }
}

struct Signer {
    key_id: String,
    pair: Ed25519KeyPair,
}

impl ArtifactSigner for Signer {
    fn key_id(&self) -> &str {
        &self.key_id
    }

    fn sign_ed25519(&self, message: &[u8; 32]) -> [u8; 64] {
        self.pair
            .sign(message)
            .as_ref()
            .try_into()
            .expect("an Ed25519 signature is 64 bytes")
    }
}

fn pair(seed: u8) -> Ed25519KeyPair {
    Ed25519KeyPair::from_seed_unchecked(&[seed; 32]).expect("a 32-byte seed")
}

/// The vectors' keyring, with this module's public keys.
pub fn keyring() -> Keyring {
    let keyring = Keyring::new(
        RECORDS
            .iter()
            .map(|(key_id, seed, role, principal)| {
                // SubjectPublicKeyInfo for Ed25519 is a fixed prefix and the key.
                let mut spki = vec![
                    0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00,
                ];
                spki.extend_from_slice(pair(*seed).public_key().as_ref());
                let mut record = json!({
                    "role": role,
                    "public_key_pem": format!(
                        "-----BEGIN PUBLIC KEY-----\n{}\n-----END PUBLIC KEY-----\n",
                        base64(&spki)
                    ),
                });
                if let Some(principal) = principal {
                    record["principal_id"] = json!(principal);
                }
                ((*key_id).to_owned(), record)
            })
            .collect(),
    );
    keyring.validate().expect("the test keyring is valid");
    keyring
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
            out.push(if position <= chunk.len() {
                char::from(ALPHABET[(block >> (18 - 6 * position) & 63) as usize])
            } else {
                '='
            });
        }
    }
    out
}

/// One vector body from the profile, such as `"01-r0-read-permit"`.
pub fn vector(name: &str) -> Value {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join(format!(
        "../../profiles/automation-authority/v1/vectors/{name}.json"
    ));
    strict_parse_json(&fs::read_to_string(&path).expect("the vector exists")).unwrap()
}

/// `artifact` signed by the test key that now stands for `key_id`.
pub fn sign_as(artifact: &Value, domain: Domain, key_id: &str) -> Value {
    let (_, seed, _, _) = RECORDS
        .iter()
        .find(|(id, ..)| *id == key_id)
        .unwrap_or_else(|| panic!("no test key for {key_id}"));
    let signer = Signer {
        key_id: key_id.to_owned(),
        pair: pair(*seed),
    };
    sign_artifact(artifact, domain, &signer).unwrap()
}

/// `artifact` signed again under the key id it already names.
pub fn resign(artifact: &Value, domain: Domain) -> Value {
    let key_id = artifact["integrity"]["key_id"]
        .as_str()
        .expect("the artifact was signed");
    sign_as(artifact, domain, key_id)
}

/// A copy of `artifact` with `change` applied, signed again.
pub fn altered(artifact: &Value, domain: Domain, change: impl FnOnce(&mut Value)) -> Value {
    let mut copy = artifact.clone();
    change(&mut copy);
    resign(&copy, domain)
}

/// The `sha256:`-prefixed digest other artifacts bind `artifact` by.
pub fn digest(artifact: &Value, domain: Domain) -> String {
    format!(
        "sha256:{}",
        canonical_digest(artifact, domain.as_str()).unwrap()
    )
}

/// The refusal's code, or `None` when the operation succeeded.
pub fn code<T>(result: AuthorityResult<T>) -> Option<&'static str> {
    result.err().map(|error| error.code.as_str())
}
