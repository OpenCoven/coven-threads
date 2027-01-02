//! Crate-local promotion seam conformance (threads-bv2).
//! Maps docs/seam-promotion-write-contract.md §§2–5 to public contracts.
//! Synthetic fixtures only. No daemon admission, authorization, provenance
//! resolution, persistence, or end-to-end claim is made here.
//!
//! Honest scope note (§5.1): crate-level `MemoryEntryAdmissionAuditDetail`
//! validates shape (`entry_hash` length + non-blank `source_attestation`),
//! but does not resolve audit referents or carry `principal_authorization`
//! (RFC-053/055/056/066/070 remain R4/daemon-owned runtime obligations).

use coven_threads_core::{
    check_owner_attested_close, evidence_replay_hash, validate_fail_closed,
    AllSurfacesHoldOnChannels, ApprovalPath, AttestationMethod, AuditEventType,
    CandidateIdentityFact, CandidateIdentityFacts, Channel, CommittedAuditRow, FamiliarId,
    FrayOrSnap, FrayReason, HashAlgo, IdentityFact, IdentityInvariantSet, ManifestId,
    MaterializedDiff, MutationRequest, OutputFormatRegion, OwnerAttestation, PatternDescriptor,
    PatternPredicate, ProposalApprovalAuditDetail, ProposalClassification, ProposalId,
    ProposalWindowAuditDetail, ProposalWindowCloseAuditDetail, RejectReason, SnapReason, Strand,
    StrandId, SurfaceDiff, SurfaceId, SurfaceRegionRegistry, TensionState, Thread, ThreadId,
    UnresolvedEligibility, Verdict, VetoWindow, WardAuditRecord, Weave, WeaveCoherence, WeaveError,
    WeaveId, WindowCloseReason, WriterId, APPLY_INTENT_DECISION_TAG, WARD_AUDIT_SCHEMA_SQL,
};
use rusqlite::{params, Connection};
use std::time::Duration;
use time::{macros::datetime, OffsetDateTime};

const SURFACE: &str = "notes/synthetic-entry.md";
const WRITER: &str = "familiar:synthetic-promotion";
const PRINCIPAL: &str = "principal:synthetic-owner";
const FLOOR: [&str; 4] = ["SOUL.md", "IDENTITY.md", "MEMORY.md", "ward.toml"];
const REPLAY_HASH_HEX: &str = "1111111111111111111111111111111111111111111111111111111111111111";
const EVIDENCE_SHA256: &str = "2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a";
const STAGED_AT: OffsetDateTime = datetime!(2026-11-01 00:00:00 UTC);
const DEADLINE: OffsetDateTime = datetime!(2026-11-01 01:00:00 UTC);
const AFTER_DEADLINE: OffsetDateTime = datetime!(2026-11-02 00:00:00 UTC);

fn thread() -> Thread {
    Thread {
        id: ThreadId::new(),
        surface: SurfaceId::new(SURFACE),
        writer: WriterId::new(WRITER),
        strands: vec![],
        holds_under: vec![Channel::Deliberate],
        created_at: OffsetDateTime::UNIX_EPOCH,
        tension: TensionState::Holds,
    }
}

fn floor_strands() -> Vec<Strand> {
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

fn floor_thread(surface: &str, writer: &str) -> Thread {
    Thread {
        id: ThreadId::new(),
        surface: SurfaceId::new(surface),
        writer: WriterId::new(writer),
        strands: floor_strands(),
        holds_under: vec![Channel::Forced, Channel::Serialization, Channel::Mutation],
        created_at: OffsetDateTime::UNIX_EPOCH,
        tension: TensionState::Holds,
    }
}

fn request() -> MutationRequest {
    MutationRequest {
        surface: SurfaceId::new(SURFACE),
        writer: WriterId::new(WRITER),
        channel: Channel::Deliberate,
        identity_context: None,
    }
}

fn weave(thread: Thread, pattern: Box<dyn PatternPredicate>) -> Weave {
    Weave::new(
        WeaveId::new(),
        FamiliarId::new(),
        vec![thread],
        pattern,
        None,
    )
    .unwrap()
}

fn coherent_pattern() -> Box<dyn PatternPredicate> {
    Box::new(AllSurfacesHoldOnChannels {
        name: "synthetic-promotion".into(),
        surfaces: vec![SurfaceId::new(SURFACE)],
        channels: vec![Channel::Deliberate],
    })
}

fn assert_reject(weave: &Weave, request: &MutationRequest, reason: RejectReason) {
    let verdict = validate_fail_closed(weave, request);
    assert!(!verdict.permits_write());
    assert!(!verdict.requires_staging());
    assert_eq!(verdict, Verdict::Reject { reason });
}

fn rfc3339(at: OffsetDateTime) -> String {
    at.format(&time::format_description::well_known::Rfc3339)
        .unwrap()
}

fn fresh_v030_store() -> Connection {
    let conn = Connection::open_in_memory().unwrap();
    conn.execute_batch(WARD_AUDIT_SCHEMA_SQL).unwrap();
    conn
}

fn channel_tag(channel: Channel) -> &'static str {
    match channel {
        Channel::Deliberate => "deliberate",
        Channel::Forced => "forced",
        Channel::Serialization => "serialization",
        Channel::Mutation => "mutation",
    }
}

