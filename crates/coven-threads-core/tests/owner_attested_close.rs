//! Owner-attested `recovery_unresolved` close (#144, criterion 4.2 option B).
//!
//! Rules R1–R6 and H1–H8 are defined in
//! `docs/reviews/2026-12-06-owner-attested-close.md`. Every test uses
//! synthetic fixtures and an in-memory store.

use coven_threads_core::{
    check_owner_attested_close, AttestationMethod, AuditEventType, CloseWriteOutcome,
    CommittedAuditRow, FamiliarId, OwnerAttestation, OwnerAttestedCloseAuditDetail,
    OwnerAttestedCloseRefusal, ProposalId, SurfaceId, UnresolvedEligibility, WardAuditRecord,
    WindowCloseReason, WriterId, WARD_AUDIT_MIGRATION_V020_SQL, WARD_AUDIT_MIGRATION_V030_SQL,
    WARD_AUDIT_ROLLBACK_V030_SQL, WARD_AUDIT_SCHEMA_SQL, WARD_AUDIT_SCHEMA_STATE_CURRENT_V020,
    WARD_AUDIT_SCHEMA_STATE_CURRENT_V030, WARD_AUDIT_SCHEMA_STATE_LEGACY_V013,
    WARD_AUDIT_SCHEMA_STATE_MISSING, WARD_AUDIT_SCHEMA_STATE_SQL, WARD_AUDIT_SCHEMA_STATE_UNKNOWN,
    WARD_AUDIT_SCHEMA_V020_SQL,
};
use rusqlite::{params, Connection};
use time::{macros::datetime, OffsetDateTime};
use uuid::Uuid;

const OWNER: &str = "owner:val";
const PROPOSAL: &str = "00000000-0000-4000-8000-000000000001";
const OTHER_PROPOSAL: &str = "00000000-0000-4000-8000-000000000002";
const FAMILIAR: &str = "00000000-0000-4000-8000-0000000000f1";
const REPLAY_HASH: &str = "1111111111111111111111111111111111111111111111111111111111111111";
const EVIDENCE: &str = "2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a";
const STAGED: OffsetDateTime = datetime!(2026-11-01 00:00:00 UTC);
/// Coven's durability marker: the highest committed audit id when it was
/// written. The pre-marker fixtures commit their receipt as id 1.
const MARKER_ID: i64 = 1;
const DEADLINE: OffsetDateTime = datetime!(2026-11-01 01:00:00 UTC);
const AFTER_DEADLINE: OffsetDateTime = datetime!(2026-11-02 00:00:00 UTC);

