//! Non-R4 public API, display, and trait coverage for `coven-threads-core` (#109).
//!
//! Exercises public methods and trait implementations across `ids`, `fray`,
//! `weave`, `manifest`, `surface_regions`, `approval`, and `audit` using
//! synthetic fixtures only.

use std::collections::BTreeSet;
use std::time::Duration;

use coven_threads_core::{
    check_owner_attested_close, manifest_entry_hash, AllSurfacesHoldOnChannels, ApprovalPath,
    ApprovalPathKind, AttestationMethod, AuditEventType, CandidateIdentityContext,
    CandidateIdentityFact, CandidateIdentityFacts, Channel, CommittedAuditRow, CovenId, EventRef,
    FamiliarId, FrayOrSnap, FrayReason, HashAlgo, HashManifest, IdentityAwarePattern, IdentityFact,
    IdentityInvariantSet, ManifestId, MaterializedDiff, OwnerAttestation,
    OwnerAttestedCloseAuditDetail, OwnerAttestedCloseRefusal, ProposalId,
    ProposalWindowAuditDetail, SnapReason, Strand, StrandId, StrandKind, SurfaceDiff, SurfaceId,
    SurfaceRegionId, SurfaceRegionRegistry, TensionState, Thread, ThreadId, UnresolvedEligibility,
    VetoWindow, WardAuditRecord, Weave, WeaveCoherence, WeaveError, WeaveId, WriterId,
    APPLY_INTENT_DECISION_TAG,
};
use time::{macros::datetime, OffsetDateTime};

const OWNER: &str = "owner:synthetic-coverage";
const REPLAY_HASH_HEX: &str = "1111111111111111111111111111111111111111111111111111111111111111";
const EVIDENCE_SHA256: &str = "2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a";
const STAGED_AT: OffsetDateTime = datetime!(2026-11-01 00:00:00 UTC);
const DEADLINE: OffsetDateTime = datetime!(2026-11-01 01:00:00 UTC);
const AFTER_DEADLINE: OffsetDateTime = datetime!(2026-11-02 00:00:00 UTC);

fn sample_strands() -> Vec<Strand> {
    vec![
        Strand::ContentHash {
            id: StrandId::new(),
            algorithm: HashAlgo::Blake3,
            value: vec![0x11; 32],
        },
        Strand::ManifestEntry {
            id: StrandId::new(),
            manifest_id: ManifestId::new(),
            entry_hash: vec![0x22; 32],
        },
        Strand::SerializationMarker {
            id: StrandId::new(),
            format_version: "0.1.0".into(),
            contract_hash: vec![0x33; 32],
        },
    ]
}

fn sample_thread(surface: &str, writer: &str) -> Thread {
    Thread {
        id: ThreadId::new(),
        surface: SurfaceId::new(surface),
        writer: WriterId::new(writer),
        strands: sample_strands(),
        holds_under: vec![Channel::Forced, Channel::Serialization, Channel::Mutation],
        created_at: STAGED_AT,
        tension: TensionState::Holds,
    }
}

#[test]
fn ids_default_and_display_cover_all_ten_newtypes() {
    let strand = StrandId::default();
    let thread = ThreadId::default();
    let weave = WeaveId::default();
    let familiar = FamiliarId::default();
    let coven = CovenId::default();
    let manifest = ManifestId::default();
    let proposal = ProposalId::default();

    assert_eq!(strand.to_string(), strand.0.to_string());
    assert_eq!(thread.to_string(), thread.0.to_string());
    assert_eq!(weave.to_string(), weave.0.to_string());
    assert_eq!(familiar.to_string(), familiar.0.to_string());
    assert_eq!(coven.to_string(), coven.0.to_string());
    assert_eq!(manifest.to_string(), manifest.0.to_string());
    assert_eq!(proposal.to_string(), proposal.0.to_string());

    let surface = SurfaceId::new("SOUL.md");
    let writer = WriterId::new(OWNER);
    let event_ref = EventRef::new("ward.audit/42");
    assert_eq!(surface.to_string(), surface.as_str());
    assert_eq!(writer.to_string(), writer.as_str());
    assert_eq!(event_ref.to_string(), event_ref.as_str());
}