fn insert_audit_row(conn: &Connection, record: &WardAuditRecord) -> rusqlite::Result<i64> {
    let files = serde_json::to_string(&record.files_touched).unwrap();
    conn.execute(
        "INSERT INTO ward_audit (
            event_type, proposal_id, familiar_id, ward_version, ward_hash, tier,
            decision, approver, diff_hash, detail, files_touched, channel, thread_id,
            submitted_at, decided_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
        params![
            record.event_type.tag(),
            record.proposal_id.map(|id| id.0.to_string()),
            record.familiar_id.0.to_string(),
            record.ward_version,
            record.ward_hash,
            record.tier,
            record.decision,
            record.approver.as_ref().map(WriterId::as_str),
            record.diff_hash,
            record.detail,
            files,
            record.channel.map(channel_tag),
            record.thread_id.map(|id| id.0.to_string()),
            rfc3339(record.submitted_at),
            rfc3339(record.decided_at),
        ],
    )?;
    Ok(conn.last_insert_rowid())
}

#[test]
fn unknown_surface_is_rejected() {
    let w = weave(thread(), coherent_pattern());
    let mut r = request();
    r.surface = SurfaceId::new("notes/unregistered.md");
    assert_reject(
        &w,
        &r,
        RejectReason::UnknownSurface {
            surface: r.surface.clone(),
        },
    );
}

#[test]
fn unbound_writer_is_rejected() {
    let w = weave(thread(), coherent_pattern());
    let mut r = request();
    r.writer = WriterId::new("familiar:unbound-synthetic");
    assert_reject(
        &w,
        &r,
        RejectReason::WriterNotBound {
            surface: r.surface.clone(),
            writer: r.writer.clone(),
        },
    );
}

#[test]
fn deliberate_requires_explicit_thread_coverage() {
    let mut t = thread();
    t.holds_under = vec![Channel::Mutation];
    let id = t.id;
    assert_reject(
        &weave(t, coherent_pattern()),
        &request(),
        RejectReason::ChannelNotCovered {
            thread: id,
            channel: Channel::Deliberate,
        },
    );
}

#[test]
fn snapped_thread_is_rejected() {
    let mut t = thread();
    t.snap(
        Channel::Deliberate,
        SnapReason::Revoked,
        OffsetDateTime::UNIX_EPOCH,
    );
    let id = t.id;
    assert_reject(
        &weave(t, coherent_pattern()),
        &request(),
        RejectReason::ThreadSnapped {
            thread: id,
            reason: SnapReason::Revoked,
        },
    );
}

// Synthetic external predicates exercise the public validator boundary for
// outcomes not supplied by the structural predicate. Descriptors never decide.
#[derive(Debug)]
enum FixturePredicate {
    Broken,
    Degraded,
    Panics,
}
impl PatternPredicate for FixturePredicate {
    fn coherent(&self, _: &[Thread]) -> WeaveCoherence {
        match self {
            Self::Broken => WeaveCoherence::Broken {
                reason: "synthetic broken pattern".into(),
            },
            Self::Degraded => WeaveCoherence::Degraded {
                degraded_surfaces: vec![SurfaceId::new(SURFACE)],
                reason: "synthetic degraded surface".into(),
            },
            Self::Panics => panic!("synthetic predicate panic"),
        }
    }
    fn describe(&self) -> PatternDescriptor {
        panic!("validator must not use a descriptor as authority")
    }
}

