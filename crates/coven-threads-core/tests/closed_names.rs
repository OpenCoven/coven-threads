//! A channel or hash algorithm this crate does not know is refused when it is
//! read, never mapped to a known one (`specs/PHASE-0-DESIGN.md` §5; RFC-0001's
//! rule for unsupported hash algorithms).

use coven_threads_core::{Channel, HashAlgo};

#[test]
fn an_unknown_channel_name_is_refused() {
    for channel in Channel::ALL {
        let name = serde_json::to_string(channel).unwrap();
        assert_eq!(serde_json::from_str::<Channel>(&name).unwrap(), *channel);
    }
    for name in ["\"Dreaming\"", "\"mutation\"", "\"\"", "null", "0"] {
        assert!(serde_json::from_str::<Channel>(name).is_err(), "{name}");
    }
}

#[test]
fn an_unknown_hash_algorithm_is_refused() {
    for algorithm in [HashAlgo::Blake3, HashAlgo::Sha256] {
        let name = serde_json::to_string(&algorithm).unwrap();
        assert_eq!(serde_json::from_str::<HashAlgo>(&name).unwrap(), algorithm);
    }
    for name in ["\"Md5\"", "\"sha256\"", "\"\"", "null"] {
        assert!(serde_json::from_str::<HashAlgo>(name).is_err(), "{name}");
    }
}