const LEGACY_V013_SQL: &str = r#"
CREATE TABLE IF NOT EXISTS ward_audit (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type    TEXT    NOT NULL CHECK (event_type IN (
                      'proposal_submitted','proposal_approved','proposal_rejected',
                      'proposal_vetoed','ward_updated','validation_verdict',
                      'compaction_ledger')),
    proposal_id   TEXT,
    familiar_id   TEXT    NOT NULL,
    ward_version  TEXT,
    ward_hash     BLOB    NOT NULL,
    tier          TEXT,
    decision      TEXT    NOT NULL,
    approver      TEXT,
    diff_hash     BLOB,
    files_touched TEXT    NOT NULL, -- JSON array of surface ids
    channel       TEXT,
    thread_id     TEXT,
    submitted_at  TEXT    NOT NULL, -- RFC 3339
    decided_at    TEXT    NOT NULL, -- RFC 3339
    recorded_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE INDEX IF NOT EXISTS ward_audit_familiar_idx ON ward_audit (familiar_id, recorded_at);
CREATE INDEX IF NOT EXISTS ward_audit_event_idx    ON ward_audit (event_type, recorded_at);

CREATE TRIGGER IF NOT EXISTS ward_audit_append_only_update
BEFORE UPDATE ON ward_audit
BEGIN
    SELECT RAISE(ABORT, 'ward_audit is append-only (RFC-0001 §5.6)');
END;

CREATE TRIGGER IF NOT EXISTS ward_audit_append_only_delete
BEFORE DELETE ON ward_audit
BEGIN
    SELECT RAISE(ABORT, 'ward_audit is append-only (RFC-0001 §5.6)');
END;
"#;

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

fn proposal(id: &str) -> ProposalId {
    ProposalId(Uuid::parse_str(id).unwrap())
}

fn familiar() -> FamiliarId {
    FamiliarId(Uuid::parse_str(FAMILIAR).unwrap())
}

fn rfc3339(at: OffsetDateTime) -> String {
    at.format(&time::format_description::well_known::Rfc3339)
        .unwrap()
}

fn interrupted_apply() -> OwnerAttestation {
    OwnerAttestation::new(
        proposal(PROPOSAL),
        WriterId::new(OWNER),
        AttestationMethod::OwnerCommand,
        EVIDENCE.to_string(),
        REPLAY_HASH.to_string(),
        UnresolvedEligibility::InterruptedApply,
        true,
        false,
        STAGED,
        None,
    )
}

fn pre_marker() -> OwnerAttestation {
    OwnerAttestation::new(
        proposal(PROPOSAL),
        WriterId::new(OWNER),
        AttestationMethod::OwnerCommand,
        EVIDENCE.to_string(),
        REPLAY_HASH.to_string(),
        UnresolvedEligibility::PreMarkerHistory,
        false,
        false,
        STAGED,
        Some(MARKER_ID),
    )
}

fn close_record(attestation: OwnerAttestation) -> WardAuditRecord {
    WardAuditRecord::for_owner_attested_close(
        familiar(),
        &[0xaa; 32],
        vec![SurfaceId::new("TOOLS.md")],
        None,
        attestation,
        "owner reviewed the target and cannot tell whether the write landed".into(),
        STAGED,
        AFTER_DEADLINE,
    )
    .expect("valid owner-attested close")
}

fn hist(event_type: AuditEventType, decision: &str, detail: Option<&str>) -> WardAuditRecord {
    hist_for(PROPOSAL, event_type, decision, detail)
}

fn hist_for(
    id: &str,
    event_type: AuditEventType,
    decision: &str,
    detail: Option<&str>,
) -> WardAuditRecord {
    WardAuditRecord {
        event_type,
        proposal_id: Some(proposal(id)),
        familiar_id: familiar(),
        ward_version: None,
        ward_hash: vec![0xaa; 32],
        tier: None,
        decision: decision.into(),
        approver: None,
        diff_hash: None,
        detail: detail.map(str::to_string),
        files_touched: vec![SurfaceId::new("TOOLS.md")],
        channel: None,
        thread_id: None,
        submitted_at: STAGED,
        decided_at: STAGED,
    }
}

fn opening_detail(deadline: OffsetDateTime) -> String {
    serde_json::json!({
        "approval_path_label": "familiar_review",
        "deadline": rfc3339(deadline),
        "earliest_close": rfc3339(STAGED + time::Duration::minutes(1)),
        "evidence_replay_hash_hex": REPLAY_HASH,
        "affected_regions": []
    })
    .to_string()
}

fn submission() -> WardAuditRecord {
    hist(AuditEventType::ProposalSubmitted, "submitted", None)
}

fn opening() -> WardAuditRecord {
    let detail = opening_detail(DEADLINE);
    hist(
        AuditEventType::ProposalWindowOpened,
        "opened",
        Some(&detail),
    )
}

fn intent() -> WardAuditRecord {
    // Coven's intent detail is its own `ProposalApplyingState` JSON object.
    hist(
        AuditEventType::ValidationVerdict,
        "proposal-apply-intent",
        Some(r#"{"synthetic":"applying-state"}"#),
    )
}

fn revalidation_failed() -> WardAuditRecord {
    hist(
        AuditEventType::ProposalRejected,
        "revalidation_failed",
        Some(r#"{"reason":"revalidation_failed","replay_hash_matched":false,"rationale":null}"#),
    )
}

fn interrupted_history() -> Vec<WardAuditRecord> {
    vec![submission(), opening(), intent()]
}

fn pre_marker_history() -> Vec<WardAuditRecord> {
    vec![submission(), opening()]
}

/// History rows with their committed ids, in insertion order from 1, as
/// `seed` commits them into a fresh store.
fn ids(history: &[WardAuditRecord]) -> Vec<CommittedAuditRow> {
    history
        .iter()
        .enumerate()
        .map(|(index, record)| CommittedAuditRow::new(index as i64 + 1, record.clone()))
        .collect()
}

fn owner() -> WriterId {
    WriterId::new(OWNER)
}

// ---------------------------------------------------------------------------
// Store helpers
// ---------------------------------------------------------------------------

fn state(conn: &Connection) -> String {
    conn.query_row(WARD_AUDIT_SCHEMA_STATE_SQL, [], |row| row.get(0))
        .unwrap()
}

fn fresh_v030() -> Connection {
    let conn = Connection::open_in_memory().unwrap();
    conn.execute_batch(WARD_AUDIT_SCHEMA_SQL).unwrap();
    conn
}

fn fresh_v020() -> Connection {
    let conn = Connection::open_in_memory().unwrap();
    conn.execute_batch(WARD_AUDIT_SCHEMA_V020_SQL).unwrap();
    assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_CURRENT_V020);
    conn
}

fn insert(conn: &Connection, record: &WardAuditRecord) -> rusqlite::Result<i64> {
    conn.execute(
        "INSERT INTO ward_audit (event_type, proposal_id, familiar_id, ward_version, ward_hash,
             tier, decision, approver, diff_hash, detail, files_touched, channel, thread_id,
             submitted_at, decided_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
        params![
            record.event_type.tag(),
            record.proposal_id.map(|id| id.0.to_string()),
            record.familiar_id.0.to_string(),
            record.ward_version,
            record.ward_hash,
            record.tier,
            record.decision,
            record.approver.as_ref().map(|w| w.as_str().to_string()),
            record.diff_hash,
            record.detail,
            serde_json::to_string(&record.files_touched).unwrap(),
            None::<String>,
            None::<String>,
            rfc3339(record.submitted_at),
            rfc3339(record.decided_at),
        ],
    )?;
    Ok(conn.last_insert_rowid())
}

fn seed(conn: &Connection, history: &[WardAuditRecord]) {
    for record in history {
        insert(conn, record).expect("history row seeds");
    }
}

type Row = (
    i64,
    String,
    Option<String>,
    String,
    Option<String>,
    Option<String>,
);

fn rows(conn: &Connection) -> Vec<Row> {
    let mut stmt = conn
        .prepare(
            "SELECT id, event_type, proposal_id, decision, approver, detail
             FROM main.ward_audit ORDER BY id",
        )
        .unwrap();
    stmt.query_map([], |r| {
        Ok((
            r.get(0)?,
            r.get(1)?,
            r.get(2)?,
            r.get(3)?,
            r.get(4)?,
            r.get(5)?,
        ))
    })
    .unwrap()
    .collect::<rusqlite::Result<_>>()
    .unwrap()
}

fn terminal_count(conn: &Connection) -> i64 {
    conn.query_row(
        "SELECT COUNT(*) FROM ward_audit WHERE proposal_id = ?1 AND event_type IN
            ('proposal_approved','proposal_rejected','proposal_vetoed','proposal_outcome_unresolved')",
        [PROPOSAL],
        |row| row.get(0),
    )
    .unwrap()
}

fn store_refuses(conn: &Connection, record: &WardAuditRecord) -> String {
    let before = rows(conn);
    let error = insert(conn, record).expect_err("store must refuse the row");
    assert_eq!(
        rows(conn),
        before,
        "a refused insert leaves history unchanged"
    );
    error.to_string()
}

fn trigger_names(conn: &Connection) -> Vec<String> {
    let mut stmt = conn
        .prepare("SELECT name FROM main.sqlite_master WHERE type='trigger' ORDER BY name")
        .unwrap();
    stmt.query_map([], |r| r.get(0))
        .unwrap()
        .collect::<rusqlite::Result<_>>()
        .unwrap()
}

/// A raw row whose detail is caller-supplied JSON text, for malformed input.
fn raw_close(detail: Option<&str>, approver: Option<&str>) -> WardAuditRecord {
    let mut record = hist(
        AuditEventType::ProposalOutcomeUnresolved,
        "recovery_unresolved",
        detail,
    );
    record.approver = approver.map(WriterId::new);
    record.decided_at = AFTER_DEADLINE;
    record
}

fn detail_json(record: &WardAuditRecord) -> serde_json::Value {
    serde_json::from_str(record.detail.as_deref().unwrap()).unwrap()
}

// ---------------------------------------------------------------------------
// Meaning and tags
// ---------------------------------------------------------------------------

#[test]
fn recovery_unresolved_means_outcome_unknown_may_have_been_written() {
    assert_eq!(
        WindowCloseReason::RecoveryUnresolved.tag(),
        "recovery_unresolved"
    );
    assert_eq!(
        serde_json::to_string(&WindowCloseReason::RecoveryUnresolved).unwrap(),
        "\"recovery_unresolved\""
    );
    assert_eq!(
        AuditEventType::ProposalOutcomeUnresolved.tag(),
        "proposal_outcome_unresolved"
    );
    assert_eq!(
        WindowCloseReason::RecoveryUnresolved.write_outcome(),
        CloseWriteOutcome::MayHaveBeenWritten
    );
    assert_eq!(
        WindowCloseReason::Applied.write_outcome(),
        CloseWriteOutcome::Written
    );
    for reason in [
        WindowCloseReason::Vetoed,
        WindowCloseReason::EvidenceDiverged,
        WindowCloseReason::RevalidationFailed,
        WindowCloseReason::Superseded,
    ] {
        assert_eq!(reason.write_outcome(), CloseWriteOutcome::NotWritten);
    }
    assert_eq!(
        WindowCloseReason::RecoveryUnresolved.terminal_event(),
        AuditEventType::ProposalOutcomeUnresolved
    );
}

// ---------------------------------------------------------------------------
// Schema lifecycle
// ---------------------------------------------------------------------------

#[test]
fn fresh_install_creates_current_v030_and_reruns_idempotently() {
    let conn = Connection::open_in_memory().unwrap();
    assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_MISSING);
    conn.execute_batch(WARD_AUDIT_SCHEMA_SQL).unwrap();
    assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_CURRENT_V030);
    assert!(trigger_names(&conn)
        .contains(&"ward_audit_require_owner_attested_close_insert".to_string()));
    seed(&conn, &interrupted_history());
    let before = rows(&conn);
    conn.execute_batch(WARD_AUDIT_SCHEMA_SQL).unwrap();
    assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_CURRENT_V030);
    assert_eq!(rows(&conn), before);
}

