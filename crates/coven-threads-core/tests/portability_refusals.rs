//! `.weave` refusals that the C7 round-trip suite does not reach
//! (`specs/PHASE-3-PORTABILITY.md`): surface payloads that the weave does not
//! commit to, and artifacts edited to carry more authority.

use coven_threads_core::portability::{
    export_weave_with_surfaces, import_weave, PortabilityError, PortableSurfaceContent,
    PortableWeave, SerializationContract,
};
use coven_threads_core::{
    AllSurfacesHoldOnChannels, Channel, FamiliarId, HashAlgo, ManifestId, PatternPredicate, Strand,
    StrandId, SurfaceId, TensionState, Thread, ThreadId, Weave, WeaveError, WeaveId, WriterId,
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

fn artifact() -> PortableWeave {
    export_weave_with_surfaces(&weave(), payloads()).expect("the matching payloads export")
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

#[test]
fn import_refuses_surface_content_the_weave_does_not_commit_to() {
    import_weave(artifact(), pattern()).expect("the unchanged artifact imports");

    let mut unbound = artifact();
    unbound.surfaces.insert(
        SurfaceId::new("EXTRA.md"),
        PortableSurfaceContent::utf8("no thread commits to this"),
    );
    let error = import_weave(unbound, pattern()).unwrap_err();
    assert!(
        matches!(&error, PortabilityError::SurfaceContentUnbound { surface }
            if surface.as_str() == "EXTRA.md"),
        "got {error:?}"
    );

    let mut missing = artifact();
    missing.surfaces.remove(&SurfaceId::new("MEMORY.md"));
    let error = import_weave(missing, pattern()).unwrap_err();
    assert!(
        matches!(&error, PortabilityError::SurfaceContentMissing { surface }
            if surface.as_str() == "MEMORY.md"),
        "got {error:?}"
    );
}

#[test]
fn import_refuses_an_encoding_it_cannot_verify() {
    let mut encoded = artifact();
    let soul = encoded
        .surfaces
        .get_mut(&SurfaceId::new("SOUL.md"))
        .expect("the artifact carries SOUL.md");
    soul.encoding = "base64".into();
    let error = import_weave(encoded, pattern()).unwrap_err();
    assert!(
        matches!(&error, PortabilityError::UnsupportedSurfaceEncoding { encoding, .. }
            if encoding == "base64"),
        "got {error:?}"
    );
}

/// The recorded weave hash commits to each thread's writer and channels, so an
/// edit that widens either one no longer matches it. The hash is unkeyed: it
/// catches an edit, not someone who also recomputes the hash.
#[test]
fn import_refuses_an_artifact_edited_to_widen_authority() {
    let mut extra_channel = artifact();
    extra_channel.record.threads[0]
        .holds_under
        .push(Channel::Deliberate);

    let mut other_writer = artifact();
    other_writer.record.threads[0].writer = WriterId::new("familiar:self");

    let mut extra_thread = artifact();
    let mut added = extra_thread.record.threads[0].clone();
    added.writer = WriterId::new("familiar:self");
    extra_thread.record.threads.push(added);

    for (label, edited) in [
        ("an extra channel", extra_channel),
        ("another writer", other_writer),
        ("an extra thread", extra_thread),
    ] {
        let error = import_weave(edited, pattern()).unwrap_err();
        assert!(
            matches!(
                error,
                PortabilityError::Weave(WeaveError::HashMismatch { .. })
            ),
            "{label}: got {error:?}"
        );
    }
}
