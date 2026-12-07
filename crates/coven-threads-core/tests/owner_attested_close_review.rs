//! Regressions from the independent review of the owner-attested close (#144,
//! design record §11). Each case is checked at both layers: the Rust validator
//! (`check_owner_attested_close`) and the v0.3.0 store triggers.
//!
//! - I1: `pre_marker_history` is bound to Coven's real durability marker, the
//!   committed `ward_audit` id of the submission receipt, not to timestamps.
//! - I2: contradictory histories stay integrity incidents: apply evidence
//!   without a terminal, a receipt not bound to its opening, a close not bound
//!   to its window, and duplicate, misplaced or corrupt intent rows.
//! - M1–M3: whitespace, time-shape and proposal-id case agree across layers.
//! - I3: the boundary Threads cannot enforce is characterized, not claimed.

use coven_threads_core::{
    check_owner_attested_close, AuditEventType, Channel, CommittedAuditRow, FamiliarId,
    OwnerAttestedCloseRefusal, ProposalId, SurfaceId, WardAuditRecord, WriterId,
    WARD_AUDIT_SCHEMA_SQL,
};
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use time::{macros::datetime, OffsetDateTime};
use uuid::Uuid;

const OWNER: &str = "owner:val";
const DAEMON: &str = "coven-daemon:recovery";
const PROPOSAL: &str = "00000000-0000-4000-8000-000000000001";
const FAMILIAR: &str = "00000000-0000-4000-8000-0000000000f1";
const OTHER_FAMILIAR: &str = "00000000-0000-4000-8000-0000000000f2";
const REPLAY_HASH: &str = "1111111111111111111111111111111111111111111111111111111111111111";
const EVIDENCE: &str = "2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a2a";
const STAGED: OffsetDateTime = datetime!(2026-11-01 00:00:00 UTC);
const OPENED: OffsetDateTime = datetime!(2026-11-01 00:00:01 UTC);
const DEADLINE: OffsetDateTime = datetime!(2026-11-01 01:00:00 UTC);
const INTENT_AT: OffsetDateTime = datetime!(2026-11-01 01:00:05 UTC);
const AFTER_DEADLINE: OffsetDateTime = datetime!(2026-11-02 00:00:00 UTC);

fn rfc3339(at: OffsetDateTime) -> String {
    at.format(&time::format_description::well_known::Rfc3339)
        .unwrap()
}

fn row(event_type: AuditEventType, decision: &str, detail: Option<String>) -> WardAuditRecord {
    WardAuditRecord {
        event_type,
        proposal_id: Some(ProposalId(Uuid::parse_str(PROPOSAL).unwrap())),
        familiar_id: FamiliarId(Uuid::parse_str(FAMILIAR).unwrap()),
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
        submitted_at: STAGED,
        decided_at: STAGED,
    }
}

fn submission() -> WardAuditRecord {
    row(AuditEventType::ProposalSubmitted, "staged:scheduled", None)
}

fn opening() -> WardAuditRecord {
    let detail = json!({
        "approval_path_label": "familiar_review",
        "deadline": rfc3339(DEADLINE),
        "earliest_close": rfc3339(STAGED + time::Duration::minutes(1)),
        "evidence_replay_hash_hex": REPLAY_HASH,
        "affected_regions": []
    });
    let mut opening = row(
        AuditEventType::ProposalWindowOpened,
        "window-opened",
        Some(detail.to_string()),
    );
    opening.decided_at = OPENED;
    opening
}