#[test]
fn v020_store_migrates_to_v030_preserving_every_row() {
    let conn = fresh_v020();
    seed(&conn, &interrupted_history());
    seed(
        &conn,
        &[
            hist_for(
                OTHER_PROPOSAL,
                AuditEventType::ProposalSubmitted,
                "submitted",
                None,
            ),
            {
                let d = opening_detail(DEADLINE);
                hist_for(
                    OTHER_PROPOSAL,
                    AuditEventType::ProposalWindowOpened,
                    "opened",
                    Some(&d),
                )
            },
            hist_for(
                OTHER_PROPOSAL,
                AuditEventType::ProposalRejected,
                "revalidation_failed",
                Some(
                    r#"{"reason":"revalidation_failed","replay_hash_matched":false,"rationale":null}"#,
                ),
            ),
        ],
    );
    let before = rows(&conn);
    // The v0.3.0 initializer refuses a v0.2.0 store: it must be migrated.
    assert!(conn.execute_batch(WARD_AUDIT_SCHEMA_SQL).is_err());
    conn.execute_batch("ROLLBACK").unwrap();
    assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_CURRENT_V020);

    conn.execute_batch(WARD_AUDIT_MIGRATION_V030_SQL).unwrap();
    assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_CURRENT_V030);
    assert_eq!(rows(&conn), before, "ids and contents survive the rebuild");
    // Append-only still holds after the rebuild.
    assert!(conn.execute("DELETE FROM ward_audit", []).is_err());
    assert!(conn
        .execute("UPDATE ward_audit SET decision='x'", [])
        .is_err());
    // The migrated store accepts the new close, and the AUTOINCREMENT sequence continued.
    let id = insert(&conn, &close_record(interrupted_apply())).unwrap();
    assert_eq!(id, before.last().unwrap().0 + 1);
    assert_eq!(terminal_count(&conn), 1);
}