#[test]
fn broken_pattern_is_rejected() {
    assert_reject(
        &weave(thread(), Box::new(FixturePredicate::Broken)),
        &request(),
        RejectReason::WeaveBroken {
            reason: "synthetic broken pattern".into(),
        },
    );
}

#[test]
fn degraded_target_is_rejected() {
    assert_reject(
        &weave(thread(), Box::new(FixturePredicate::Degraded)),
        &request(),
        RejectReason::SurfaceDegraded {
            surface: SurfaceId::new(SURFACE),
            reason: "synthetic degraded surface".into(),
        },
    );
}

#[test]
fn panicking_validator_is_rejected() {
    assert_reject(
        &weave(thread(), Box::new(FixturePredicate::Panics)),
        &request(),
        RejectReason::ValidatorPanic {
            diagnostic: "synthetic predicate panic".into(),
        },
    );
}

#[test]
fn healthy_proposal_eligible_thread_permits_at_the_crate_boundary() {
    let t = thread();
    let id = t.id;
    assert_eq!(
        validate_fail_closed(&weave(t, coherent_pattern()), &request()),
        Verdict::Permit { thread: id }
    );
}

#[test]
fn frayed_proposal_eligible_thread_stages_without_permitting() {
    let mut t = thread();
    t.fray(
        None,
        Channel::Deliberate,
        FrayReason::ContentHashMismatch,
        OffsetDateTime::UNIX_EPOCH,
    );
    let id = t.id;
    let verdict = validate_fail_closed(&weave(t, coherent_pattern()), &request());
    assert!(!verdict.permits_write());
    assert!(verdict.requires_staging());
    assert_eq!(
        verdict,
        Verdict::DegradeToProposal {
            thread: id,
            fray: FrayOrSnap::Frayed {
                strand: None,
                channel: Channel::Deliberate,
                reason: FrayReason::ContentHashMismatch,
            },
        }
    );
}

#[test]
fn admission_record_round_trips_and_distinguishes_deliberate_channel() {
    let familiar = FamiliarId::new();
    let records: Vec<_> = [Some(Channel::Deliberate), Some(Channel::Mutation), None]
        .into_iter()
        .map(|channel| {
            let record = WardAuditRecord::for_memory_entry_admitted(
                familiar,
                &[0x11; 32],
                &[0x22; 32],
                "ward_updated:synthetic-anchor",
                channel,
                OffsetDateTime::UNIX_EPOCH,
            );
            let json = serde_json::to_string(&record).unwrap();
            let decoded: WardAuditRecord = serde_json::from_str(&json).unwrap();
            assert_eq!(decoded, record);
            assert_eq!(decoded.event_type, AuditEventType::MemoryEntryAdmitted);
            assert_eq!(decoded.channel, channel);
            record
        })
        .collect();
    assert_ne!(records[0], records[1]);
    assert_ne!(records[0], records[2]);
}

#[test]
fn deliberate_channel_does_not_select_an_approval_ceremony() {
    let veto = VetoWindow::new(Duration::from_secs(60), Duration::from_secs(10));
    let paths = [
        ApprovalPath::AutoRegression { veto: None },
        ApprovalPath::AutoRegression {
            veto: Some(veto.clone()),
        },
        ApprovalPath::FamiliarCoherence { veto },
        ApprovalPath::HumanApproval,
        ApprovalPath::HumanApprovalWithRationale,
    ];
    for path in paths {
        let classification = ProposalClassification {
            proposal_id: ProposalId::new(),
            familiar_id: FamiliarId::new(),
            channel: Channel::Deliberate,
            affected_surfaces: vec![SurfaceId::new(SURFACE)],
            affected_regions: vec![],
            path_tier_floor: 2,
            approval_path: path.clone(),
            evidence_replay_hash: [0x33; 32],
            classified_at: OffsetDateTime::UNIX_EPOCH,
        };
        let json = serde_json::to_value(&classification).unwrap();
        let decoded: ProposalClassification = serde_json::from_value(json).unwrap();
        assert_eq!(decoded, classification);
        assert_eq!(decoded.channel, Channel::Deliberate);
        assert_eq!(decoded.approval_path, path);
    }
}

// ---------------------------------------------------------------------------
// Expanded §§2–5 conformance rows (Val decisions & seam-contract matrix)
// ---------------------------------------------------------------------------

