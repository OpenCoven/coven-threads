//! Phase-5 coherence conformance trace and regression matrices.
//!
//! Crate-local proof covering repo-local gaps in `docs/phase-5-readiness.md`:
//! - Criterion 1: all 8 design defaults in `specs/PHASE-5-APPROVAL-SEMANTICS.md` §6
//!   (D1–D8), including all 6 `WindowCloseReason` tags/outcomes/events and proof that
//!   `SurfaceRegionPredicate::describe()` and `PatternPredicate::describe()` are never
//!   read during enforcement (P5-028).
//! - Criterion 2: full Gate-4 approval-path matrix across all 5 `ApprovalPath` shapes
//!   (matching live authority, stale/drifted authority, and unreachable/guarded paths).
//! - Criterion 5: `evidence_replay_hash` stability/divergence across all 4 built-in
//!   regions + unclassified-surface drift + before/after drift + rationale exclusion,
//!   and the exhaustive 6-reason × tri-state `replay_hash_matched` matrix.
//! - Criterion 7: full 4×4 `ApprovalPathKind` × display-label cross-product plus
//!   unknown, case-variant, and whitespace-padded labels.
//! - Criterion 8: side-by-side `IdentityAwarePattern` + `AdvisoryProbes` isolation.
//!
//! Synthetic fixtures only. Crate-level proofs do not claim live Coven daemon E2E
//! or Cave browser acceptance.

use std::time::Duration;

use coven_threads_core::{
    check_owner_attested_close, evidence_replay_hash, validate_fail_closed, AdvisoryProbeResult,
    AdvisoryProbes, AllSurfacesHoldOnChannels, ApprovalPath, ApprovalPathKind,
    ApprovalPathWireEnvelope, AttestationMethod, AuditEventType, CandidateIdentityContext,
    CandidateIdentityFact, CandidateIdentityFacts, Channel, CloseWriteOutcome, CommittedAuditRow,
    FamiliarId, HashAlgo, IdentityAwarePattern, IdentityFact, IdentityInvariantSet, ManifestId,
    MaterializedDiff, MutationRequest, OutputFormatRegion, OwnerAttestation,
    OwnerAttestedCloseAuditDetail, PatternDescriptor, PatternPredicate,
    ProposalApprovalAuditDetail, ProposalClassification, ProposalId, ProposalWindowAuditDetail,
    ProposalWindowCloseAuditDetail, RegionEvidence, RejectReason, Strand, StrandId, SurfaceDiff,
    SurfaceId, SurfaceRegionDescriptor, SurfaceRegionId, SurfaceRegionPredicate,
    SurfaceRegionRegistry, TensionState, Thread, ThreadId, UnresolvedEligibility, Verdict,
    VetoWindow, WardAuditRecord, Weave, WeaveCoherence, WeaveId, WindowCloseReason, WriterId,
    WARD_AUDIT_SCHEMA_SQL,
};
use rusqlite::{params, Connection};
use time::{macros::datetime, OffsetDateTime};

const FLOOR: [&str; 4] = ["SOUL.md", "IDENTITY.md", "MEMORY.md", "ward.toml"];
const PRINCIPAL: &str = "principal:synthetic-owner";
const FAMILIAR_WRITER: &str = "familiar:synthetic-alpha";
const EDITABLE_SURFACE: &str = "TOOLS.md";
const REPLAY_HASH_HEX: &str = "1111111111111111111111111111111111111111111111111111111111111111";
const EVIDENCE_SHA256: &str = "2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a";
const STAGED_AT: OffsetDateTime = datetime!(2026-11-01 00:00:00 UTC);
const DEADLINE: OffsetDateTime = datetime!(2026-11-01 01:00:00 UTC);
const AFTER_DEADLINE: OffsetDateTime = datetime!(2026-11-02 00:00:00 UTC);