#[test]
fn fray_and_snap_display_and_commitment_bytes_distinguish_all_variants() {
    let not_covered = FrayOrSnap::NotCovered {
        channel: Channel::Deliberate,
    };
    let frayed = FrayOrSnap::Frayed {
        strand: Some(StrandId::new()),
        channel: Channel::Mutation,
        reason: FrayReason::ContentHashMismatch,
    };
    let snapped = FrayOrSnap::Snapped {
        channel: Channel::Forced,
        reason: SnapReason::Revoked,
    };
    assert!(not_covered.to_string().contains("Deliberate"));
    assert!(frayed.to_string().contains("ContentHashMismatch"));
    assert!(snapped.to_string().contains("Revoked"));

    // Every FrayReason variant must produce a distinct weave_hash commitment.
    let fray_reasons = [
        FrayReason::ContentHashMismatch,
        FrayReason::SignatureInvalid,
        FrayReason::ManifestEntryMismatch,
        FrayReason::AuditTrailUnverifiable,
        FrayReason::RequiredStrandMissing {
            kind: StrandKind::SerializationMarker,
        },
        FrayReason::SerializationMarkerMismatch,
        FrayReason::Other("synthetic-fray".into()),
    ];
    let mut hashes = BTreeSet::new();
    for reason in fray_reasons {
        let mut t = sample_thread("SOUL.md", OWNER);
        t.fray(None, Channel::Mutation, reason, STAGED_AT);
        let w = Weave::new(
            WeaveId::new(),
            FamiliarId::new(),
            vec![t],
            Box::new(AllSurfacesHoldOnChannels::rfc0001_floor()),
            None,
        )
        .unwrap();
        assert!(hashes.insert(w.weave_hash().to_vec()));
    }

    // Every SnapReason variant must also produce a distinct weave_hash commitment.
    let snap_reasons = [
        SnapReason::Revoked,
        SnapReason::MultipleStrandFray,
        SnapReason::PatternBroken,
        SnapReason::Other("synthetic-snap".into()),
    ];
    for reason in snap_reasons {
        let mut t = sample_thread("SOUL.md", OWNER);
        t.snap(Channel::Mutation, reason, STAGED_AT);
        let w = Weave::new(
            WeaveId::new(),
            FamiliarId::new(),
            vec![t],
            Box::new(AllSurfacesHoldOnChannels::rfc0001_floor()),
            None,
        )
        .unwrap();
        assert!(hashes.insert(w.weave_hash().to_vec()));
    }
    assert_eq!(hashes.len(), 11);
}