/// §2 (Channel coverage — threads-7gw) & §3.2: Protected Tier-0 surfaces do not
/// carry `Channel::Deliberate` in the RFC-0001 §4.1 floor, so promotion writes
/// fail at the earliest gate (`ChannelNotCovered` for principal, `WriterNotBound`
/// for familiar), even if the protected thread is frayed.
#[test]
fn tier0_protected_surfaces_refuse_deliberate_at_earliest_gate() {
    let floor_pattern = AllSurfacesHoldOnChannels::rfc0001_floor();
    assert!(!floor_pattern.channels.contains(&Channel::Deliberate));

    let mut threads: Vec<Thread> = FLOOR
        .into_iter()
        .map(|s| floor_thread(s, PRINCIPAL))
        .collect();
    // Even if SOUL.md is frayed, uncovered Channel::Deliberate must reject at
    // ChannelNotCovered rather than degrading to a proposal.
    let strand_id = threads[0].strands[0].id();
    threads[0].fray(
        Some(strand_id),
        Channel::Mutation,
        FrayReason::ContentHashMismatch,
        OffsetDateTime::UNIX_EPOCH,
    );
    let weave = Weave::new(
        WeaveId::new(),
        FamiliarId::new(),
        threads,
        Box::new(floor_pattern),
        None,
    )
    .unwrap();

    for surface in FLOOR {
        let surface_id = SurfaceId::new(surface);
        let thread_id = weave
            .thread_for(&surface_id, &WriterId::new(PRINCIPAL))
            .unwrap()
            .id;
        assert_reject(
            &weave,
            &MutationRequest {
                surface: surface_id.clone(),
                writer: WriterId::new(PRINCIPAL),
                channel: Channel::Deliberate,
                identity_context: None,
            },
            RejectReason::ChannelNotCovered {
                thread: thread_id,
                channel: Channel::Deliberate,
            },
        );
        assert_reject(
            &weave,
            &MutationRequest {
                surface: surface_id.clone(),
                writer: WriterId::new(WRITER),
                channel: Channel::Deliberate,
                identity_context: None,
            },
            RejectReason::WriterNotBound {
                surface: surface_id,
                writer: WriterId::new(WRITER),
            },
        );
    }
}

/// §2 (Migration hazard): `holds_under` is committed into each thread's weave leaf,
/// so granting `Channel::Deliberate` changes `weave_hash` and invalidates an old
/// `WeaveRecord` with `WeaveError::HashMismatch`.
#[test]
fn adding_deliberate_coverage_changes_weave_hash_and_invalidates_old_record() {
    let mut before_thread = thread();
    before_thread.holds_under = vec![Channel::Mutation];
    let before_weave = weave(before_thread.clone(), coherent_pattern());
    let old_record = before_weave.to_record();

    let mut after_thread = before_thread;
    after_thread.holds_under.push(Channel::Deliberate);
    let after_weave = weave(after_thread.clone(), coherent_pattern());

    assert_ne!(before_weave.weave_hash(), after_weave.weave_hash());

    let mut mismatched_record = old_record;
    mismatched_record.threads = vec![after_thread];
    let err = Weave::from_record(mismatched_record, coherent_pattern()).unwrap_err();
    assert!(
        matches!(err, WeaveError::HashMismatch { .. }),
        "expected HashMismatch when holds_under changes against old weave_hash, got {err:?}"
    );
}

