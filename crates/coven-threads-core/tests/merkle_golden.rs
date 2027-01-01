//! Golden values for the BLAKE3 Merkle commitment (`manifest::merkle_root`).
//!
//! The unit tests compare roots with each other, so they would still pass if a
//! domain tag, the length prefix or the odd-node rule changed. Every stored
//! `weave_hash` would then stop verifying. These constants came from a
//! separate BLAKE3 implementation checked against the published test vectors,
//! not from this crate.

use coven_threads_core::merkle_root;

fn hex(root: [u8; 32]) -> String {
    root.iter().map(|byte| format!("{byte:02x}")).collect()
}

#[test]
fn merkle_roots_match_independently_computed_values() {
    let gamma = b"gamma".repeat(20);
    let leaves: [&[u8]; 3] = [b"alpha", b"beta", &gamma];
    let golden = [
        "c8fe4585008aa1d49980d18c5cc991bc6d42891bd2117dd24360dc05b36518d9",
        "5d729353f4e5a08061c2b89801aa3aa9ed297352462a44774d99f362149f2f6b",
        "48d417847dec2923ab17cb02daa85db3baa00685a5effd1065b163ea539e23f6",
        "2055b7b4dd07c21283f700d79e0ebfa8ac089188ca82f6eac19cfb34257e3420",
    ];
    for (count, expected) in golden.into_iter().enumerate() {
        assert_eq!(
            hex(merkle_root(&leaves[..count])),
            expected,
            "{count} leaves"
        );
    }
}