#[test]
fn legacy_v013_store_reaches_v030_through_both_migrations() {
    let conn = Connection::open_in_memory().unwrap();
    conn.execute_batch(LEGACY_V013_SQL).unwrap();
    conn.execute(
        "INSERT INTO ward_audit (event_type, proposal_id, familiar_id, ward_hash, decision,
             files_touched, submitted_at, decided_at)
         VALUES ('validation_verdict', NULL, ?1, X'00', 'permit', '[]',
                 '2026-07-01T00:00:00Z', '2026-07-01T00:00:00Z')",
        [FAMILIAR],
    )
    .unwrap();
    assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_LEGACY_V013);
    assert!(conn.execute_batch(WARD_AUDIT_MIGRATION_V030_SQL).is_err());
    conn.execute_batch("ROLLBACK").unwrap();
    assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_LEGACY_V013);
    conn.execute_batch(WARD_AUDIT_MIGRATION_V020_SQL).unwrap();
    conn.execute_batch(WARD_AUDIT_MIGRATION_V030_SQL).unwrap();
    assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_CURRENT_V030);
    assert_eq!(rows(&conn).len(), 1);
}

#[test]
fn rerunning_v030_migration_refuses_and_preserves_store() {
    let conn = fresh_v020();
    seed(&conn, &interrupted_history());
    conn.execute_batch(WARD_AUDIT_MIGRATION_V030_SQL).unwrap();
    let before = rows(&conn);
    let triggers = trigger_names(&conn);
    assert!(conn.execute_batch(WARD_AUDIT_MIGRATION_V030_SQL).is_err());
    conn.execute_batch("ROLLBACK").unwrap();
    assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_CURRENT_V030);
    assert_eq!(rows(&conn), before);
    assert_eq!(trigger_names(&conn), triggers);
}

#[test]
fn rollback_without_new_reason_restores_exact_v020() {
    let conn = fresh_v020();
    seed(&conn, &interrupted_history());
    let v020_triggers = trigger_names(&conn);
    conn.execute_batch(WARD_AUDIT_MIGRATION_V030_SQL).unwrap();
    let before = rows(&conn);
    conn.execute_batch(WARD_AUDIT_ROLLBACK_V030_SQL).unwrap();
    assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_CURRENT_V020);
    assert_eq!(rows(&conn), before);
    assert_eq!(trigger_names(&conn), v020_triggers);
    // A v0.2.0 store cannot hold the new terminal at all.
    let error = store_refuses(&conn, &close_record(interrupted_apply()));
    assert!(error.contains("CHECK"), "{error}");
    // And it can move forward again.
    conn.execute_batch(WARD_AUDIT_MIGRATION_V030_SQL).unwrap();
    assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_CURRENT_V030);
}