#[test]
fn weave_accessors_context_evaluation_and_error_display() {
    let invariants = IdentityInvariantSet::compile([
        "familiar.name == 'SyntheticCoverage'",
        "familiar.person == 'SyntheticOwner'",
    ])
    .unwrap();
    let threads: Vec<Thread> = ["SOUL.md", "IDENTITY.md", "MEMORY.md", "ward.toml"]
        .into_iter()
        .map(|s| sample_thread(s, OWNER))
        .collect();
    let mut weave = Weave::new(
        WeaveId::new(),
        FamiliarId::new(),
        threads,
        Box::new(IdentityAwarePattern {
            structural: Box::new(AllSurfacesHoldOnChannels::rfc0001_floor()),
            invariants,
        }),
        Some(CovenId::default()),
    )
    .unwrap();

    let ids: Vec<ThreadId> = weave.thread_ids().collect();
    assert_eq!(ids.len(), 4);
    assert!(weave.covers_surface(&SurfaceId::new("SOUL.md")));
    assert!(!weave.covers_surface(&SurfaceId::new("MISSING.md")));
    assert!(weave
        .thread_for(&SurfaceId::new("SOUL.md"), &WriterId::new(OWNER))
        .is_some());
    assert!(weave
        .thread_for(&SurfaceId::new("SOUL.md"), &WriterId::new("other"))
        .is_none());

    let descriptor = weave.describe_pattern();
    assert!(descriptor.name.starts_with("identity-aware("));

    let commitment = [0x7a; 32];
    let ctx = CandidateIdentityContext {
        candidate_commitment: commitment,
        facts: CandidateIdentityFacts::try_new(
            commitment,
            vec![
                CandidateIdentityFact {
                    fact: IdentityFact::Name,
                    value: "SyntheticCoverage".into(),
                },
                CandidateIdentityFact {
                    fact: IdentityFact::Person,
                    value: "SyntheticOwner".into(),
                },
            ],
        )
        .unwrap(),
    };
    assert_eq!(
        weave.coherence_with_context(Some(&ctx)),
        WeaveCoherence::Coherent
    );
    assert!(matches!(
        weave.coherence_with_context(None),
        WeaveCoherence::Broken { .. }
    ));

    // WeaveError::Display across all 3 variants.
    let dup_err = Weave::new(
        WeaveId::new(),
        FamiliarId::new(),
        vec![
            sample_thread("SOUL.md", OWNER),
            sample_thread("SOUL.md", OWNER),
        ],
        Box::new(AllSurfacesHoldOnChannels::rfc0001_floor()),
        None,
    )
    .unwrap_err();
    assert!(matches!(dup_err, WeaveError::DuplicateThread { .. }));
    assert!(dup_err.to_string().contains("duplicate thread"));

    let topo_err = weave
        .update_threads(|ts| {
            ts[0].surface = SurfaceId::new("REBOUND.md");
        })
        .unwrap_err();
    assert_eq!(topo_err, WeaveError::TopologyChanged);
    assert!(topo_err.to_string().contains("authority topology"));

    let mut record = weave.to_record();
    record.weave_hash[0] ^= 0xff;
    let hash_err = Weave::from_record(record, Box::new(AllSurfacesHoldOnChannels::rfc0001_floor()))
        .unwrap_err();
    assert!(matches!(hash_err, WeaveError::HashMismatch { .. }));
    assert!(hash_err.to_string().contains("weave hash mismatch"));
}

#[test]
fn manifest_entry_hash_separates_surfaces_and_manifest_lookup_works() {
    let soul = SurfaceId::new("SOUL.md");
    let identity = SurfaceId::new("IDENTITY.md");
    let same_content = b"identical-synthetic-bytes";

    assert_ne!(
        manifest_entry_hash(&soul, same_content),
        manifest_entry_hash(&identity, same_content),
        "identical content on different surfaces must hash differently"
    );
    assert_ne!(
        manifest_entry_hash(&soul, same_content),
        manifest_entry_hash(&soul, b"other-synthetic-bytes")
    );

    let mut manifest = HashManifest::new(ManifestId::default());
    let recorded = manifest.record(soul.clone(), same_content);
    assert_eq!(manifest.entry(&soul), Some(recorded.as_slice()));
    assert_eq!(manifest.entry(&identity), None);
}

#[test]
fn surface_regions_and_approval_helpers_cover_display_debug_and_accessors() {
    let diff = MaterializedDiff::try_new(vec![
        SurfaceDiff {
            surface: SurfaceId::new("TOOLS.md"),
            before: Some(b"v1".to_vec()),
            after: Some(b"v2".to_vec()),
        },
        SurfaceDiff {
            surface: SurfaceId::new("notes/extra.md"),
            before: None,
            after: Some(b"added".to_vec()),
        },
    ])
    .unwrap();
    assert!(diff.for_surface(&SurfaceId::new("TOOLS.md")).is_some());
    assert!(diff.for_surface(&SurfaceId::new("ABSENT.md")).is_none());
    assert_eq!(diff.modified_surfaces().count(), 2);

    let registry = SurfaceRegionRegistry::default_registry();
    let debug = format!("{registry:?}");
    assert!(debug.contains("SurfaceRegionRegistry"));
    assert!(debug.contains("predicate_count"));

    let region_id = SurfaceRegionId::new("tool_defaults");
    assert_eq!(region_id.to_string(), "tool_defaults");

    assert_eq!(ApprovalPathKind::AutoRegression.display_label(), "auto");
    assert_eq!(
        ApprovalPathKind::FamiliarCoherence.display_label(),
        "familiar_review"
    );
    assert_eq!(
        ApprovalPathKind::HumanApproval.display_label(),
        "human_review"
    );
    assert_eq!(
        ApprovalPathKind::HumanApprovalWithRationale.display_label(),
        "human_required"
    );

    let veto = VetoWindow::new(Duration::from_secs(600), Duration::from_secs(60));
    assert!(!ApprovalPath::AutoRegression { veto: None }.has_veto_window());
    assert!(ApprovalPath::AutoRegression { veto: None }
        .veto_window()
        .is_none());
    assert!(ApprovalPath::AutoRegression {
        veto: Some(veto.clone())
    }
    .has_veto_window());
    assert_eq!(
        ApprovalPath::FamiliarCoherence { veto: veto.clone() }.veto_window(),
        Some(&veto)
    );
    assert!(!ApprovalPath::HumanApproval.has_veto_window());
    assert!(ApprovalPath::HumanApprovalWithRationale
        .veto_window()
        .is_none());
}