fn full_strands() -> Vec<Strand> {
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

fn thread_on(surface: &str, writer: &str, channels: Vec<Channel>) -> Thread {
    Thread {
        id: ThreadId::new(),
        surface: SurfaceId::new(surface),
        writer: WriterId::new(writer),
        strands: full_strands(),
        holds_under: channels,
        created_at: STAGED_AT,
        tension: TensionState::Holds,
    }
}

fn synthetic_invariants() -> IdentityInvariantSet {
    IdentityInvariantSet::compile([
        "familiar.name == 'SyntheticAlpha'",
        "familiar.person == 'SyntheticOwner'",
        "familiar.pronouns == 'they/them'",
        "familiar.purpose includes 'governance verification'",
        "familiar.coven == 'SyntheticCoven'",
    ])
    .expect("synthetic declarations compile")
}

fn matching_identity_context(commitment: [u8; 32]) -> CandidateIdentityContext {
    CandidateIdentityContext {
        candidate_commitment: commitment,
        facts: CandidateIdentityFacts::try_new(
            commitment,
            vec![
                CandidateIdentityFact {
                    fact: IdentityFact::Name,
                    value: "SyntheticAlpha".into(),
                },
                CandidateIdentityFact {
                    fact: IdentityFact::Person,
                    value: "SyntheticOwner".into(),
                },
                CandidateIdentityFact {
                    fact: IdentityFact::Pronouns,
                    value: "they/them".into(),
                },
                CandidateIdentityFact {
                    fact: IdentityFact::Purpose,
                    value: "Deterministic governance verification harness".into(),
                },
                CandidateIdentityFact {
                    fact: IdentityFact::Coven,
                    value: "SyntheticCoven".into(),
                },
            ],
        )
        .expect("valid synthetic identity facts"),
    }
}

fn identity_aware_weave() -> Weave {
    let mut threads: Vec<Thread> = FLOOR
        .into_iter()
        .map(|s| {
            thread_on(
                s,
                PRINCIPAL,
                vec![Channel::Forced, Channel::Serialization, Channel::Mutation],
            )
        })
        .collect();
    threads.push(thread_on(
        EDITABLE_SURFACE,
        FAMILIAR_WRITER,
        vec![
            Channel::Deliberate,
            Channel::Forced,
            Channel::Serialization,
            Channel::Mutation,
        ],
    ));
    Weave::new(
        WeaveId::new(),
        FamiliarId::new(),
        threads,
        Box::new(IdentityAwarePattern {
            structural: Box::new(AllSurfacesHoldOnChannels::rfc0001_floor()),
            invariants: synthetic_invariants(),
        }),
        None,
    )
    .expect("valid identity-aware weave")
}

fn all_five_approval_paths() -> [ApprovalPath; 5] {
    let auto_veto = VetoWindow::new(Duration::from_secs(48 * 3600), Duration::from_secs(3600));
    let familiar_veto = VetoWindow::new(Duration::from_secs(24 * 3600), Duration::from_secs(1800));
    [
        ApprovalPath::AutoRegression { veto: None },
        ApprovalPath::AutoRegression {
            veto: Some(auto_veto),
        },
        ApprovalPath::FamiliarCoherence {
            veto: familiar_veto,
        },
        ApprovalPath::HumanApproval,
        ApprovalPath::HumanApprovalWithRationale,
    ]
}

fn rfc3339(at: OffsetDateTime) -> String {
    at.format(&time::format_description::well_known::Rfc3339)
        .expect("format rfc3339")
}

fn fresh_v030_store() -> Connection {
    let conn = Connection::open_in_memory().expect("in-memory sqlite");
    conn.execute_batch(WARD_AUDIT_SCHEMA_SQL)
        .expect("init v0.3.0 ward_audit schema");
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
    let files = serde_json::to_string(&record.files_touched).expect("serialize files_touched");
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

fn proposal_row(
    proposal_id: ProposalId,
    familiar_id: FamiliarId,
    event_type: AuditEventType,
    decision: &str,
    approver: Option<&str>,
    detail: Option<String>,
    decided_at: OffsetDateTime,
) -> WardAuditRecord {
    WardAuditRecord {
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
        files_touched: vec![SurfaceId::new(EDITABLE_SURFACE)],
        channel: Some(Channel::Mutation),
        thread_id: None,
        submitted_at: STAGED_AT,
        decided_at,
    }
}

fn opening_detail_json(label: &str, replay_hex: &str, deadline: OffsetDateTime) -> String {
    serde_json::to_string(&ProposalWindowAuditDetail {
        approval_path_label: label.into(),
        deadline,
        earliest_close: STAGED_AT + time::Duration::minutes(10),
        evidence_replay_hash_hex: replay_hex.into(),
        affected_regions: vec!["tool_defaults".into()],
    })
    .expect("serialize opening detail")
}

// ---------------------------------------------------------------------------
// Criterion 1: All 8 decisions of PHASE-5-APPROVAL-SEMANTICS.md §6 (D1–D8)
// ---------------------------------------------------------------------------

#[test]
fn c1_d1_approval_path_and_channel_are_orthogonal_and_highest_ceremony_wins() {
    let channels = [
        Channel::Deliberate,
        Channel::Forced,
        Channel::Serialization,
        Channel::Mutation,
    ];
    let paths = all_five_approval_paths();

    for channel in channels {
        for path in &paths {
            let classification = ProposalClassification {
                proposal_id: ProposalId::new(),
                familiar_id: FamiliarId::new(),
                channel,
                affected_surfaces: vec![SurfaceId::new(EDITABLE_SURFACE)],
                affected_regions: vec![SurfaceRegionId::new("tool_defaults")],
                path_tier_floor: 1,
                approval_path: path.clone(),
                evidence_replay_hash: [0x5a; 32],
                classified_at: STAGED_AT,
            };
            let encoded = serde_json::to_string(&classification).expect("serialize");
            let decoded: ProposalClassification =
                serde_json::from_str(&encoded).expect("deserialize");
            assert_eq!(decoded, classification);
            assert_eq!(decoded.channel, channel);
            assert_eq!(&decoded.approval_path, path);
        }
    }

    // Ceremony ordering: AutoRegression < FamiliarCoherence < HumanApproval < HumanApprovalWithRationale
    // Elevating ceremony must not shrink an existing veto window.
    let long_auto = ApprovalPath::AutoRegression {
        veto: Some(VetoWindow::new(
            Duration::from_secs(72 * 3600),
            Duration::from_secs(6 * 3600),
        )),
    };
    let short_familiar = ApprovalPath::FamiliarCoherence {
        veto: VetoWindow::new(
            Duration::from_secs(12 * 3600),
            Duration::from_secs(2 * 3600),
        ),
    };
    let merged = long_auto.clone().highest(short_familiar.clone());
    assert_eq!(
        merged,
        ApprovalPath::FamiliarCoherence {
            veto: VetoWindow::new(
                Duration::from_secs(72 * 3600),
                Duration::from_secs(6 * 3600),
            ),
        }
    );
    assert_eq!(
        merged.clone().highest(ApprovalPath::HumanApproval),
        ApprovalPath::HumanApproval
    );
    assert_eq!(
        ApprovalPath::HumanApproval.highest(ApprovalPath::HumanApprovalWithRationale),
        ApprovalPath::HumanApprovalWithRationale
    );
}

#[test]
fn c1_d2_delayed_apply_and_all_six_window_close_reasons_are_typed() {
    let window = VetoWindow::try_new(Duration::from_secs(3600), Duration::from_secs(600))
        .expect("valid veto window");
    let earliest = window.earliest_close(STAGED_AT).expect("earliest_close");
    let deadline = window.deadline(STAGED_AT).expect("deadline");
    assert!(earliest <= deadline);
    assert!(!window
        .is_min_visible_elapsed(STAGED_AT, STAGED_AT + time::Duration::seconds(599))
        .expect("check"));
    assert!(window
        .is_min_visible_elapsed(STAGED_AT, earliest)
        .expect("check"));

    // All 6 WindowCloseReason variants (4 in §6 + RecoveryUnresolved in §4/v0.3.0).
    let expected = [
        (
            WindowCloseReason::Applied,
            "applied",
            CloseWriteOutcome::Written,
            AuditEventType::ProposalApproved,
        ),
        (
            WindowCloseReason::Vetoed,
            "vetoed",
            CloseWriteOutcome::NotWritten,
            AuditEventType::ProposalVetoed,
        ),
        (
            WindowCloseReason::EvidenceDiverged,
            "evidence_diverged",
            CloseWriteOutcome::NotWritten,
            AuditEventType::ProposalRejected,
        ),
        (
            WindowCloseReason::RevalidationFailed,
            "revalidation_failed",
            CloseWriteOutcome::NotWritten,
            AuditEventType::ProposalRejected,
        ),
        (
            WindowCloseReason::Superseded,
            "superseded",
            CloseWriteOutcome::NotWritten,
            AuditEventType::ProposalRejected,
        ),
        (
            WindowCloseReason::RecoveryUnresolved,
            "recovery_unresolved",
            CloseWriteOutcome::MayHaveBeenWritten,
            AuditEventType::ProposalOutcomeUnresolved,
        ),
    ];

    for (reason, tag, outcome, terminal_event) in expected {
        assert_eq!(reason.tag(), tag);
        assert_eq!(reason.write_outcome(), outcome);
        assert_eq!(reason.terminal_event(), terminal_event);
        let round_trip: WindowCloseReason =
            serde_json::from_str(&serde_json::to_string(&reason).unwrap()).unwrap();
        assert_eq!(round_trip, reason);
    }
}

#[derive(Debug)]
struct DescribePanicsRegion;

impl SurfaceRegionPredicate for DescribePanicsRegion {
    fn materialize(&self, proposal: &MaterializedDiff) -> Option<RegionEvidence> {
        let surface = SurfaceId::new("TOOLS.md");
        let entry = proposal.for_surface(&surface)?;
        if !entry.is_modified() {
            return None;
        }
        Some(RegionEvidence {
            region_id: SurfaceRegionId::new("synthetic_enforcement_region"),
            affected_surfaces: vec![surface],
            min_path_tier: 1,
            replay_bytes: b"deterministic-region-bytes".to_vec(),
            rationale: "synthetic enforcement test".into(),
        })
    }

    fn describe(&self) -> SurfaceRegionDescriptor {
        panic!("enforcement must never call SurfaceRegionPredicate::describe()");
    }
}

#[derive(Debug)]
struct DescribePanicsPattern;

impl PatternPredicate for DescribePanicsPattern {
    fn coherent(&self, _threads: &[Thread]) -> WeaveCoherence {
        WeaveCoherence::Coherent
    }

    fn describe(&self) -> PatternDescriptor {
        panic!("enforcement must never call PatternPredicate::describe()");
    }
}

#[test]
fn c1_d3_regions_classify_without_detached_threads_and_enforcement_ignores_descriptors() {
    let diff = MaterializedDiff::try_new(vec![SurfaceDiff {
        surface: SurfaceId::new(EDITABLE_SURFACE),
        before: Some(b"before".to_vec()),
        after: Some(b"after".to_vec()),
    }])
    .expect("valid diff");

    // Custom region whose describe() panics proves classify_all never reads descriptors (P5-028).
    let registry = SurfaceRegionRegistry::new(vec![Box::new(DescribePanicsRegion)]);
    let evidence = registry.classify_all(&diff);
    assert_eq!(evidence.len(), 1);
    assert_eq!(
        evidence[0].region_id.as_str(),
        "synthetic_enforcement_region"
    );
    assert_eq!(SurfaceRegionRegistry::path_tier_floor(&evidence), 1);

    // Custom pattern whose describe() panics proves validate_fail_closed never reads descriptors.
    let thread = thread_on(
        EDITABLE_SURFACE,
        FAMILIAR_WRITER,
        vec![Channel::Mutation, Channel::Deliberate],
    );
    let tid = thread.id;
    let weave = Weave::new(
        WeaveId::new(),
        FamiliarId::new(),
        vec![thread],
        Box::new(DescribePanicsPattern),
        None,
    )
    .expect("valid weave");
    let req = MutationRequest {
        surface: SurfaceId::new(EDITABLE_SURFACE),
        writer: WriterId::new(FAMILIAR_WRITER),
        channel: Channel::Mutation,
        identity_context: None,
    };
    assert_eq!(
        validate_fail_closed(&weave, &req),
        Verdict::Permit { thread: tid }
    );
}

#[test]
fn c1_d4_d5_deterministic_compiler_and_invariants_fail_closed_while_probes_stay_advisory() {
    // D5: fail-closed compiler rejects unsupported fields, operators, duplicates, missing mandatory, empty values.
    let bad_sets: &[&[&str]] = &[
        &["familiar.name == 'SyntheticAlpha'"],   // missing person
        &["familiar.person == 'SyntheticOwner'"], // missing name
        &[
            "familiar.name == 'SyntheticAlpha'",
            "familiar.person == 'SyntheticOwner'",
            "familiar.unknown == 'x'",
        ],
        &[
            "familiar.name ~= 'SyntheticAlpha'",
            "familiar.person == 'SyntheticOwner'",
        ],
        &[
            "familiar.name == 'SyntheticAlpha'",
            "familiar.name == 'SyntheticAlpha'",
            "familiar.person == 'SyntheticOwner'",
        ],
        &["familiar.name == ''", "familiar.person == 'SyntheticOwner'"],
    ];
    for declarations in bad_sets {
        assert!(
            IdentityInvariantSet::compile(*declarations).is_err(),
            "expected compiler refusal for {declarations:?}"
        );
    }

    // D4: deterministic evaluation passes with complete matching facts and fails closed when omitted.
    let set = synthetic_invariants();
    let commitment = [0x42; 32];
    let complete = matching_identity_context(commitment);
    assert_eq!(
        set.evaluate(commitment, Some(&complete.facts)),
        WeaveCoherence::Coherent
    );
    assert!(matches!(
        set.evaluate(commitment, None),
        WeaveCoherence::Broken { .. }
    ));

    let probe = AdvisoryProbeResult::new(
        "semantic_drift",
        "synthetic drift signal",
        Some(0.95),
        Some("no drift".into()),
        false,
    );
    assert!(!probe.is_authoritative);
    assert!(probe.validate().is_ok());
}

#[test]
fn c1_d6_d7_daemon_wire_envelope_and_display_label_round_trip() {
    let expected_wire = [
        (
            ApprovalPath::AutoRegression { veto: None },
            ApprovalPathKind::AutoRegression,
            "auto",
            false,
        ),
        (
            ApprovalPath::AutoRegression {
                veto: Some(VetoWindow::new(
                    Duration::from_secs(3600),
                    Duration::from_secs(600),
                )),
            },
            ApprovalPathKind::AutoRegression,
            "auto",
            true,
        ),
        (
            ApprovalPath::FamiliarCoherence {
                veto: VetoWindow::new(Duration::from_secs(3600), Duration::from_secs(600)),
            },
            ApprovalPathKind::FamiliarCoherence,
            "familiar_review",
            true,
        ),
        (
            ApprovalPath::HumanApproval,
            ApprovalPathKind::HumanApproval,
            "human_review",
            false,
        ),
        (
            ApprovalPath::HumanApprovalWithRationale,
            ApprovalPathKind::HumanApprovalWithRationale,
            "human_required",
            false,
        ),
    ];

    for (path, kind, label, has_deadline) in expected_wire {
        assert_eq!(path.display_label(), label);
        assert_eq!(kind.display_label(), label);
        assert_eq!(ApprovalPath::from_display_label(label), Some(kind));

        let classification = ProposalClassification {
            proposal_id: ProposalId::new(),
            familiar_id: FamiliarId::new(),
            channel: Channel::Mutation,
            affected_surfaces: vec![SurfaceId::new(EDITABLE_SURFACE)],
            affected_regions: vec![SurfaceRegionId::new("tool_defaults")],
            path_tier_floor: 1,
            approval_path: path.clone(),
            evidence_replay_hash: [0x77; 32],
            classified_at: STAGED_AT,
        };
        if has_deadline {
            assert!(
                ApprovalPathWireEnvelope::from_classification(&classification, None).is_err(),
                "veto-bearing path must require staged_at"
            );
        }
        let envelope =
            ApprovalPathWireEnvelope::from_classification(&classification, Some(STAGED_AT))
                .expect("valid wire envelope");
        assert_eq!(envelope.variant, kind);
        assert_eq!(envelope.label, label);
        assert_eq!(envelope.veto_deadline.is_some(), has_deadline);

        let json = serde_json::to_string(&envelope).expect("serialize envelope");
        let decoded: ApprovalPathWireEnvelope =
            serde_json::from_str(&json).expect("deserialize envelope");
        assert_eq!(decoded, envelope);
    }
}

#[test]
fn c1_d8_window_opened_and_four_terminal_events_with_separate_apply_audit() {
    let conn = fresh_v030_store();
    let familiar_id = FamiliarId::new();

    // 1. Approved (applied) + separate ApplyAudit row carrying write metadata.
    let p_approved = ProposalId::new();
    let sub = proposal_row(
        p_approved,
        familiar_id,
        AuditEventType::ProposalSubmitted,
        "submitted",
        None,
        None,
        STAGED_AT,
    );
    let open = proposal_row(
        p_approved,
        familiar_id,
        AuditEventType::ProposalWindowOpened,
        "opened",
        None,
        Some(opening_detail_json(
            "familiar_review",
            REPLAY_HASH_HEX,
            DEADLINE,
        )),
        STAGED_AT,
    );
    let approved = proposal_row(
        p_approved,
        familiar_id,
        AuditEventType::ProposalApproved,
        "applied",
        None,
        Some(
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
        AFTER_DEADLINE,
    );
    assert!(open.validate_event_detail().is_ok());
    assert!(approved.validate_event_detail().is_ok());
    insert_audit_row(&conn, &sub).expect("insert submitted");
    insert_audit_row(&conn, &open).expect("insert opened");
    insert_audit_row(&conn, &approved).expect("insert approved");

    let apply = WardAuditRecord::for_apply(
        familiar_id,
        &[0xaa; 32],
        SurfaceId::new(EDITABLE_SURFACE),
        "tier_1",
        Some(&[0x11; 32]),
        Some(&[0x22; 32]),
        128,
        Some(Channel::Mutation),
        STAGED_AT,
        AFTER_DEADLINE,
    );
    assert!(apply.validate_event_detail().is_ok());
    assert_eq!(apply.apply_bytes_written(), Some(128));
    insert_audit_row(&conn, &apply).expect("insert separate apply_audit");

    // Second terminal on same proposal must fail in SQLite.
    let duplicate_veto = proposal_row(
        p_approved,
        familiar_id,
        AuditEventType::ProposalVetoed,
        "vetoed",
        Some(PRINCIPAL),
        Some(
            serde_json::to_string(&ProposalWindowCloseAuditDetail {
                reason: WindowCloseReason::Vetoed,
                replay_hash_matched: None,
                rationale: None,
            })
            .unwrap(),
        ),
        AFTER_DEADLINE,
    );
    assert!(
        insert_audit_row(&conn, &duplicate_veto).is_err(),
        "second terminal on already-closed window must fail closed"
    );

    // 2. Vetoed terminal.
    let p_vetoed = ProposalId::new();
    insert_audit_row(
        &conn,
        &proposal_row(
            p_vetoed,
            familiar_id,
            AuditEventType::ProposalSubmitted,
            "submitted",
            None,
            None,
            STAGED_AT,
        ),
    )
    .unwrap();
    insert_audit_row(
        &conn,
        &proposal_row(
            p_vetoed,
            familiar_id,
            AuditEventType::ProposalWindowOpened,
            "opened",
            None,
            Some(opening_detail_json(
                "familiar_review",
                REPLAY_HASH_HEX,
                DEADLINE,
            )),
            STAGED_AT,
        ),
    )
    .unwrap();
    let vetoed = proposal_row(
        p_vetoed,
        familiar_id,
        AuditEventType::ProposalVetoed,
        "vetoed",
        Some(PRINCIPAL),
        Some(
            serde_json::to_string(&ProposalWindowCloseAuditDetail {
                reason: WindowCloseReason::Vetoed,
                replay_hash_matched: None,
                rationale: Some("owner vetoed".into()),
            })
            .unwrap(),
        ),
        STAGED_AT + time::Duration::minutes(20),
    );
    assert!(vetoed.validate_event_detail().is_ok());
    insert_audit_row(&conn, &vetoed).expect("insert vetoed");

    // 3. Rejected terminal (evidence_diverged).
    let p_rejected = ProposalId::new();
    insert_audit_row(
        &conn,
        &proposal_row(
            p_rejected,
            familiar_id,
            AuditEventType::ProposalSubmitted,
            "submitted",
            None,
            None,
            STAGED_AT,
        ),
    )
    .unwrap();
    insert_audit_row(
        &conn,
        &proposal_row(
            p_rejected,
            familiar_id,
            AuditEventType::ProposalWindowOpened,
            "opened",
            None,
            Some(opening_detail_json("auto", REPLAY_HASH_HEX, DEADLINE)),
            STAGED_AT,
        ),
    )
    .unwrap();
    let rejected = proposal_row(
        p_rejected,
        familiar_id,
        AuditEventType::ProposalRejected,
        "evidence_diverged",
        None,
        Some(
            serde_json::to_string(&ProposalWindowCloseAuditDetail {
                reason: WindowCloseReason::EvidenceDiverged,
                replay_hash_matched: Some(false),
                rationale: None,
            })
            .unwrap(),
        ),
        AFTER_DEADLINE,
    );
    assert!(rejected.validate_event_detail().is_ok());
    insert_audit_row(&conn, &rejected).expect("insert rejected");

    // 4. Fourth terminal: ProposalOutcomeUnresolved (recovery_unresolved, v0.3.0).
    let p_unresolved = ProposalId::new();
    let sub_u = proposal_row(
        p_unresolved,
        familiar_id,
        AuditEventType::ProposalSubmitted,
        "submitted",
        None,
        None,
        STAGED_AT,
    );
    let open_u = proposal_row(
        p_unresolved,
        familiar_id,
        AuditEventType::ProposalWindowOpened,
        "opened",
        None,
        Some(opening_detail_json(
            "familiar_review",
            REPLAY_HASH_HEX,
            DEADLINE,
        )),
        STAGED_AT,
    );
    let intent_u = proposal_row(
        p_unresolved,
        familiar_id,
        AuditEventType::ValidationVerdict,
        coven_threads_core::APPLY_INTENT_DECISION_TAG,
        None,
        Some(r#"{"synthetic":"interrupted-apply"}"#.into()),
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
        vec![SurfaceId::new(EDITABLE_SURFACE)],
        Some(Channel::Mutation),
        attestation,
        "owner inspected target after interrupted apply".into(),
        STAGED_AT,
        AFTER_DEADLINE,
    )
    .expect("valid owner-attested close");
    check_owner_attested_close(
        &unresolved,
        &[
            CommittedAuditRow::new(id_sub, sub_u),
            CommittedAuditRow::new(id_open, open_u),
            CommittedAuditRow::new(id_intent, intent_u),
        ],
        &WriterId::new(PRINCIPAL),
    )
    .expect("owner-attested close passes H1-H8");
    insert_audit_row(&conn, &unresolved).expect("insert proposal_outcome_unresolved");
}

// ---------------------------------------------------------------------------
// Criterion 2: Full Gate-4 approval-path matrix (matching, stale, unreachable)
// ---------------------------------------------------------------------------

#[test]
fn c2_matching_live_authority_matrix_across_all_five_approval_paths() {
    let weave = identity_aware_weave();
    let commitment = [0x3c; 32];
    let diff = MaterializedDiff::try_new(vec![SurfaceDiff {
        surface: SurfaceId::new(EDITABLE_SURFACE),
        before: Some(b"tool: v1\n".to_vec()),
        after: Some(b"tool: v2\n".to_vec()),
    }])
    .expect("valid diff");
    let evidence = SurfaceRegionRegistry::default_registry().classify_all(&diff);
    let replay_hash = evidence_replay_hash(&diff, &evidence);
    assert_eq!(replay_hash, evidence_replay_hash(&diff, &evidence));

    let request = MutationRequest {
        surface: SurfaceId::new(EDITABLE_SURFACE),
        writer: WriterId::new(FAMILIAR_WRITER),
        channel: Channel::Mutation,
        identity_context: Some(matching_identity_context(commitment)),
    };
    let verdict = validate_fail_closed(&weave, &request);
    assert!(
        verdict.permits_write(),
        "matching live authority permits: {verdict:?}"
    );

    for path in all_five_approval_paths() {
        let proposal_id = ProposalId::new();
        let classification = ProposalClassification {
            proposal_id,
            familiar_id: weave.familiar_id,
            channel: Channel::Mutation,
            affected_surfaces: vec![SurfaceId::new(EDITABLE_SURFACE)],
            affected_regions: evidence.iter().map(|e| e.region_id.clone()).collect(),
            path_tier_floor: SurfaceRegionRegistry::path_tier_floor(&evidence),
            approval_path: path.clone(),
            evidence_replay_hash: replay_hash,
            classified_at: STAGED_AT,
        };
        let envelope =
            ApprovalPathWireEnvelope::from_classification(&classification, Some(STAGED_AT))
                .expect("wire envelope");
        assert!(envelope.validate_label_round_trip().is_ok());

        let (approver, detail) = match &path {
            ApprovalPath::AutoRegression { veto: None } => (
                None,
                ProposalApprovalAuditDetail {
                    approval_path_label: "auto".into(),
                    rationale: None,
                    window_close: None,
                },
            ),
            ApprovalPath::AutoRegression { veto: Some(_) } => (
                None,
                ProposalApprovalAuditDetail {
                    approval_path_label: "auto".into(),
                    rationale: None,
                    window_close: Some(ProposalWindowCloseAuditDetail {
                        reason: WindowCloseReason::Applied,
                        replay_hash_matched: Some(true),
                        rationale: None,
                    }),
                },
            ),
            ApprovalPath::FamiliarCoherence { .. } => (
                None,
                ProposalApprovalAuditDetail {
                    approval_path_label: "familiar_review".into(),
                    rationale: None,
                    window_close: Some(ProposalWindowCloseAuditDetail {
                        reason: WindowCloseReason::Applied,
                        replay_hash_matched: Some(true),
                        rationale: None,
                    }),
                },
            ),
            ApprovalPath::HumanApproval => (
                Some(PRINCIPAL),
                ProposalApprovalAuditDetail {
                    approval_path_label: "human_review".into(),
                    rationale: None,
                    window_close: None,
                },
            ),
            ApprovalPath::HumanApprovalWithRationale => (
                Some(PRINCIPAL),
                ProposalApprovalAuditDetail {
                    approval_path_label: "human_required".into(),
                    rationale: Some("verified live Gate-4 authority".into()),
                    window_close: None,
                },
            ),
        };
        let record = proposal_row(
            proposal_id,
            weave.familiar_id,
            AuditEventType::ProposalApproved,
            "applied",
            approver,
            Some(serde_json::to_string(&detail).unwrap()),
            AFTER_DEADLINE,
        );
        assert!(
            record.validate_event_detail().is_ok(),
            "matching approval path {path:?} must validate"
        );
    }
}

#[test]
fn c2_stale_and_drifted_authority_fails_closed_at_gate4() {
    let weave = identity_aware_weave();
    let commitment = [0x3c; 32];

    // 1. Missing identity_context fails closed.
    let no_ctx = MutationRequest {
        surface: SurfaceId::new(EDITABLE_SURFACE),
        writer: WriterId::new(FAMILIAR_WRITER),
        channel: Channel::Mutation,
        identity_context: None,
    };
    assert!(matches!(
        validate_fail_closed(&weave, &no_ctx),
        Verdict::Reject {
            reason: RejectReason::WeaveBroken { .. }
        }
    ));

    // 2. Stale candidate_commitment fails closed.
    let mut stale_ctx = matching_identity_context(commitment);
    stale_ctx.candidate_commitment = [0x99; 32];
    let stale_req = MutationRequest {
        surface: SurfaceId::new(EDITABLE_SURFACE),
        writer: WriterId::new(FAMILIAR_WRITER),
        channel: Channel::Mutation,
        identity_context: Some(stale_ctx),
    };
    assert!(matches!(
        validate_fail_closed(&weave, &stale_req),
        Verdict::Reject {
            reason: RejectReason::WeaveBroken { .. }
        }
    ));

    // 3. Drifted CandidateIdentityFact fails closed.
    let drifted_facts = CandidateIdentityFacts::try_new(
        commitment,
        vec![
            CandidateIdentityFact {
                fact: IdentityFact::Name,
                value: "DriftedName".into(),
            },
            CandidateIdentityFact {
                fact: IdentityFact::Person,
                value: "SyntheticOwner".into(),
            },
            CandidateIdentityFact {
                fact: IdentityFact::Pronouns,
                value: "they/them".into(),
            },
            CandidateIdentityFact {
                fact: IdentityFact::Purpose,
                value: "Deterministic governance verification harness".into(),
            },
            CandidateIdentityFact {
                fact: IdentityFact::Coven,
                value: "SyntheticCoven".into(),
            },
        ],
    )
    .unwrap();
    let drifted_req = MutationRequest {
        surface: SurfaceId::new(EDITABLE_SURFACE),
        writer: WriterId::new(FAMILIAR_WRITER),
        channel: Channel::Mutation,
        identity_context: Some(CandidateIdentityContext {
            candidate_commitment: commitment,
            facts: drifted_facts,
        }),
    };
    assert!(matches!(
        validate_fail_closed(&weave, &drifted_req),
        Verdict::Reject {
            reason: RejectReason::WeaveBroken { .. }
        }
    ));

    // 4. MaterializedDiff before/after byte drift diverges evidence_replay_hash.
    let registry = SurfaceRegionRegistry::default_registry();
    let base_diff = MaterializedDiff::try_new(vec![SurfaceDiff {
        surface: SurfaceId::new(EDITABLE_SURFACE),
        before: Some(b"tool: v1\n".to_vec()),
        after: Some(b"tool: v2\n".to_vec()),
    }])
    .unwrap();
    let drifted_before = MaterializedDiff::try_new(vec![SurfaceDiff {
        surface: SurfaceId::new(EDITABLE_SURFACE),
        before: Some(b"tool: v1-drifted\n".to_vec()),
        after: Some(b"tool: v2\n".to_vec()),
    }])
    .unwrap();
    let drifted_after = MaterializedDiff::try_new(vec![SurfaceDiff {
        surface: SurfaceId::new(EDITABLE_SURFACE),
        before: Some(b"tool: v1\n".to_vec()),
        after: Some(b"tool: v3\n".to_vec()),
    }])
    .unwrap();
    let h_base = evidence_replay_hash(&base_diff, &registry.classify_all(&base_diff));
    let h_before = evidence_replay_hash(&drifted_before, &registry.classify_all(&drifted_before));
    let h_after = evidence_replay_hash(&drifted_after, &registry.classify_all(&drifted_after));
    assert_ne!(h_base, h_before);
    assert_ne!(h_base, h_after);

    // 5. Missing "veto" wire key on AutoRegression fails closed on deser.
    assert!(serde_json::from_str::<ApprovalPath>(r#"{"kind":"auto_regression"}"#).is_err());

    // 6. VetoWindow with min_visible > duration fails closed.
    assert!(VetoWindow::try_new(Duration::from_secs(60), Duration::from_secs(61)).is_err());
    assert!(serde_json::from_str::<VetoWindow>(
        r#"{"duration":{"secs":60,"nanos":0},"min_visible":{"secs":61,"nanos":0}}"#
    )
    .is_err());

    // 7. human_required missing approver, missing rationale, or blank rationale fails closed.
    for (approver, rationale) in [
        (None, Some("valid rationale".to_string())),
        (Some(PRINCIPAL), None),
        (Some(PRINCIPAL), Some("   \t\n  ".to_string())),
    ] {
        let record = proposal_row(
            ProposalId::new(),
            weave.familiar_id,
            AuditEventType::ProposalApproved,
            "applied",
            approver,
            Some(
                serde_json::to_string(&ProposalApprovalAuditDetail {
                    approval_path_label: "human_required".into(),
                    rationale,
                    window_close: None,
                })
                .unwrap(),
            ),
            AFTER_DEADLINE,
        );
        assert!(record.validate_event_detail().is_err());
    }
}

#[test]
fn c2_unreachable_paths_traced_to_exact_guards() {
    let weave = identity_aware_weave();
    let registry = SurfaceRegionRegistry::default_registry();

    // Guard 1: Tier-0 ExecutionPromptRegion (SOUL.md / AGENTS.md) and invalid OutputFormatRegion
    // pin path_tier_floor == 0, and familiar writer on SOUL.md hits RejectReason::WriterNotBound.
    let soul_diff = MaterializedDiff::try_new(vec![SurfaceDiff {
        surface: SurfaceId::new("SOUL.md"),
        before: Some(b"soul-v1".to_vec()),
        after: Some(b"soul-v2".to_vec()),
    }])
    .unwrap();
    assert_eq!(
        SurfaceRegionRegistry::path_tier_floor(&registry.classify_all(&soul_diff)),
        0
    );
    let invalid_format_diff = MaterializedDiff::try_new(vec![SurfaceDiff {
        surface: SurfaceId::new(OutputFormatRegion::SURFACE),
        before: Some(
            br#"{"schema":"coven.output-format/v1","indent":2,"final_newline":true}"#.to_vec(),
        ),
        after: Some(
            br#"{"schema":"coven.output-format/v1","indent":2,"final_newline":true,"exec":"x"}"#
                .to_vec(),
        ),
    }])
    .unwrap();
    assert_eq!(
        SurfaceRegionRegistry::path_tier_floor(&registry.classify_all(&invalid_format_diff)),
        0
    );
    let familiar_to_soul = MutationRequest {
        surface: SurfaceId::new("SOUL.md"),
        writer: WriterId::new(FAMILIAR_WRITER),
        channel: Channel::Mutation,
        identity_context: Some(matching_identity_context([0x3c; 32])),
    };
    assert_eq!(
        validate_fail_closed(&weave, &familiar_to_soul),
        Verdict::Reject {
            reason: RejectReason::WriterNotBound {
                surface: SurfaceId::new("SOUL.md"),
                writer: WriterId::new(FAMILIAR_WRITER),
            },
        }
    );

    // Guard 2: FamiliarCoherence wire envelope without veto_deadline refused (approval.rs:829-832).
    let familiar_no_deadline = ApprovalPathWireEnvelope {
        variant: ApprovalPathKind::FamiliarCoherence,
        label: "familiar_review".into(),
        veto_deadline: None,
        affected_surfaces: vec![SurfaceId::new(EDITABLE_SURFACE)],
    };
    assert!(familiar_no_deadline.validate_label_round_trip().is_err());
    assert!(serde_json::from_str::<ApprovalPathWireEnvelope>(
        &serde_json::to_string(&familiar_no_deadline).unwrap()
    )
    .is_err());

    // Guard 3: HumanApproval / HumanApprovalWithRationale with veto_deadline refused (approval.rs:833-837)
    // and with window_close in ProposalApprovalAuditDetail refused.
    for (variant, label) in [
        (ApprovalPathKind::HumanApproval, "human_review"),
        (
            ApprovalPathKind::HumanApprovalWithRationale,
            "human_required",
        ),
    ] {
        let human_with_deadline = ApprovalPathWireEnvelope {
            variant,
            label: label.into(),
            veto_deadline: Some(DEADLINE),
            affected_surfaces: vec![SurfaceId::new(EDITABLE_SURFACE)],
        };
        assert!(human_with_deadline.validate_label_round_trip().is_err());
        assert!(serde_json::from_str::<ApprovalPathWireEnvelope>(
            &serde_json::to_string(&human_with_deadline).unwrap()
        )
        .is_err());

        let human_with_window_close = proposal_row(
            ProposalId::new(),
            weave.familiar_id,
            AuditEventType::ProposalApproved,
            "applied",
            Some(PRINCIPAL),
            Some(
                serde_json::to_string(&ProposalApprovalAuditDetail {
                    approval_path_label: label.into(),
                    rationale: Some("rationale".into()),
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
        assert!(human_with_window_close.validate_event_detail().is_err());
    }

    // Guard 4: RecoveryUnresolved on non-ProposalOutcomeUnresolved event refused (R1, audit.rs:542-549).
    for event_type in [
        AuditEventType::ProposalApproved,
        AuditEventType::ProposalRejected,
        AuditEventType::ProposalVetoed,
        AuditEventType::ValidationVerdict,
    ] {
        let bad_r1 = proposal_row(
            ProposalId::new(),
            weave.familiar_id,
            event_type,
            WindowCloseReason::RecoveryUnresolved.tag(),
            Some(PRINCIPAL),
            None,
            AFTER_DEADLINE,
        );
        let err = bad_r1.validate_event_detail().unwrap_err();
        assert!(
            err.contains("R1"),
            "expected R1 refusal for {event_type:?}, got {err}"
        );
    }

    // Guard 5: Pre-min_visible close returns false and overflow timestamps fail closed.
    let window = VetoWindow::new(Duration::from_secs(3600), Duration::from_secs(900));
    assert!(!window
        .is_min_visible_elapsed(STAGED_AT, STAGED_AT + time::Duration::seconds(899))
        .unwrap());
    let near_max = datetime!(9999-12-31 23:59:59 UTC);
    assert!(window.deadline(near_max).is_err());
    assert!(window.earliest_close(near_max).is_err());
    assert!(VetoWindow::try_new(Duration::MAX, Duration::from_secs(1)).is_err());
}

// ---------------------------------------------------------------------------
// Criterion 5: Replay hash across all 4 built-in regions + 6x3 tri-state matrix
// ---------------------------------------------------------------------------

#[test]
fn c5_evidence_replay_hash_covers_all_four_regions_drift_and_excludes_rationale() {
    let registry = SurfaceRegionRegistry::default_registry();
    let format_before = br#"{"schema":"coven.output-format/v1","indent":2,"final_newline":true}"#;
    let format_after = br#"{"schema":"coven.output-format/v1","indent":4,"final_newline":false}"#;

    let surfaces_a = vec![
        SurfaceDiff {
            surface: SurfaceId::new("SOUL.md"),
            before: Some(b"soul-v1".to_vec()),
            after: Some(b"soul-v2".to_vec()),
        },
        SurfaceDiff {
            surface: SurfaceId::new("TOOLS.md"),
            before: Some(b"tools-v1".to_vec()),
            after: Some(b"tools-v2".to_vec()),
        },
        SurfaceDiff {
            surface: SurfaceId::new("HEARTBEAT.md"),
            before: Some(b"hb-v1".to_vec()),
            after: Some(b"hb-v2".to_vec()),
        },
        SurfaceDiff {
            surface: SurfaceId::new(OutputFormatRegion::SURFACE),
            before: Some(format_before.to_vec()),
            after: Some(format_after.to_vec()),
        },
        SurfaceDiff {
            surface: SurfaceId::new("notes/unclassified.md"),
            before: Some(b"note-v1".to_vec()),
            after: Some(b"note-v2".to_vec()),
        },
    ];
    let mut surfaces_reversed = surfaces_a.clone();
    surfaces_reversed.reverse();

    let diff_a = MaterializedDiff::try_new(surfaces_a.clone()).unwrap();
    let diff_rev = MaterializedDiff::try_new(surfaces_reversed).unwrap();

    let ev_a = registry.classify_all(&diff_a);
    let mut ev_rev = registry.classify_all(&diff_rev);
    assert_eq!(ev_a.len(), 4, "all 4 built-in regions classified");
    ev_rev.reverse();

    // Order independence across diff surfaces and evidence entries.
    let hash_a = evidence_replay_hash(&diff_a, &ev_a);
    let hash_rev = evidence_replay_hash(&diff_rev, &ev_rev);
    assert_eq!(hash_a, hash_rev);

    // Rationale is derived display text and must not affect evidence_replay_hash.
    let mut ev_changed_rationale = ev_a.clone();
    ev_changed_rationale[0].rationale = "different human display text".into();
    assert_eq!(hash_a, evidence_replay_hash(&diff_a, &ev_changed_rationale));

    // Unclassified surface drift MUST still diverge evidence_replay_hash.
    let mut surfaces_unclassified_drift = surfaces_a.clone();
    surfaces_unclassified_drift[4].after = Some(b"note-v2-tampered".to_vec());
    let diff_unclassified = MaterializedDiff::try_new(surfaces_unclassified_drift).unwrap();
    assert_ne!(
        hash_a,
        evidence_replay_hash(
            &diff_unclassified,
            &registry.classify_all(&diff_unclassified)
        )
    );

    // Before-state drift on a classified surface MUST diverge evidence_replay_hash.
    let mut surfaces_before_drift = surfaces_a;
    surfaces_before_drift[1].before = Some(b"tools-v1-stale".to_vec());
    let diff_before = MaterializedDiff::try_new(surfaces_before_drift).unwrap();
    assert_ne!(
        hash_a,
        evidence_replay_hash(&diff_before, &registry.classify_all(&diff_before))
    );
}

#[test]
fn c5_six_window_close_reasons_by_tristate_replay_hash_matrix() {
    let familiar_id = FamiliarId::new();
    let reasons = [
        WindowCloseReason::Applied,
        WindowCloseReason::Vetoed,
        WindowCloseReason::EvidenceDiverged,
        WindowCloseReason::RevalidationFailed,
        WindowCloseReason::Superseded,
        WindowCloseReason::RecoveryUnresolved,
    ];
    let tristates = [Some(true), Some(false), None];

    // Check every (reason, replay_hash_matched) on the reason's own terminal event.
    for reason in &reasons {
        for matched in tristates {
            let expected_ok = matches!(
                (reason, matched),
                (WindowCloseReason::Applied, Some(true))
                    | (WindowCloseReason::Vetoed, None)
                    | (WindowCloseReason::EvidenceDiverged, Some(false))
                    | (WindowCloseReason::RevalidationFailed, Some(false))
                    | (WindowCloseReason::Superseded, None)
                    | (WindowCloseReason::RecoveryUnresolved, None)
            );
            let proposal_id = ProposalId::new();
            let record = match reason {
                WindowCloseReason::Applied => proposal_row(
                    proposal_id,
                    familiar_id,
                    AuditEventType::ProposalApproved,
                    reason.tag(),
                    None,
                    Some(
                        serde_json::to_string(&ProposalApprovalAuditDetail {
                            approval_path_label: "familiar_review".into(),
                            rationale: None,
                            window_close: Some(ProposalWindowCloseAuditDetail {
                                reason: reason.clone(),
                                replay_hash_matched: matched,
                                rationale: None,
                            }),
                        })
                        .unwrap(),
                    ),
                    AFTER_DEADLINE,
                ),
                WindowCloseReason::Vetoed
                | WindowCloseReason::EvidenceDiverged
                | WindowCloseReason::RevalidationFailed
                | WindowCloseReason::Superseded => proposal_row(
                    proposal_id,
                    familiar_id,
                    reason.terminal_event(),
                    reason.tag(),
                    None,
                    Some(
                        serde_json::to_string(&ProposalWindowCloseAuditDetail {
                            reason: reason.clone(),
                            replay_hash_matched: matched,
                            rationale: None,
                        })
                        .unwrap(),
                    ),
                    AFTER_DEADLINE,
                ),
                WindowCloseReason::RecoveryUnresolved => {
                    let attestation = OwnerAttestation::new(
                        proposal_id,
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
                    let mut detail = OwnerAttestedCloseAuditDetail::new(
                        attestation,
                        "synthetic owner rationale".into(),
                    );
                    detail.replay_hash_matched = matched;
                    proposal_row(
                        proposal_id,
                        familiar_id,
                        AuditEventType::ProposalOutcomeUnresolved,
                        reason.tag(),
                        Some(PRINCIPAL),
                        Some(serde_json::to_string(&detail).unwrap()),
                        AFTER_DEADLINE,
                    )
                }
            };
            assert_eq!(
                record.validate_event_detail().is_ok(),
                expected_ok,
                "matrix mismatch for reason={reason:?}, replay_hash_matched={matched:?}"
            );
        }
    }

    // Cross-event-type mismatches must all fail closed.
    let wrong_pairs = [
        (
            AuditEventType::ProposalRejected,
            WindowCloseReason::Applied,
            Some(true),
        ),
        (
            AuditEventType::ProposalRejected,
            WindowCloseReason::Vetoed,
            None,
        ),
        (
            AuditEventType::ProposalVetoed,
            WindowCloseReason::Superseded,
            None,
        ),
        (
            AuditEventType::ProposalVetoed,
            WindowCloseReason::EvidenceDiverged,
            Some(false),
        ),
    ];
    for (event_type, reason, matched) in wrong_pairs {
        let record = proposal_row(
            ProposalId::new(),
            familiar_id,
            event_type,
            reason.tag(),
            None,
            Some(
                serde_json::to_string(&ProposalWindowCloseAuditDetail {
                    reason,
                    replay_hash_matched: matched,
                    rationale: None,
                })
                .unwrap(),
            ),
            AFTER_DEADLINE,
        );
        assert!(record.validate_event_detail().is_err());
    }
}

// ---------------------------------------------------------------------------
// Criterion 7: Full 4×4 ApprovalPathKind × display-label cross-product
// ---------------------------------------------------------------------------

#[test]
fn c7_full_label_variant_cross_product_and_invalid_labels() {
    let variants = [
        ApprovalPathKind::AutoRegression,
        ApprovalPathKind::FamiliarCoherence,
        ApprovalPathKind::HumanApproval,
        ApprovalPathKind::HumanApprovalWithRationale,
    ];
    let labels = ["auto", "familiar_review", "human_review", "human_required"];

    let mut valid_count = 0usize;
    let mut mismatch_count = 0usize;

    for (vi, variant) in variants.iter().enumerate() {
        for (li, label) in labels.iter().enumerate() {
            let veto_deadline = match variant {
                ApprovalPathKind::FamiliarCoherence => Some(DEADLINE),
                ApprovalPathKind::AutoRegression
                | ApprovalPathKind::HumanApproval
                | ApprovalPathKind::HumanApprovalWithRationale => None,
            };
            let envelope = ApprovalPathWireEnvelope {
                variant: *variant,
                label: (*label).into(),
                veto_deadline,
                affected_surfaces: vec![SurfaceId::new(EDITABLE_SURFACE)],
            };
            let wire_json = serde_json::to_string(&envelope).expect("serialize wire");
            if vi == li {
                valid_count += 1;
                assert!(envelope.validate_label_round_trip().is_ok());
                let decoded: ApprovalPathWireEnvelope =
                    serde_json::from_str(&wire_json).expect("diagonal wire deserializes");
                assert_eq!(decoded, envelope);
            } else {
                mismatch_count += 1;
                assert!(
                    envelope.validate_label_round_trip().is_err(),
                    "off-diagonal ({variant:?}, {label}) must fail validation"
                );
                assert!(
                    serde_json::from_str::<ApprovalPathWireEnvelope>(&wire_json).is_err(),
                    "off-diagonal ({variant:?}, {label}) must fail deserialization"
                );
            }
        }
    }
    assert_eq!(valid_count, 4);
    assert_eq!(mismatch_count, 12);

    // Unknown, case-variant, and whitespace-padded labels fail closed.
    let bad_labels = [
        "",
        " ",
        "Auto",
        "AUTO",
        "Familiar_Review",
        "Human_Review",
        "HUMAN_REQUIRED",
        " auto",
        "auto ",
        "familiar_review\n",
        "tier_0",
        "logged",
        "free",
    ];
    for bad in bad_labels {
        assert_eq!(
            ApprovalPath::from_display_label(bad),
            None,
            "unexpectedly parsed label {bad:?}"
        );
        let envelope = ApprovalPathWireEnvelope {
            variant: ApprovalPathKind::AutoRegression,
            label: bad.into(),
            veto_deadline: None,
            affected_surfaces: vec![SurfaceId::new(EDITABLE_SURFACE)],
        };
        assert!(envelope.validate_label_round_trip().is_err());
        let json = serde_json::to_string(&envelope).unwrap();
        assert!(serde_json::from_str::<ApprovalPathWireEnvelope>(&json).is_err());
    }
}

// ---------------------------------------------------------------------------
// Criterion 8: Side-by-side IdentityAwarePattern + AdvisoryProbes isolation
// ---------------------------------------------------------------------------

#[test]
fn c8_advisory_probes_never_rescue_broken_identity_or_override_coherent_identity() {
    let weave = identity_aware_weave();
    let commitment = [0x55; 32];

    // 1. All-green unflagged advisory probe (confidence 1.0) NEVER rescues broken identity.
    let green_probes = AdvisoryProbes {
        results: vec![AdvisoryProbeResult::new(
            "semantic_drift",
            "synthetic all-clear probe",
            Some(1.0),
            Some("looks coherent".into()),
            false,
        )],
    };
    assert!(!green_probes.any_flagged());
    assert!(green_probes.results[0].validate().is_ok());

    let broken_req = MutationRequest {
        surface: SurfaceId::new(EDITABLE_SURFACE),
        writer: WriterId::new(FAMILIAR_WRITER),
        channel: Channel::Mutation,
        identity_context: None,
    };
    assert!(matches!(
        validate_fail_closed(&weave, &broken_req),
        Verdict::Reject {
            reason: RejectReason::WeaveBroken { .. }
        }
    ));

    // 2. Flagged advisory probe NEVER overrides coherent deterministic Gate-4 predicate.
    let flagged_probes = AdvisoryProbes {
        results: vec![AdvisoryProbeResult::new(
            "semantic_drift",
            "synthetic alarm probe",
            Some(0.99),
            Some("possible drift".into()),
            true,
        )],
    };
    assert!(flagged_probes.any_flagged());
    assert!(flagged_probes.results[0].validate().is_ok());

    let coherent_req = MutationRequest {
        surface: SurfaceId::new(EDITABLE_SURFACE),
        writer: WriterId::new(FAMILIAR_WRITER),
        channel: Channel::Mutation,
        identity_context: Some(matching_identity_context(commitment)),
    };
    assert!(validate_fail_closed(&weave, &coherent_req).permits_write());

    // 3. Empty advisory probes block means "no advisory signals ran", distinct from gate checks.
    let empty_probes = AdvisoryProbes::empty();
    assert!(!empty_probes.any_flagged());
    assert!(empty_probes.results.is_empty());

    // 4. Authoritative flag or out-of-range confidence fails closed at deserialize and validate.
    let invalid_wire_payloads = [
        r#"{"kind":"drift","label":"bad","confidence":0.5,"signal":null,"flagged":false,"is_authoritative":true}"#,
        r#"{"kind":"drift","label":"bad","confidence":-0.01,"signal":null,"flagged":false,"is_authoritative":false}"#,
        r#"{"kind":"drift","label":"bad","confidence":1.01,"signal":null,"flagged":false,"is_authoritative":false}"#,
    ];
    for payload in invalid_wire_payloads {
        assert!(
            serde_json::from_str::<AdvisoryProbeResult>(payload).is_err(),
            "expected fail-closed deser for {payload}"
        );
    }

    let mut nan_probe = AdvisoryProbeResult::new("drift", "nan", Some(f64::NAN), None, false);
    assert!(nan_probe.validate().is_err());
    nan_probe.confidence = Some(f64::INFINITY);
    assert!(nan_probe.validate().is_err());
    nan_probe.confidence = Some(0.5);
    nan_probe.is_authoritative = true;
    assert!(nan_probe.validate().is_err());
}
