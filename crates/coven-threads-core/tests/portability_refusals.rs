//! `.weave` refusals that the C7 round-trip suite does not reach
//! (`specs/PHASE-3-PORTABILITY.md`): surface payloads that the weave does not
//! commit to, and artifacts edited to carry more authority.

use coven_threads_core::portability::{
    export_weave_with_surfaces, PortabilityError, SerializationContract,
};
use coven_threads_core::{
    AllSurfacesHoldOnChannels, Channel, FamiliarId, HashAlgo, ManifestId, PatternPredicate, Strand,
    StrandId, SurfaceId, TensionState, Thread, ThreadId, Weave, WeaveId, WriterId,
};
use time::OffsetDateTime;

const SURFACES: [(&str, &str); 4] = [
    ("SOUL.md", "soul-body\n"),
    ("IDENTITY.md", "identity-body\n"),
    ("MEMORY.md", "memory-body\n"),
    ("ward.toml", "ward-body\n"),
];

fn pattern() -> Box<dyn PatternPredicate> {
    Box::new(AllSurfacesHoldOnChannels::rfc0001_floor())
}

fn thread(surface: &str, content: &str) -> Thread {
    Thread {
        id: ThreadId::new(),
        surface: SurfaceId::new(surface),
        writer: WriterId::new("principal:val"),
        strands: vec![
            Strand::ContentHash {
                id: StrandId::new(),
                algorithm: HashAlgo::Blake3,
                value: blake3::hash(content.as_bytes()).as_bytes().to_vec(),
            },
            Strand::ManifestEntry {
                id: StrandId::new(),
                manifest_id: ManifestId::new(),
                entry_hash: vec![0x33; 32],
            },
            SerializationContract::current().marker_strand(),
        ],
        holds_under: vec![Channel::Forced, Channel::Serialization, Channel::Mutation],
        created_at: OffsetDateTime::UNIX_EPOCH,
        tension: TensionState::Holds,
    }
}

fn weave() -> Weave {
    Weave::new(
        WeaveId::new(),
        FamiliarId::new(),
        SURFACES
            .iter()
            .map(|(surface, content)| thread(surface, content))
            .collect(),
        pattern(),
        None,
    )
    .unwrap()
}

fn payloads() -> Vec<(SurfaceId, String)> {
    SURFACES
        .iter()
        .map(|(surface, content)| (SurfaceId::new(*surface), (*content).to_string()))
        .collect()
}

#[test]
fn export_refuses_content_that_does_not_match_its_commitment() {
    let mut edited = payloads();
    edited[0].1.push_str("edited after the weave was hashed");
    let error = export_weave_with_surfaces(&weave(), edited).unwrap_err();
    assert!(
        matches!(&error, PortabilityError::SurfaceContentHashMismatch { surface, .. }
            if surface.as_str() == "SOUL.md"),
        "got {error:?}"
    );

    let mut incomplete = payloads();
    incomplete.pop();
    let error = export_weave_with_surfaces(&weave(), incomplete).unwrap_err();
    assert!(
        matches!(&error, PortabilityError::SurfaceContentMissing { surface }
            if surface.as_str() == "ward.toml"),
        "got {error:?}"
    );
}