#[test]
fn audit_event_tags_apply_helpers_and_owner_close_refusal_rules_and_display() {
    let tags = [
        (AuditEventType::ProposalSubmitted, "proposal_submitted"),
        (
            AuditEventType::ProposalWindowOpened,
            "proposal_window_opened",
        ),
        (AuditEventType::ProposalApproved, "proposal_approved"),
        (AuditEventType::ProposalRejected, "proposal_rejected"),
        (AuditEventType::ProposalVetoed, "proposal_vetoed"),
        (AuditEventType::WardUpdated, "ward_updated"),
        (AuditEventType::MemoryEntryAdmitted, "memory_entry_admitted"),
        (
            AuditEventType::PrincipalAuthorizedWrite,
            "principal_authorized_write",
        ),
        (AuditEventType::ValidationVerdict, "validation_verdict"),
        (AuditEventType::CompactionLedger, "compaction_ledger"),
        (AuditEventType::ApplyAudit, "apply_audit"),
        (
            AuditEventType::ProposalOutcomeUnresolved,
            "proposal_outcome_unresolved",
        ),
    ];
    for (event, tag) in tags {
        assert_eq!(event.tag(), tag);
    }

    let familiar_id = FamiliarId::default();
    let apply_with_prev = WardAuditRecord::for_apply(
        familiar_id,
        &[0xaa; 32],
        SurfaceId::new("TOOLS.md"),
        "tier_2",
        Some(&[0x12; 32]),
        Some(&[0x34; 32]),
        64,
        Some(Channel::Mutation),
        STAGED_AT,
        AFTER_DEADLINE,
    );
    assert_eq!(
        apply_with_prev.apply_prev_sha256_hex(),
        Some("12".repeat(32))
    );
    assert_eq!(apply_with_prev.apply_bytes_written(), Some(64));

    let apply_without_prev = WardAuditRecord::for_apply(
        familiar_id,
        &[0xaa; 32],
        SurfaceId::new("TOOLS.md"),
        "tier_2",
        None,
        Some(&[0x34; 32]),
        12,
        None,
        STAGED_AT,
        AFTER_DEADLINE,
    );
    assert_eq!(apply_without_prev.apply_prev_sha256_hex(), None);
    assert_eq!(apply_without_prev.apply_bytes_written(), Some(12));

    let non_apply = WardAuditRecord::for_ward_updated(
        familiar_id,
        "1.0.0",
        &[0xaa; 32],
        "principal:2026-11-01:coverage",
        STAGED_AT,
    );
    assert_eq!(non_apply.apply_prev_sha256_hex(), None);
    assert_eq!(non_apply.apply_bytes_written(), None);

    // Exercise every OwnerAttestedCloseRefusal variant's rule() and Display via check_owner_attested_close.
    let proposal_id = ProposalId::default();
    let owner_id = WriterId::new(OWNER);
    let make_row =
        |event_type: AuditEventType, decision: &str, detail: Option<String>| WardAuditRecord {
            event_type,
            proposal_id: Some(proposal_id),
            familiar_id,
            ward_version: None,
            ward_hash: vec![0xaa; 32],
            tier: None,
            decision: decision.into(),
            approver: None,
            diff_hash: None,
            detail,
            files_touched: vec![SurfaceId::new("TOOLS.md")],
            channel: Some(Channel::Mutation),
            thread_id: None,
            submitted_at: STAGED_AT,
            decided_at: STAGED_AT,
        };
    let open_detail = serde_json::to_string(&ProposalWindowAuditDetail {
        approval_path_label: "familiar_review".into(),
        deadline: DEADLINE,
        earliest_close: STAGED_AT + time::Duration::minutes(1),
        evidence_replay_hash_hex: REPLAY_HASH_HEX.into(),
        affected_regions: vec![],
    })
    .unwrap();
    let sub = make_row(AuditEventType::ProposalSubmitted, "submitted", None);
    let open = make_row(
        AuditEventType::ProposalWindowOpened,
        "opened",
        Some(open_detail),
    );
    let intent = make_row(
        AuditEventType::ValidationVerdict,
        APPLY_INTENT_DECISION_TAG,
        Some(r#"{"synthetic":"intent"}"#.into()),
    );
    let base_att = || {
        OwnerAttestation::new(
            proposal_id,
            owner_id.clone(),
            AttestationMethod::OwnerCommand,
            EVIDENCE_SHA256.into(),
            REPLAY_HASH_HEX.into(),
            UnresolvedEligibility::InterruptedApply,
            true,
            false,
            STAGED_AT,
            None,
        )
    };
    let valid_close = WardAuditRecord::for_owner_attested_close(
        familiar_id,
        &[0xaa; 32],
        vec![SurfaceId::new("TOOLS.md")],
        Some(Channel::Mutation),
        base_att(),
        "synthetic rationale".into(),
        STAGED_AT,
        AFTER_DEADLINE,
    )
    .unwrap();

    let assert_refusal = |err: OwnerAttestedCloseRefusal, expected_rule: &str| {
        assert_eq!(err.rule(), expected_rule);
        assert!(!err.to_string().is_empty());
    };

    // InvalidRecord fallback ("R") + R1..R6.
    assert_refusal(
        check_owner_attested_close(&non_apply, &[], &owner_id).unwrap_err(),
        "R",
    );
    let mut r1 = valid_close.clone();
    r1.decision = "applied".into();
    assert_refusal(
        check_owner_attested_close(&r1, &[], &owner_id).unwrap_err(),
        "R1",
    );

    let mut r2_detail = OwnerAttestedCloseAuditDetail::new(base_att(), "ok".into());
    r2_detail.replay_hash_matched = Some(false);
    let mut r2 = valid_close.clone();
    r2.detail = Some(serde_json::to_string(&r2_detail).unwrap());
    assert_refusal(
        check_owner_attested_close(&r2, &[], &owner_id).unwrap_err(),
        "R2",
    );

    let mut r3 = valid_close.clone();
    r3.approver = Some(WriterId::new("owner:other"));
    assert_refusal(
        check_owner_attested_close(&r3, &[], &owner_id).unwrap_err(),
        "R3",
    );

    let mut r4 = valid_close.clone();
    r4.proposal_id = Some(ProposalId::default());
    assert_refusal(
        check_owner_attested_close(&r4, &[], &owner_id).unwrap_err(),
        "R4",
    );

    let mut r5 = valid_close.clone();
    r5.detail = None;
    assert_refusal(
        check_owner_attested_close(&r5, &[], &owner_id).unwrap_err(),
        "R5",
    );

    let mut r6_att = base_att();
    r6_att.apply_intent_present = false;
    r6_att.applying_sidecar_retained = false;
    let mut r6 = valid_close.clone();
    r6.detail = Some(
        serde_json::to_string(&OwnerAttestedCloseAuditDetail::new(r6_att, "ok".into())).unwrap(),
    );
    assert_refusal(
        check_owner_attested_close(&r6, &[], &owner_id).unwrap_err(),
        "R6",
    );

    // H1 NoWindow & DuplicateOpening.
    assert_refusal(
        check_owner_attested_close(&valid_close, &[], &owner_id).unwrap_err(),
        "H1",
    );
    assert_refusal(
        check_owner_attested_close(
            &valid_close,
            &[
                CommittedAuditRow::new(1, open.clone()),
                CommittedAuditRow::new(2, open.clone()),
            ],
            &owner_id,
        )
        .unwrap_err(),
        "H1",
    );

    // H2 ExistingTerminal & ApplyEvidence.
    let veto = make_row(AuditEventType::ProposalVetoed, "vetoed", None);
    assert_refusal(
        check_owner_attested_close(
            &valid_close,
            &[
                CommittedAuditRow::new(1, sub.clone()),
                CommittedAuditRow::new(2, open.clone()),
                CommittedAuditRow::new(3, veto),
            ],
            &owner_id,
        )
        .unwrap_err(),
        "H2",
    );
    let mut orphan_apply = apply_with_prev;
    orphan_apply.proposal_id = Some(proposal_id);
    assert_refusal(
        check_owner_attested_close(
            &valid_close,
            &[
                CommittedAuditRow::new(1, sub.clone()),
                CommittedAuditRow::new(2, open.clone()),
                CommittedAuditRow::new(3, orphan_apply),
            ],
            &owner_id,
        )
        .unwrap_err(),
        "H2",
    );

    // H3 OpeningBindingMismatch.
    let mut h3_close = valid_close.clone();
    h3_close.ward_hash = vec![0xbb; 32];
    assert_refusal(
        check_owner_attested_close(
            &h3_close,
            &[
                CommittedAuditRow::new(1, sub.clone()),
                CommittedAuditRow::new(2, open.clone()),
            ],
            &owner_id,
        )
        .unwrap_err(),
        "H3",
    );

    // H4 WindowLive.
    let mut h4_close = valid_close.clone();
    h4_close.decided_at = STAGED_AT + time::Duration::minutes(5);
    assert_refusal(
        check_owner_attested_close(
            &h4_close,
            &[
                CommittedAuditRow::new(1, sub.clone()),
                CommittedAuditRow::new(2, open.clone()),
            ],
            &owner_id,
        )
        .unwrap_err(),
        "H4",
    );

    // H5 SubmissionMismatch.
    assert_refusal(
        check_owner_attested_close(
            &valid_close,
            &[CommittedAuditRow::new(2, open.clone())],
            &owner_id,
        )
        .unwrap_err(),
        "H5",
    );

    // H6 ContradictoryIntent.
    assert_refusal(
        check_owner_attested_close(
            &valid_close,
            &[
                CommittedAuditRow::new(1, sub.clone()),
                CommittedAuditRow::new(2, open.clone()),
            ],
            &owner_id,
        )
        .unwrap_err(),
        "H6",
    );

    // H7 NonOwner.
    assert_refusal(
        check_owner_attested_close(
            &valid_close,
            &[
                CommittedAuditRow::new(1, sub.clone()),
                CommittedAuditRow::new(2, open.clone()),
                CommittedAuditRow::new(3, intent),
            ],
            &WriterId::new("owner:different"),
        )
        .unwrap_err(),
        "H7",
    );

    // H8 ReceiptAfterMarker.
    let pre_marker_att = OwnerAttestation::new(
        proposal_id,
        owner_id.clone(),
        AttestationMethod::OwnerCommand,
        EVIDENCE_SHA256.into(),
        REPLAY_HASH_HEX.into(),
        UnresolvedEligibility::PreMarkerHistory,
        false,
        false,
        STAGED_AT,
        Some(0),
    );
    let h8_close = WardAuditRecord::for_owner_attested_close(
        familiar_id,
        &[0xaa; 32],
        vec![SurfaceId::new("TOOLS.md")],
        Some(Channel::Mutation),
        pre_marker_att,
        "synthetic pre-marker rationale".into(),
        STAGED_AT,
        AFTER_DEADLINE,
    )
    .unwrap();
    assert_refusal(
        check_owner_attested_close(
            &h8_close,
            &[
                CommittedAuditRow::new(1, sub),
                CommittedAuditRow::new(2, open),
            ],
            &owner_id,
        )
        .unwrap_err(),
        "H8",
    );

    // MalformedHistory ("H").
    let bad_open = make_row(AuditEventType::ProposalWindowOpened, "opened", None);
    assert_refusal(
        check_owner_attested_close(
            &valid_close,
            &[CommittedAuditRow::new(2, bad_open)],
            &owner_id,
        )
        .unwrap_err(),
        "H",
    );
}