#[test]
fn rollback_from_fresh_v030_without_new_reason_restores_v020() {
    let conn = fresh_v030();
    seed(&conn, &pre_marker_history());
    let before = rows(&conn);
    conn.execute_batch(WARD_AUDIT_ROLLBACK_V030_SQL).unwrap();
    assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_CURRENT_V020);
    assert_eq!(rows(&conn), before);
}

#[test]
fn rollback_refuses_while_a_new_reason_row_exists() {
    let conn = fresh_v030();
    seed(&conn, &interrupted_history());
    insert(&conn, &close_record(interrupted_apply())).unwrap();
    let before = rows(&conn);
    let triggers = trigger_names(&conn);
    let error = conn
        .execute_batch(WARD_AUDIT_ROLLBACK_V030_SQL)
        .unwrap_err();
    conn.execute_batch("ROLLBACK").unwrap();
    // The rollback's own pre-guard refuses (its TEMP `ok = 1` check), before
    // any copy into the v0.2.0 table could fail on that table's CHECK.
    assert!(
        error
            .to_string()
            .contains("CHECK constraint failed: ok = 1"),
        "{error}"
    );
    assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_CURRENT_V030);
    assert_eq!(
        rows(&conn),
        before,
        "the outcome-unknown close is preserved"
    );
    assert_eq!(trigger_names(&conn), triggers);
}

#[test]
fn unknown_schema_fails_closed_for_every_entry_point() {
    // v0.3.0 with the owner-attestation trigger removed.
    let missing_trigger = fresh_v030();
    missing_trigger
        .execute_batch("DROP TRIGGER ward_audit_require_owner_attested_close_insert")
        .unwrap();
    // v0.2.0 with the v0.3.0 trigger name grafted on.
    let grafted = fresh_v020();
    grafted
        .execute_batch(
            "CREATE TRIGGER main.ward_audit_require_owner_attested_close_insert
             BEFORE INSERT ON ward_audit WHEN 0 BEGIN SELECT 1; END",
        )
        .unwrap();
    // v0.3.0 with a weakened single-terminal trigger.
    let weakened = fresh_v030();
    weakened
        .execute_batch(
            "DROP TRIGGER ward_audit_require_single_terminal_insert;
             CREATE TRIGGER main.ward_audit_require_single_terminal_insert
             BEFORE INSERT ON ward_audit
             WHEN NEW.event_type IN ('proposal_approved','proposal_rejected','proposal_vetoed')
                 AND (NEW.proposal_id IS NULL OR EXISTS (SELECT 1 FROM ward_audit
                     WHERE proposal_id = NEW.proposal_id AND event_type IN
                         ('proposal_approved','proposal_rejected','proposal_vetoed')))
             BEGIN SELECT RAISE(ABORT, 'proposal requires exactly one terminal event'); END",
        )
        .unwrap();
    for conn in [missing_trigger, grafted, weakened] {
        assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_UNKNOWN);
        for sql in [
            WARD_AUDIT_SCHEMA_SQL,
            WARD_AUDIT_MIGRATION_V030_SQL,
            WARD_AUDIT_ROLLBACK_V030_SQL,
            WARD_AUDIT_SCHEMA_V020_SQL,
        ] {
            let before = trigger_names(&conn);
            assert!(conn.execute_batch(sql).is_err());
            conn.execute_batch("ROLLBACK").unwrap();
            assert_eq!(trigger_names(&conn), before);
            assert_eq!(state(&conn), WARD_AUDIT_SCHEMA_STATE_UNKNOWN);
        }
    }
}

// ---------------------------------------------------------------------------
// Validator and store: valid closes
// ---------------------------------------------------------------------------

#[test]
fn valid_interrupted_apply_close_is_accepted_once_and_preserves_evidence() {
    let record = close_record(interrupted_apply());
    assert_eq!(record.event_type, AuditEventType::ProposalOutcomeUnresolved);
    assert_eq!(record.decision, "recovery_unresolved");
    assert_eq!(record.approver, Some(owner()));
    record.validate_event_detail().unwrap();
    check_owner_attested_close(&record, &ids(&interrupted_history()), &owner()).unwrap();

    let conn = fresh_v030();
    seed(&conn, &interrupted_history());
    let evidence = rows(&conn);
    insert(&conn, &record).unwrap();
    assert_eq!(terminal_count(&conn), 1);
    let after = rows(&conn);
    assert_eq!(
        &after[..evidence.len()],
        &evidence[..],
        "opening, receipt and intent preserved"
    );
    let detail: OwnerAttestedCloseAuditDetail =
        serde_json::from_str(after.last().unwrap().5.as_deref().unwrap()).unwrap();
    assert_eq!(detail.reason, WindowCloseReason::RecoveryUnresolved);
    assert_eq!(detail.replay_hash_matched, None);
}