fn intent() -> WardAuditRecord {
    let mut intent = row(
        AuditEventType::ValidationVerdict,
        "proposal-apply-intent",
        Some(r#"{"synthetic":"applying-state"}"#.into()),
    );
    intent.submitted_at = INTENT_AT;
    intent.decided_at = INTENT_AT;
    intent
}

fn apply_audit() -> WardAuditRecord {
    row(
        AuditEventType::ApplyAudit,
        "applied",
        Some(json!({"prev_sha256": null, "bytes_written": 12}).to_string()),
    )
}

fn interrupted() -> Vec<WardAuditRecord> {
    vec![submission(), opening(), intent()]
}

fn attestation(eligibility: &str, intent: bool, sidecar: bool, marker: Value) -> Value {
    json!({
        "proposal_id": PROPOSAL,
        "owner_principal": OWNER,
        "method": "owner_command",
        "evidence_sha256": EVIDENCE,
        "opening_evidence_replay_hash": REPLAY_HASH,
        "eligibility": eligibility,
        "apply_intent_present": intent,
        "applying_sidecar_retained": sidecar,
        "staged_at": rfc3339(STAGED),
        "store_marker_audit_id": marker,
    })
}

fn close_detail(attestation: Value) -> Value {
    json!({
        "reason": "recovery_unresolved",
        "replay_hash_matched": null,
        "rationale": "owner cannot tell whether the target was written",
        "attestation": attestation,
    })
}

fn close(detail: &Value) -> WardAuditRecord {
    let mut close = row(
        AuditEventType::ProposalOutcomeUnresolved,
        "recovery_unresolved",
        Some(detail.to_string()),
    );
    close.approver = detail["attestation"]["owner_principal"]
        .as_str()
        .map(WriterId::new);
    close.decided_at = AFTER_DEADLINE;
    close
}

fn interrupted_close() -> WardAuditRecord {
    close(&close_detail(attestation(
        "interrupted_apply",
        true,
        false,
        Value::Null,
    )))
}

/// A one-field change to a row, for paired cases.
type Change = fn(&mut WardAuditRecord);

/// History rows with their committed ids, in insertion order from 1.
fn committed(history: &[WardAuditRecord]) -> Vec<CommittedAuditRow> {
    history
        .iter()
        .enumerate()
        .map(|(index, record)| CommittedAuditRow::new(index as i64 + 1, record.clone()))
        .collect()
}

fn validator(
    record: &WardAuditRecord,
    history: &[WardAuditRecord],
    owner: &str,
) -> Result<(), OwnerAttestedCloseRefusal> {
    check_owner_attested_close(record, &committed(history), &WriterId::new(owner))
}

fn insert(conn: &Connection, record: &WardAuditRecord) -> rusqlite::Result<usize> {
    insert_text(
        conn,
        record,
        &rfc3339(record.submitted_at),
        &rfc3339(record.decided_at),
    )
}

fn insert_text(
    conn: &Connection,
    record: &WardAuditRecord,
    submitted_at: &str,
    decided_at: &str,
) -> rusqlite::Result<usize> {
    conn.execute(
        "INSERT INTO ward_audit (event_type, proposal_id, familiar_id, ward_hash, decision,
             approver, detail, files_touched, channel, submitted_at, decided_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![
            record.event_type.tag(),
            record.proposal_id.map(|id| id.0.to_string()),
            record.familiar_id.0.to_string(),
            record.ward_hash,
            record.decision,
            record.approver.as_ref().map(|w| w.as_str().to_string()),
            record.detail,
            serde_json::to_string(&record.files_touched).unwrap(),
            record
                .channel
                .map(|channel| format!("{channel:?}").to_lowercase()),
            submitted_at,
            decided_at,
        ],
    )
}

/// The store's decision on `record` after seeding `history` into a fresh
/// v0.3.0 store. A history the store refuses to hold is reported as `Err`.
fn store(history: &[WardAuditRecord], record: &WardAuditRecord) -> Result<(), String> {
    let conn = Connection::open_in_memory().unwrap();
    conn.execute_batch(WARD_AUDIT_SCHEMA_SQL).unwrap();
    for seeded in history {
        insert(&conn, seeded).map_err(|error| format!("seed: {error}"))?;
    }
    insert(&conn, record)
        .map(|_| ())
        .map_err(|error| error.to_string())
}

#[track_caller]
fn both_accept(history: &[WardAuditRecord], record: &WardAuditRecord) {
    validator(record, history, OWNER).expect("validator accepts");
    store(history, record).expect("store accepts");
}

#[track_caller]
fn both_refuse(history: &[WardAuditRecord], record: &WardAuditRecord, rule: &str, what: &str) {
    let refusal = validator(record, history, OWNER).expect_err(what);
    assert_eq!(refusal.rule(), rule, "{what}: {refusal}");
    assert!(
        store(history, record).is_err(),
        "{what}: the store must refuse"
    );
}

// ---------------------------------------------------------------------------
// I1: pre-marker eligibility follows the committed submission id
// ---------------------------------------------------------------------------

#[test]
fn pre_marker_eligibility_follows_the_committed_submission_id() {
    let history = vec![submission(), opening()];
    let with_marker = |marker: Value| {
        close(&close_detail(attestation(
            "pre_marker_history",
            false,
            false,
            marker,
        )))
    };
    // Coven's marker is MAX(ward_audit.id) at first open; the receipt (id 1)
    // was committed at or before it.
    for marker in [1, 2, 99] {
        both_accept(&history, &with_marker(json!(marker)));
    }
    // A receipt committed after the marker is option A's, whatever the clock
    // said when it was staged.
    both_refuse(
        &history,
        &with_marker(json!(0)),
        "H8",
        "receipt after the marker",
    );
    for (marker, what) in [
        (Value::Null, "no marker"),
        (json!(-1), "negative marker"),
        (json!("1"), "marker as text"),
        (json!(1.5), "fractional marker"),
    ] {
        let record = with_marker(marker);
        assert!(validator(&record, &history, OWNER).is_err(), "{what}");
        assert!(store(&history, &record).is_err(), "{what}: store");
    }
}

#[test]
fn interrupted_apply_does_not_need_a_marker() {
    both_accept(&interrupted(), &interrupted_close());
    let with_marker = close(&close_detail(attestation(
        "interrupted_apply",
        true,
        false,
        json!(0),
    )));
    both_accept(&interrupted(), &with_marker);
}

/// Review 2 (m4): a marker, when present, is a non-negative audit id under
/// either eligibility. The store refused a negative marker for
/// `interrupted_apply` while the validator accepted it.
#[test]
fn a_negative_marker_is_refused_under_either_eligibility() {
    let negative = close(&close_detail(attestation(
        "interrupted_apply",
        true,
        false,
        json!(-1),
    )));
    both_refuse(
        &interrupted(),
        &negative,
        "R6",
        "negative marker, interrupted_apply",
    );
}

// ---------------------------------------------------------------------------
// I2: contradictory histories stay integrity incidents
// ---------------------------------------------------------------------------

#[test]
fn apply_evidence_without_a_terminal_is_an_integrity_incident() {
    let mut history = interrupted();
    history.push(apply_audit());
    both_refuse(
        &history,
        &interrupted_close(),
        "H2",
        "apply_audit without terminal",
    );
}

#[test]
fn the_submission_receipt_must_bind_to_its_opening() {
    let reordered = vec![opening(), submission(), intent()];
    both_refuse(
        &reordered,
        &interrupted_close(),
        "H5",
        "receipt after the opening",
    );

    let variants: [(&str, Change); 5] = [
        ("familiar", |r| {
            r.familiar_id = FamiliarId(Uuid::parse_str(OTHER_FAMILIAR).unwrap())
        }),
        ("ward hash", |r| r.ward_hash = vec![0xbb; 32]),
        ("files", |r| {
            r.files_touched = vec![SurfaceId::new("SOUL.md")]
        }),
        ("channel", |r| r.channel = Some(Channel::Forced)),
        ("opening receipt time", |r| {
            r.submitted_at = STAGED + time::Duration::seconds(1)
        }),
    ];
    for (what, change) in variants {
        let mut history = interrupted();
        // Change the opening, so the receipt and the attestation still agree.
        change(&mut history[1]);
        let mut record = interrupted_close();
        // Keep the close bound to the changed opening where the field is shared.
        record.familiar_id = history[1].familiar_id;
        record.ward_hash = history[1].ward_hash.clone();
        record.files_touched = history[1].files_touched.clone();
        record.channel = history[1].channel;
        history[2].familiar_id = history[1].familiar_id;
        history[2].files_touched = history[1].files_touched.clone();
        history[2].channel = history[1].channel;
        history[2].ward_hash = history[1].ward_hash.clone();
        both_refuse(&history, &record, "H5", what);
    }
}

#[test]
fn the_close_must_bind_to_its_window() {
    let variants: [(&str, Change); 4] = [
        ("familiar", |r| {
            r.familiar_id = FamiliarId(Uuid::parse_str(OTHER_FAMILIAR).unwrap())
        }),
        ("ward hash", |r| r.ward_hash = vec![0xbb; 32]),
        ("files", |r| {
            r.files_touched = vec![SurfaceId::new("SOUL.md")]
        }),
        ("channel", |r| r.channel = Some(Channel::Forced)),
    ];
    for (what, change) in variants {
        let mut record = interrupted_close();
        change(&mut record);
        both_refuse(&interrupted(), &record, "H3", what);
    }
}

#[test]
fn intent_rows_must_be_single_bound_and_well_formed() {
    let mut duplicate = interrupted();
    duplicate.push(intent());
    both_refuse(
        &duplicate,
        &interrupted_close(),
        "H6",
        "duplicate intent rows",
    );

    let mut before_opening = interrupted();
    before_opening.swap(1, 2);
    both_refuse(
        &before_opening,
        &interrupted_close(),
        "H6",
        "intent before opening",
    );

    let mut other_event = interrupted();
    other_event[2].event_type = AuditEventType::CompactionLedger;
    both_refuse(
        &other_event,
        &interrupted_close(),
        "H6",
        "intent on another event type",
    );

    for (what, detail) in [
        ("no detail", None),
        ("detail not JSON", Some("{not json".to_string())),
        ("detail not an object", Some("[1]".to_string())),
    ] {
        let mut history = interrupted();
        history[2].detail = detail;
        both_refuse(&history, &interrupted_close(), "H6", what);
    }

    let mut other_familiar = interrupted();
    other_familiar[2].familiar_id = FamiliarId(Uuid::parse_str(OTHER_FAMILIAR).unwrap());
    both_refuse(
        &other_familiar,
        &interrupted_close(),
        "H6",
        "intent for another familiar",
    );
}

// ---------------------------------------------------------------------------
// M1–M3: the layers agree on whitespace, time shape and id case
// ---------------------------------------------------------------------------

#[test]
fn whitespace_only_owner_and_rationale_are_refused_by_both_layers() {
    for blank in ["\t", "\n", " \t\r\n", "\u{0c}"] {
        let mut detail = close_detail(attestation("interrupted_apply", true, false, Value::Null));
        detail["attestation"]["owner_principal"] = blank.into();
        let record = close(&detail);
        assert!(
            validator(&record, &interrupted(), blank).is_err(),
            "owner {blank:?}"
        );
        assert!(
            store(&interrupted(), &record).is_err(),
            "store owner {blank:?}"
        );

        let mut detail = close_detail(attestation("interrupted_apply", true, false, Value::Null));
        detail["rationale"] = blank.into();
        let record = close(&detail);
        assert!(
            validator(&record, &interrupted(), OWNER).is_err(),
            "rationale {blank:?}"
        );
        assert!(
            store(&interrupted(), &record).is_err(),
            "store rationale {blank:?}"
        );
    }
}

#[test]
fn the_store_refuses_times_the_validator_cannot_parse() {
    for staged in [
        "2026-11-01",
        "2026-11-01 00:00:00",
        "2461345.5",
        "2026-11-01T00:00:00.0000001Z",
    ] {
        let mut detail = close_detail(attestation("interrupted_apply", true, false, Value::Null));
        detail["attestation"]["staged_at"] = staged.into();
        let record = close(&detail);
        assert!(
            store(&interrupted(), &record).is_err(),
            "store accepted staged_at {staged:?}"
        );
    }
    let conn = Connection::open_in_memory().unwrap();
    conn.execute_batch(WARD_AUDIT_SCHEMA_SQL).unwrap();
    for seeded in interrupted() {
        insert(&conn, &seeded).unwrap();
    }
    let record = interrupted_close();
    for decided in ["2461346.5", "2026-11-02 00:00:00"] {
        assert!(
            insert_text(&conn, &record, decided, decided).is_err(),
            "store accepted decided_at {decided:?}"
        );
    }
}

#[test]
fn a_differently_cased_proposal_id_cannot_add_a_second_terminal() {
    // A UUID with hex letters, so its upper-case spelling differs.
    const LETTERED: &str = "abcdef00-0000-4000-8000-00000000000a";
    let lettered = |mut record: WardAuditRecord| {
        record.proposal_id = Some(ProposalId(Uuid::parse_str(LETTERED).unwrap()));
        record
    };
    let mut detail = close_detail(attestation("interrupted_apply", true, false, Value::Null));
    detail["attestation"]["proposal_id"] = LETTERED.into();
    let owner_close = lettered(close(&detail));
    let rejected =
        r#"{"reason":"revalidation_failed","replay_hash_matched":false,"rationale":null}"#;
    for upper_first in [true, false] {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(WARD_AUDIT_SCHEMA_SQL).unwrap();
        for seeded in interrupted() {
            insert(&conn, &lettered(seeded)).unwrap();
        }
        let upper_terminal = || {
            conn.execute(
                "INSERT INTO ward_audit (event_type, proposal_id, familiar_id, ward_hash, decision,
                     detail, files_touched, channel, submitted_at, decided_at)
                 VALUES ('proposal_rejected', ?1, ?2, ?3, 'revalidation_failed', ?4,
                     '[\"TOOLS.md\"]', 'mutation', ?5, ?5)",
                params![
                    LETTERED.to_uppercase(),
                    FAMILIAR,
                    vec![0xaa_u8; 32],
                    rejected,
                    rfc3339(AFTER_DEADLINE)
                ],
            )
        };
        let (first, second) = if upper_first {
            (upper_terminal(), insert(&conn, &owner_close))
        } else {
            (insert(&conn, &owner_close), upper_terminal())
        };
        first.expect("the first terminal is accepted");
        let error = second.expect_err("a second terminal under the other spelling");
        assert!(
            error.to_string().contains("terminal")
                || error.to_string().contains("recovery_unresolved"),
            "upper_first={upper_first}: refused for the wrong reason: {error}"
        );
    }
}

// ---------------------------------------------------------------------------
// I3: the boundary Threads cannot enforce
// ---------------------------------------------------------------------------

/// A daemon that fabricates owner inputs (labels its own attestation
/// `owner_command` and names itself) produces a well-formed record. Threads
/// refuses it only when the caller passes the authenticated owner; the store
/// cannot tell. "Never automatic" is therefore Coven's guarantee: an
/// owner-only command that passes the authenticated owner to
/// `check_owner_attested_close` and is never called by recovery.
#[test]
fn threads_cannot_tell_a_self_attesting_daemon_from_the_owner() {
    let mut detail = close_detail(attestation("interrupted_apply", true, false, Value::Null));
    detail["attestation"]["owner_principal"] = DAEMON.into();
    let forged = close(&detail);
    forged
        .validate_event_detail()
        .expect("shape alone is valid");
    store(&interrupted(), &forged).expect("the store cannot authenticate");
    let refusal = validator(&forged, &interrupted(), OWNER).unwrap_err();
    assert_eq!(refusal.rule(), "H7");
    // The same check passes if the caller supplies the daemon as the owner.
    validator(&forged, &interrupted(), DAEMON).expect("caller-supplied identity");
}