/// §3.1 & §3.2: Materialized target is authoritative (declared target is advisory).
/// If a promotion claiming to touch `notes/synthetic-entry.md` materializes a diff
/// touching `SOUL.md` or a mixed `output-format.json` batch, `path_tier_floor` pins
/// to 0 and `evidence_replay_hash` diverges from the declared-only diff.
#[test]
fn materialized_vs_declared_target_drift_pins_tier0_and_diverges_replay_hash() {
    let registry = SurfaceRegionRegistry::default_registry();
    let declared_diff = MaterializedDiff::try_new(vec![SurfaceDiff {
        surface: SurfaceId::new(SURFACE),
        before: Some(b"note-v1\n".to_vec()),
        after: Some(b"note-v2\n".to_vec()),
    }])
    .unwrap();
    let declared_ev = registry.classify_all(&declared_diff);
    let declared_hash = evidence_replay_hash(&declared_diff, &declared_ev);
    assert_eq!(
        SurfaceRegionRegistry::path_tier_floor(&declared_ev),
        u8::MAX
    );

    // Drift into protected Tier-0 surface SOUL.md.
    let drifted_to_soul = MaterializedDiff::try_new(vec![
        SurfaceDiff {
            surface: SurfaceId::new(SURFACE),
            before: Some(b"note-v1\n".to_vec()),
            after: Some(b"note-v2\n".to_vec()),
        },
        SurfaceDiff {
            surface: SurfaceId::new("SOUL.md"),
            before: Some(b"soul-v1\n".to_vec()),
            after: Some(b"soul-v2\n".to_vec()),
        },
    ])
    .unwrap();
    let drifted_ev = registry.classify_all(&drifted_to_soul);
    assert_eq!(SurfaceRegionRegistry::path_tier_floor(&drifted_ev), 0);
    assert_ne!(
        declared_hash,
        evidence_replay_hash(&drifted_to_soul, &drifted_ev)
    );

    // Drift via mixed output-format.json batch also pins path_tier_floor to 0.
    let mixed_format = MaterializedDiff::try_new(vec![
        SurfaceDiff {
            surface: SurfaceId::new(OutputFormatRegion::SURFACE),
            before: Some(
                br#"{"schema":"coven.output-format/v1","indent":2,"final_newline":true}"#.to_vec(),
            ),
            after: Some(
                br#"{"schema":"coven.output-format/v1","indent":4,"final_newline":false}"#.to_vec(),
            ),
        },
        SurfaceDiff {
            surface: SurfaceId::new(SURFACE),
            before: Some(b"note-v1\n".to_vec()),
            after: Some(b"note-v2\n".to_vec()),
        },
    ])
    .unwrap();
    let mixed_ev = registry.classify_all(&mixed_format);
    assert_eq!(SurfaceRegionRegistry::path_tier_floor(&mixed_ev), 0);
    assert_ne!(
        declared_hash,
        evidence_replay_hash(&mixed_format, &mixed_ev)
    );
}

/// §3.1: `ApprovalPath::highest` enforces the ceremony floor (highest ceremony wins)
/// and never shrinks a veto window demanded by a lower ceremony path.
#[test]
fn promotion_ceremony_floor_highest_wins_and_preserves_window() {
    let default_promotion = ApprovalPath::FamiliarCoherence {
        veto: VetoWindow::new(Duration::from_secs(3600), Duration::from_secs(600)),
    };
    let longer_auto = ApprovalPath::AutoRegression {
        veto: Some(VetoWindow::new(
            Duration::from_secs(7200),
            Duration::from_secs(1200),
        )),
    };
    assert_eq!(
        default_promotion.clone().highest(longer_auto),
        ApprovalPath::FamiliarCoherence {
            veto: VetoWindow::new(Duration::from_secs(7200), Duration::from_secs(1200)),
        }
    );
    let escalated = default_promotion
        .clone()
        .highest(ApprovalPath::HumanApproval);
    assert_eq!(escalated, ApprovalPath::HumanApproval);
    assert!(!escalated.has_veto_window());
    assert_eq!(
        escalated.highest(ApprovalPath::HumanApprovalWithRationale),
        ApprovalPath::HumanApprovalWithRationale
    );
}