#[test]
fn pre_marker_history_is_eligible_even_when_opened_after_the_marker() {
    // Eligibility is keyed to the receipt's committed id (1, at the marker);
    // the opening's id (2, after the marker) and timestamps do not matter.
    for opened_at in [STAGED, STAGED + time::Duration::days(30)] {
        let mut history = pre_marker_history();
        history[1].decided_at = opened_at;
        let record = close_record(pre_marker());
        check_owner_attested_close(&record, &ids(&history), &owner()).unwrap();
        let conn = fresh_v030();
        seed(&conn, &history);
        insert(&conn, &record).unwrap();
        assert_eq!(terminal_count(&conn), 1);
    }
}

// ---------------------------------------------------------------------------
// Refusals
// ---------------------------------------------------------------------------

#[test]
fn reason_without_attestation_is_refused() {
    let detail = r#"{"reason":"recovery_unresolved","replay_hash_matched":null,"rationale":"owner says so"}"#;
    let record = raw_close(Some(detail), Some(OWNER));
    assert!(record.validate_event_detail().is_err());
    let conn = fresh_v030();
    seed(&conn, &interrupted_history());
    store_refuses(&conn, &record);
    store_refuses(&conn, &raw_close(None, Some(OWNER)));
    store_refuses(&conn, &raw_close(Some("{not json"), Some(OWNER)));
}

/// A record built from what the option-A reconciler holds (window facts, no
/// owner principal, no owner request digest, no rationale) is refused at every
/// layer. This does not prove "never automatic": a daemon path that fabricates
/// the owner fields produces a well-formed record, which only H7 refuses, and
/// only when the caller passes the authenticated owner. That boundary is
/// characterized in `owner_attested_close_review.rs` and is Coven's to keep.
#[test]
fn a_record_without_the_owner_ceremony_fields_is_refused() {
    let mut detail = detail_json(&close_record(interrupted_apply()));
    detail["attestation"]["owner_principal"] = "coven-daemon:recovery".into();
    detail["attestation"]["method"] = "automatic_recovery".into();
    detail["attestation"]["evidence_sha256"] = "".into();
    detail["rationale"] = "".into();
    let text = detail.to_string();
    for approver in [None, Some("coven-daemon:recovery")] {
        let record = raw_close(Some(&text), approver);
        assert!(record.validate_event_detail().is_err());
        assert!(
            check_owner_attested_close(&record, &ids(&interrupted_history()), &owner()).is_err()
        );
        let conn = fresh_v030();
        seed(&conn, &interrupted_history());
        store_refuses(&conn, &record);
        assert_eq!(terminal_count(&conn), 0);
    }
    // Each owner-only input is necessary on its own.
    let valid = detail_json(&close_record(interrupted_apply()));
    for (path, value) in [
        (
            "/attestation/method",
            serde_json::json!("automatic_recovery"),
        ),
        ("/attestation/evidence_sha256", serde_json::json!("")),
        (
            "/attestation/evidence_sha256",
            serde_json::json!(EVIDENCE.to_uppercase()),
        ),
        ("/rationale", serde_json::json!("  ")),
    ] {
        let mut changed = valid.clone();
        *changed.pointer_mut(path).unwrap() = value;
        let record = raw_close(Some(&changed.to_string()), Some(OWNER));
        assert!(record.validate_event_detail().is_err(), "{path}");
        let conn = fresh_v030();
        seed(&conn, &interrupted_history());
        store_refuses(&conn, &record);
    }
}

#[test]
fn non_owner_is_refused_by_the_validator() {
    let record = close_record(interrupted_apply());
    let refusal = check_owner_attested_close(
        &record,
        &ids(&interrupted_history()),
        &WriterId::new("principal:mallory"),
    )
    .unwrap_err();
    assert_eq!(refusal, OwnerAttestedCloseRefusal::NonOwner);
    assert_eq!(refusal.rule(), "H7");
    // The approver must be the attesting owner (R3).
    let mut record = close_record(interrupted_apply());
    record.approver = Some(WriterId::new("principal:mallory"));
    assert!(record.validate_event_detail().is_err());
    let conn = fresh_v030();
    seed(&conn, &interrupted_history());
    store_refuses(&conn, &record);
}

#[test]
fn attestation_bound_to_another_proposal_or_window_is_refused() {
    let mut other = interrupted_apply();
    other.proposal_id = proposal(OTHER_PROPOSAL);
    let mut detail = detail_json(&close_record(interrupted_apply()));
    detail["attestation"]["proposal_id"] = OTHER_PROPOSAL.into();
    let record = raw_close(Some(&detail.to_string()), Some(OWNER));
    assert!(record.validate_event_detail().is_err());
    let conn = fresh_v030();
    seed(&conn, &interrupted_history());
    store_refuses(&conn, &record);

    let mut wrong_window = interrupted_apply();
    wrong_window.opening_evidence_replay_hash = "3".repeat(64);
    let record = close_record(wrong_window);
    assert_eq!(
        check_owner_attested_close(&record, &ids(&interrupted_history()), &owner()).unwrap_err(),
        OwnerAttestedCloseRefusal::OpeningBindingMismatch
    );
    store_refuses(&conn, &record);
}

#[test]
fn ineligible_histories_are_refused() {
    // Receipt committed after the marker (id 1 > marker 0), with no intent
    // and no applying sidecar: option A owns it, whatever the clock said (H8).
    let mut after_marker = pre_marker();
    after_marker.store_marker_audit_id = Some(0);
    let record = close_record(after_marker);
    assert_eq!(
        check_owner_attested_close(&record, &ids(&pre_marker_history()), &owner()).unwrap_err(),
        OwnerAttestedCloseRefusal::ReceiptAfterMarker
    );
    let conn = fresh_v030();
    seed(&conn, &pre_marker_history());
    store_refuses(&conn, &record);
    // Interrupted apply claimed with neither an intent nor a sidecar.
    let mut no_facts = interrupted_apply();
    no_facts.apply_intent_present = false;
    // Pre-marker claimed with no recorded marker, or a negative one.
    let mut no_marker = pre_marker();
    no_marker.store_marker_audit_id = None;
    let mut negative_marker = pre_marker();
    negative_marker.store_marker_audit_id = Some(-1);
    for attestation in [no_facts, no_marker, negative_marker] {
        assert!(WardAuditRecord::for_owner_attested_close(
            familiar(),
            &[0xaa; 32],
            vec![],
            None,
            attestation.clone(),
            "owner text".into(),
            STAGED,
            AFTER_DEADLINE,
        )
        .is_err());
        let mut record = close_record(interrupted_apply());
        let mut detail = detail_json(&record);
        detail["attestation"] = serde_json::to_value(&attestation).unwrap();
        record.detail = Some(detail.to_string());
        let conn = fresh_v030();
        seed(&conn, &pre_marker_history());
        store_refuses(&conn, &record);
    }
}

#[test]
fn contradictory_histories_remain_integrity_incidents() {
    let record = close_record(interrupted_apply());
    let duplicate_opening = vec![submission(), opening(), opening(), intent()];
    let no_intent_row = pre_marker_history();
    let no_submission = vec![opening(), intent()];
    let mut wrong_receipt = interrupted_history();
    wrong_receipt[0].submitted_at = STAGED + time::Duration::seconds(1);
    let legacy_untyped = vec![
        submission(),
        opening(),
        intent(),
        hist(AuditEventType::ProposalRejected, "proposal_expired", None),
    ];
    let cases = [
        (
            duplicate_opening.clone(),
            OwnerAttestedCloseRefusal::DuplicateOpening,
        ),
        (
            no_intent_row.clone(),
            OwnerAttestedCloseRefusal::ContradictoryIntent,
        ),
        (
            no_submission.clone(),
            OwnerAttestedCloseRefusal::SubmissionMismatch,
        ),
        (
            wrong_receipt.clone(),
            OwnerAttestedCloseRefusal::SubmissionMismatch,
        ),
        (legacy_untyped, OwnerAttestedCloseRefusal::ExistingTerminal),
        (vec![submission()], OwnerAttestedCloseRefusal::NoWindow),
    ];
    for (history, expected) in cases {
        assert_eq!(
            check_owner_attested_close(&record, &ids(&history), &owner()).unwrap_err(),
            expected
        );
    }
    // The attestation denies an intent the store holds.
    let mut denies = interrupted_apply();
    denies.apply_intent_present = false;
    denies.applying_sidecar_retained = true;
    let denies = close_record(denies);
    assert_eq!(
        check_owner_attested_close(&denies, &ids(&interrupted_history()), &owner()).unwrap_err(),
        OwnerAttestedCloseRefusal::ContradictoryIntent
    );
    // The store enforces the same rules on the histories it can hold.
    for (history, candidate) in [
        (duplicate_opening, &record),
        (no_intent_row, &record),
        (no_submission, &record),
        (wrong_receipt, &record),
        (interrupted_history(), &denies),
    ] {
        let conn = fresh_v030();
        seed(&conn, &history);
        store_refuses(&conn, candidate);
        assert_eq!(terminal_count(&conn), 0);
    }
}