/// §4 (Opened-window terminations) & §5.2 (Proposal lifecycle): Every opened
/// promotion window receives exactly one typed terminal close in SQLite v0.3.0
/// (`evidence_diverged`, `revalidation_failed`, `superseded`, `applied`, `vetoed`,
/// and `recovery_unresolved`), and a second terminal or human-path window substitution
/// is refused fail-closed.
#[test]
fn opened_window_lifecycle_covers_all_close_reasons_and_forbids_second_terminal() {
    let conn = fresh_v030_store();
    let familiar_id = FamiliarId::new();

    let opening_detail = serde_json::to_string(&ProposalWindowAuditDetail {
        approval_path_label: "familiar_review".into(),
        deadline: DEADLINE,
        earliest_close: STAGED_AT + time::Duration::minutes(10),
        evidence_replay_hash_hex: REPLAY_HASH_HEX.into(),
        affected_regions: vec![],
    })
    .unwrap();

    let mk_row = |proposal_id: ProposalId,
                  event_type: AuditEventType,
                  decision: &str,
                  approver: Option<&str>,
                  detail: Option<String>,
                  decided_at: OffsetDateTime| WardAuditRecord {
        event_type,
        proposal_id: Some(proposal_id),
        familiar_id,
        ward_version: None,
        ward_hash: vec![0xaa; 32],
        tier: None,
        decision: decision.into(),
        approver: approver.map(WriterId::new),
        diff_hash: None,
        detail,
        files_touched: vec![SurfaceId::new(SURFACE)],
        channel: Some(Channel::Deliberate),
        thread_id: None,
        submitted_at: STAGED_AT,
        decided_at,
    };

    let standard_closes = [
        (
            WindowCloseReason::EvidenceDiverged,
            AuditEventType::ProposalRejected,
            serde_json::to_string(&ProposalWindowCloseAuditDetail {
                reason: WindowCloseReason::EvidenceDiverged,
                replay_hash_matched: Some(false),
                rationale: None,
            })
            .unwrap(),
        ),
        (
            WindowCloseReason::RevalidationFailed,
            AuditEventType::ProposalRejected,
            serde_json::to_string(&ProposalWindowCloseAuditDetail {
                reason: WindowCloseReason::RevalidationFailed,
                replay_hash_matched: Some(false),
                rationale: None,
            })
            .unwrap(),
        ),
        (
            WindowCloseReason::Superseded,
            AuditEventType::ProposalRejected,
            serde_json::to_string(&ProposalWindowCloseAuditDetail {
                reason: WindowCloseReason::Superseded,
                replay_hash_matched: None,
                rationale: None,
            })
            .unwrap(),
        ),
        (
            WindowCloseReason::Vetoed,
            AuditEventType::ProposalVetoed,
            serde_json::to_string(&ProposalWindowCloseAuditDetail {
                reason: WindowCloseReason::Vetoed,
                replay_hash_matched: None,
                rationale: Some("vetoed before deadline".into()),
            })
            .unwrap(),
        ),
        (
            WindowCloseReason::Applied,
            AuditEventType::ProposalApproved,
            serde_json::to_string(&ProposalApprovalAuditDetail {
                approval_path_label: "familiar_review".into(),
                rationale: None,
                window_close: Some(ProposalWindowCloseAuditDetail {
                    reason: WindowCloseReason::Applied,
                    replay_hash_matched: Some(true),
                    rationale: None,
                }),
            })
            .unwrap(),
        ),
    ];

    for (reason, event_type, detail) in standard_closes {
        let proposal_id = ProposalId::new();
        let sub = mk_row(
            proposal_id,
            AuditEventType::ProposalSubmitted,
            "submitted",
            None,
            None,
            STAGED_AT,
        );
        let open = mk_row(
            proposal_id,
            AuditEventType::ProposalWindowOpened,
            "opened",
            None,
            Some(opening_detail.clone()),
            STAGED_AT,
        );
        let terminal = mk_row(
            proposal_id,
            event_type,
            reason.tag(),
            None,
            Some(detail),
            AFTER_DEADLINE,
        );
        assert!(terminal.validate_event_detail().is_ok());
        insert_audit_row(&conn, &sub).unwrap();
        insert_audit_row(&conn, &open).unwrap();
        insert_audit_row(&conn, &terminal).unwrap();

        // A second terminal on the same proposal MUST be rejected by SQLite trigger.
        let second_terminal = mk_row(
            proposal_id,
            AuditEventType::ProposalRejected,
            WindowCloseReason::Superseded.tag(),
            None,
            Some(
                serde_json::to_string(&ProposalWindowCloseAuditDetail {
                    reason: WindowCloseReason::Superseded,
                    replay_hash_matched: None,
                    rationale: None,
                })
                .unwrap(),
            ),
            AFTER_DEADLINE,
        );
        assert!(
            insert_audit_row(&conn, &second_terminal).is_err(),
            "second terminal after {reason:?} must be refused by v0.3.0 trigger"
        );
    }

    // Owner-attested recovery_unresolved close on a deliberate promotion window.
    let p_unresolved = ProposalId::new();
    let sub_u = mk_row(
        p_unresolved,
        AuditEventType::ProposalSubmitted,
        "submitted",
        None,
        None,
        STAGED_AT,
    );
    let open_u = mk_row(
        p_unresolved,
        AuditEventType::ProposalWindowOpened,
        "opened",
        None,
        Some(opening_detail),
        STAGED_AT,
    );
    let intent_u = mk_row(
        p_unresolved,
        AuditEventType::ValidationVerdict,
        APPLY_INTENT_DECISION_TAG,
        None,
        Some(r#"{"synthetic":"applying"}"#.into()),
        DEADLINE,
    );
    let id_sub = insert_audit_row(&conn, &sub_u).unwrap();
    let id_open = insert_audit_row(&conn, &open_u).unwrap();
    let id_intent = insert_audit_row(&conn, &intent_u).unwrap();

    let attestation = OwnerAttestation::new(
        p_unresolved,
        WriterId::new(PRINCIPAL),
        AttestationMethod::OwnerCommand,
        EVIDENCE_SHA256.into(),
        REPLAY_HASH_HEX.into(),
        UnresolvedEligibility::InterruptedApply,
        true,
        false,
        STAGED_AT,
        None,
    );
    let unresolved = WardAuditRecord::for_owner_attested_close(
        familiar_id,
        &[0xaa; 32],
        vec![SurfaceId::new(SURFACE)],
        Some(Channel::Deliberate),
        attestation,
        "interrupted promotion apply reviewed by owner".into(),
        STAGED_AT,
        AFTER_DEADLINE,
    )
    .unwrap();
    check_owner_attested_close(
        &unresolved,
        &[
            CommittedAuditRow::new(id_sub, sub_u),
            CommittedAuditRow::new(id_open, open_u),
            CommittedAuditRow::new(id_intent, intent_u),
        ],
        &WriterId::new(PRINCIPAL),
    )
    .unwrap();
    insert_audit_row(&conn, &unresolved).unwrap();

    // Human approval paths must not carry window_close payloads (§5.2).
    let bad_human = mk_row(
        ProposalId::new(),
        AuditEventType::ProposalApproved,
        "applied",
        Some(PRINCIPAL),
        Some(
            serde_json::to_string(&ProposalApprovalAuditDetail {
                approval_path_label: "human_review".into(),
                rationale: None,
                window_close: Some(ProposalWindowCloseAuditDetail {
                    reason: WindowCloseReason::Applied,
                    replay_hash_matched: Some(true),
                    rationale: None,
                }),
            })
            .unwrap(),
        ),
        AFTER_DEADLINE,
    );
    assert!(bad_human.validate_event_detail().is_err());
    assert!(insert_audit_row(&conn, &bad_human).is_err());
}

/// §5.1: `for_memory_entry_admitted`, `for_ward_updated`, and
/// `for_principal_authorized_write` enforce required evidence fields in both
/// `validate_event_detail()` and the v0.3.0 SQLite store triggers/CHECKs.
#[test]
fn admission_and_ward_anchor_audit_records_fail_closed_in_validator_and_sqlite() {
    let conn = fresh_v030_store();
    let familiar = FamiliarId::new();

    // Valid memory_entry_admitted on Channel::Deliberate succeeds in both layers.
    let valid_admission = WardAuditRecord::for_memory_entry_admitted(
        familiar,
        &[0x11; 32],
        &[0x22; 32],
        "ward_updated:v1.0.0:synthetic-anchor",
        Some(Channel::Deliberate),
        STAGED_AT,
    );
    assert!(valid_admission.validate_event_detail().is_ok());
    insert_audit_row(&conn, &valid_admission).expect("valid admission inserts");

    // Blank source_attestation or non-32-byte entry_hash fails closed in both layers.
    let blank_attestation = WardAuditRecord::for_memory_entry_admitted(
        familiar,
        &[0x11; 32],
        &[0x22; 32],
        "   ",
        Some(Channel::Deliberate),
        STAGED_AT,
    );
    assert!(blank_attestation.validate_event_detail().is_err());
    assert!(insert_audit_row(&conn, &blank_attestation).is_err());

    let short_entry_hash = WardAuditRecord::for_memory_entry_admitted(
        familiar,
        &[0x11; 32],
        &[0x22; 16],
        "ward_updated:v1.0.0:synthetic-anchor",
        Some(Channel::Deliberate),
        STAGED_AT,
    );
    assert!(short_entry_hash.validate_event_detail().is_err());
    assert!(insert_audit_row(&conn, &short_entry_hash).is_err());

    // Valid ward_updated requires ward_version + 32-byte ward_hash + principal_authorization.
    let valid_ward = WardAuditRecord::for_ward_updated(
        familiar,
        "1.0.0",
        &[0x33; 32],
        "principal:2026-11-01:genesis-ward",
        STAGED_AT,
    );
    assert!(valid_ward.validate_event_detail().is_ok());
    insert_audit_row(&conn, &valid_ward).expect("valid ward_updated inserts");

    let blank_version = WardAuditRecord::for_ward_updated(
        familiar,
        "  ",
        &[0x33; 32],
        "principal:2026-11-01:genesis-ward",
        STAGED_AT,
    );
    assert!(blank_version.validate_event_detail().is_err());

    let short_ward_hash = WardAuditRecord::for_ward_updated(
        familiar,
        "1.0.0",
        &[0x33; 16],
        "principal:2026-11-01:genesis-ward",
        STAGED_AT,
    );
    assert!(short_ward_hash.validate_event_detail().is_err());

    let blank_ward_auth =
        WardAuditRecord::for_ward_updated(familiar, "1.0.0", &[0x33; 32], "   ", STAGED_AT);
    assert!(blank_ward_auth.validate_event_detail().is_err());
    assert!(insert_audit_row(&conn, &blank_ward_auth).is_err());

    // principal_authorized_write requires non-blank principal_authorization in both layers.
    let valid_paw = WardAuditRecord::for_principal_authorized_write(
        familiar,
        &[0x44; 32],
        WriterId::new(PRINCIPAL),
        "principal:2026-11-01:direct-ward-write",
        vec![SurfaceId::new("SOUL.md")],
        STAGED_AT,
    );
    assert!(valid_paw.validate_event_detail().is_ok());
    insert_audit_row(&conn, &valid_paw).expect("valid principal_authorized_write inserts");

    let blank_paw = WardAuditRecord::for_principal_authorized_write(
        familiar,
        &[0x44; 32],
        WriterId::new(PRINCIPAL),
        "   ",
        vec![SurfaceId::new("SOUL.md")],
        STAGED_AT,
    );
    assert!(blank_paw.validate_event_detail().is_err());
    assert!(insert_audit_row(&conn, &blank_paw).is_err());

    let tab_paw = WardAuditRecord::for_principal_authorized_write(
        familiar,
        &[0x44; 32],
        WriterId::new(PRINCIPAL),
        " \t ",
        vec![SurfaceId::new("SOUL.md")],
        STAGED_AT,
    );
    assert!(tab_paw.validate_event_detail().is_err());
}

/// §4 (Rejection output constraint): rejections and invariant diagnostics never echo
/// protected values or reversed-declaration sentinel text.
#[test]
fn rejection_output_never_echoes_protected_values_or_reversed_invariants() {
    let reversed_sentinel = "SYNTHETIC-PROTECTED-PERSON-SENTINEL-001";
    let err = IdentityInvariantSet::compile([
        "familiar.name == 'SyntheticName'",
        &format!("'{reversed_sentinel}' == familiar.person"),
    ])
    .unwrap_err()
    .join("; ");
    assert!(
        !err.contains(reversed_sentinel),
        "compiler error must not echo reversed declaration value: {err}"
    );

    let expected_sentinel = "SYNTHETIC-EXPECTED-GUARDED-VALUE-002";
    let actual_sentinel = "SYNTHETIC-ACTUAL-GUARDED-VALUE-003";
    let set = IdentityInvariantSet::compile([
        "familiar.name == 'SyntheticName'",
        &format!("familiar.person == '{expected_sentinel}'"),
    ])
    .unwrap();
    let commitment = [0x88; 32];
    let facts = CandidateIdentityFacts::try_new(
        commitment,
        vec![
            CandidateIdentityFact {
                fact: IdentityFact::Name,
                value: "SyntheticName".into(),
            },
            CandidateIdentityFact {
                fact: IdentityFact::Person,
                value: actual_sentinel.into(),
            },
        ],
    )
    .unwrap();
    match set.evaluate(commitment, Some(&facts)) {
        WeaveCoherence::Broken { reason } => {
            assert!(!reason.contains(expected_sentinel));
            assert!(!reason.contains(actual_sentinel));
        }
        other => panic!("expected Broken coherence, got {other:?}"),
    }
}