#[test]
fn exactly_one_terminal_is_still_enforced() {
    let record = close_record(interrupted_apply());
    // An earlier typed close, or an earlier unresolved close (a repeated close).
    for earlier in [revalidation_failed(), record.clone()] {
        let mut history = interrupted_history();
        history.push(earlier.clone());
        assert_eq!(
            check_owner_attested_close(&record, &ids(&history), &owner()).unwrap_err(),
            OwnerAttestedCloseRefusal::ExistingTerminal
        );
        let conn = fresh_v030();
        seed(&conn, &history);
        let error = store_refuses(&conn, &record);
        assert!(error.contains("exactly one terminal"), "{error}");
        assert_eq!(terminal_count(&conn), 1);
    }
    // And an unresolved close blocks every later close, of any kind.
    let conn = fresh_v030();
    seed(&conn, &interrupted_history());
    insert(&conn, &record).unwrap();
    let error = store_refuses(&conn, &revalidation_failed());
    assert!(error.contains("exactly one terminal"), "{error}");
}

#[test]
fn a_live_window_is_refused() {
    let mut record = close_record(interrupted_apply());
    record.decided_at = DEADLINE - time::Duration::seconds(1);
    assert_eq!(
        check_owner_attested_close(&record, &ids(&interrupted_history()), &owner()).unwrap_err(),
        OwnerAttestedCloseRefusal::WindowLive
    );
    let conn = fresh_v030();
    seed(&conn, &interrupted_history());
    store_refuses(&conn, &record);
}

#[test]
fn recovery_unresolved_cannot_ride_on_an_existing_terminal_event() {
    let detail = r#"{"reason":"recovery_unresolved","replay_hash_matched":null,"rationale":null}"#;
    for event in [
        AuditEventType::ProposalRejected,
        AuditEventType::ProposalVetoed,
    ] {
        let record = hist(event, "recovery_unresolved", Some(detail));
        assert!(record.validate_event_detail().is_err());
        // With and without an opening in the store.
        for history in [pre_marker_history(), vec![submission()]] {
            let conn = fresh_v030();
            seed(&conn, &history);
            store_refuses(&conn, &record);
        }
    }
    // The decision tag is reserved too.
    let conn = fresh_v030();
    store_refuses(
        &conn,
        &hist(
            AuditEventType::ValidationVerdict,
            "recovery_unresolved",
            None,
        ),
    );
}

#[test]
fn ill_typed_attestation_fields_are_refused() {
    let valid = detail_json(&close_record(interrupted_apply()));
    for (path, value) in [
        (
            "/attestation/apply_intent_present",
            serde_json::json!("yes"),
        ),
        ("/attestation/staged_at", serde_json::json!("not a time")),
        (
            "/attestation/eligibility",
            serde_json::json!("owner_preference"),
        ),
        ("/replay_hash_matched", serde_json::json!(false)),
        ("/reason", serde_json::json!("revalidation_failed")),
    ] {
        let mut changed = valid.clone();
        *changed.pointer_mut(path).unwrap() = value;
        let record = raw_close(Some(&changed.to_string()), Some(OWNER));
        assert!(record.validate_event_detail().is_err(), "{path}");
        let conn = fresh_v030();
        seed(&conn, &interrupted_history());
        store_refuses(&conn, &record);
    }
    // Unknown attestation fields fail closed in the validator.
    let mut extra = valid.clone();
    extra["attestation"]["owner_override"] = true.into();
    assert!(raw_close(Some(&extra.to_string()), Some(OWNER))
        .validate_event_detail()
        .is_err());
}

#[test]
fn record_refusals_name_their_rule() {
    let valid = detail_json(&close_record(interrupted_apply()));
    for (path, value, rule) in [
        (
            "/attestation/proposal_id",
            serde_json::json!(OTHER_PROPOSAL),
            "R4",
        ),
        (
            "/attestation/owner_principal",
            serde_json::json!("owner:other"),
            "R3",
        ),
        (
            "/attestation/evidence_sha256",
            serde_json::json!("abc"),
            "R5",
        ),
        (
            "/attestation/apply_intent_present",
            serde_json::json!(false),
            "R6",
        ),
    ] {
        let mut changed = valid.clone();
        *changed.pointer_mut(path).unwrap() = value;
        if path.ends_with("apply_intent_present") {
            changed["attestation"]["applying_sidecar_retained"] = false.into();
        }
        let record = raw_close(Some(&changed.to_string()), Some(OWNER));
        let refusal = check_owner_attested_close(&record, &ids(&interrupted_history()), &owner())
            .unwrap_err();
        assert_eq!(refusal.rule(), rule, "{path}: {refusal}");
    }
}
