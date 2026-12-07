//! Threads adapter for the engine comparison in `comparison/` (#144).
//!
//! It reads `{"cases":[{"id", "input"}]}` on stdin and evaluates every case
//! twice, with no shared state:
//!
//! - **validator**: the public `check_owner_attested_close` (rules R1–R6 and
//!   H1–H7) over the supplied history snapshot;
//! - **store**: a fresh in-memory SQLite store initialized with
//!   `WARD_AUDIT_SCHEMA_SQL` (v0.3.0). The adapter inserts the history rows and
//!   then the candidate close. The store's triggers decide.
//!
//! Adapter work, as opposed to engine work:
//!
//! - it maps the shared input into a `ward_audit` row. The approver is the
//!   request principal, and `decided_at` is the supplied trusted time;
//! - it treats `familiar_owner` as the authenticated owner. That is a fixture
//!   assumption, because Threads does not authenticate.
//!
//! The adapter does not authenticate, aggregate history, check uniqueness or
//! implement a rule. This is comparison tooling, not a production component.

use std::io::Read;

use coven_threads_core::{
    check_owner_attested_close, AuditEventType, CommittedAuditRow, FamiliarId, ProposalId,
    SurfaceId, WardAuditRecord, WriterId, WARD_AUDIT_SCHEMA_SQL,
};
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use time::{format_description::well_known::Rfc3339, OffsetDateTime};

fn main() {
    let mut text = String::new();
    std::io::stdin()
        .read_to_string(&mut text)
        .expect("read stdin");
    let batch: Value = serde_json::from_str(&text).expect("stdin is JSON");
    let results: Vec<Value> = batch["cases"]
        .as_array()
        .expect("cases array")
        .iter()
        .map(|case| {
            let input = &case["input"];
            json!({
                "id": case["id"],
                "validator": validator(input),
                "store": store(input),
            })
        })
        .collect();
    println!(
        "{}",
        json!({
            "engine": "coven-threads-core",
            "version": env!("CARGO_PKG_VERSION"),
            "results": results,
        })
    );
}

fn text<'a>(value: &'a Value, what: &str) -> Result<&'a str, String> {
    value
        .as_str()
        .ok_or_else(|| format!("{what} is not a string"))
}

fn time_at(value: &Value, what: &str) -> Result<OffsetDateTime, String> {
    OffsetDateTime::parse(text(value, what)?, &Rfc3339)
        .map_err(|error| format!("{what} is not RFC 3339: {error}"))
}

fn proposal(value: &Value) -> Result<ProposalId, String> {
    serde_json::from_value(value.clone()).map_err(|error| format!("proposal_id: {error}"))
}

fn familiar(value: &Value) -> Result<FamiliarId, String> {
    serde_json::from_value(value.clone()).map_err(|error| format!("familiar_id: {error}"))
}

fn detail_text(input: &Value) -> String {
    json!({
        "reason": "recovery_unresolved",
        "replay_hash_matched": null,
        "rationale": input["rationale"],
        "attestation": input["attestation"],
    })
    .to_string()
}

fn history_row(row: &Value, familiar_id: FamiliarId) -> Result<WardAuditRecord, String> {
    Ok(WardAuditRecord {
        event_type: serde_json::from_value::<AuditEventType>(row["event_type"].clone())
            .map_err(|error| format!("history event_type: {error}"))?,
        proposal_id: Some(proposal(&row["proposal_id"])?),
        familiar_id,
        ward_version: None,
        ward_hash: vec![0xaa; 32],
        tier: None,
        decision: text(&row["decision"], "history decision")?.to_string(),
        approver: row["approver"].as_str().map(WriterId::new),
        diff_hash: None,
        detail: (!row["detail"].is_null()).then(|| row["detail"].to_string()),
        files_touched: vec![],
        channel: None,
        thread_id: None,
        submitted_at: time_at(&row["submitted_at"], "history submitted_at")?,
        decided_at: time_at(&row["decided_at"], "history decided_at")?,
    })
}

fn validator(input: &Value) -> Value {
    let outcome = (|| -> Result<(), (String, String)> {
        let adapter = |why: String| ("adapter".to_string(), why);
        let familiar_id = familiar(&input["resource"]["familiar_id"]).map_err(adapter)?;
        let decided_at = time_at(&input["trusted_now"], "trusted_now").map_err(adapter)?;
        let record = WardAuditRecord {
            event_type: AuditEventType::ProposalOutcomeUnresolved,
            proposal_id: Some(proposal(&input["resource"]["proposal_id"]).map_err(adapter)?),
            familiar_id,
            ward_version: None,
            ward_hash: vec![0xaa; 32],
            tier: None,
            decision: "recovery_unresolved".into(),
            approver: input["principal"].as_str().map(WriterId::new),
            diff_hash: None,
            detail: Some(detail_text(input)),
            files_touched: vec![SurfaceId::new("TOOLS.md")],
            channel: None,
            thread_id: None,
            submitted_at: decided_at,
            decided_at,
        };
        let history = input["history"]
            .as_array()
            .ok_or_else(|| adapter("history is not an array".into()))?
            .iter()
            .enumerate()
            // Ids follow insertion order from 1, exactly as the store path
            // commits the same rows into a fresh store.
            .map(|(index, row)| {
                history_row(row, familiar_id)
                    .map(|record| CommittedAuditRow::new(index as i64 + 1, record))
            })
            .collect::<Result<Vec<_>, _>>()
            .map_err(adapter)?;
        let owner =
            WriterId::new(text(&input["familiar_owner"], "familiar_owner").map_err(adapter)?);
        check_owner_attested_close(&record, &history, &owner)
            .map_err(|refusal| (refusal.rule().to_string(), refusal.to_string()))
    })();
    match outcome {
        Ok(()) => json!({"decision": "permit", "rule": null, "diagnostic": null}),
        Err((rule, diagnostic)) => {
            json!({"decision": "deny", "rule": rule, "diagnostic": diagnostic})
        }
    }
}

fn store(input: &Value) -> Value {
    let refuse = |stage: &str, diagnostic: String| json!({"decision": "deny", "stage": stage, "diagnostic": diagnostic, "terminals": null});
    let conn = Connection::open_in_memory().expect("in-memory store");
    if let Err(error) = conn.execute_batch(WARD_AUDIT_SCHEMA_SQL) {
        return refuse("schema", error.to_string());
    }
    // Mutation testing only (comparison/threads/mutate.mjs): remove named
    // store rules from this disposable store after initialization.
    if let Ok(names) = std::env::var("COMPARISON_STORE_DROP_TRIGGERS") {
        for name in names.split(',').filter(|name| !name.is_empty()) {
            assert!(name.bytes().all(|b| b == b'_' || b.is_ascii_lowercase()));
            conn.execute_batch(&format!("DROP TRIGGER main.{name}"))
                .expect("drop mutated trigger");
        }
    }
    let familiar_id = input["resource"]["familiar_id"].as_str().unwrap_or("");
    let insert = |row: &Value| -> rusqlite::Result<usize> {
        let opt = |value: &Value| value.as_str().map(str::to_string);
        let detail = (!row["detail"].is_null()).then(|| match &row["detail"] {
            Value::String(raw) => raw.clone(),
            other => other.to_string(),
        });
        conn.execute(
            "INSERT INTO ward_audit (event_type, proposal_id, familiar_id, ward_hash, decision,
                 approver, detail, files_touched, submitted_at, decided_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, '[]', ?8, ?9)",
            params![
                opt(&row["event_type"]),
                opt(&row["proposal_id"]),
                familiar_id,
                vec![0xaa_u8; 32],
                opt(&row["decision"]),
                opt(&row["approver"]),
                detail,
                opt(&row["submitted_at"]),
                opt(&row["decided_at"]),
            ],
        )
    };
    for row in input["history"].as_array().into_iter().flatten() {
        if let Err(error) = insert(row) {
            return refuse("seed", error.to_string());
        }
    }
    let candidate = json!({
        "event_type": "proposal_outcome_unresolved",
        "proposal_id": input["resource"]["proposal_id"],
        "decision": "recovery_unresolved",
        "approver": input["principal"],
        "detail": detail_text(input),
        "submitted_at": input["trusted_now"],
        "decided_at": input["trusted_now"],
    });
    let result = insert(&candidate);
    let terminals: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM ward_audit WHERE proposal_id = ?1 AND event_type IN
               ('proposal_approved','proposal_rejected','proposal_vetoed','proposal_outcome_unresolved')",
            [input["resource"]["proposal_id"].as_str().unwrap_or("")],
            |row| row.get(0),
        )
        .unwrap_or(-1);
    match result {
        Ok(_) => {
            json!({"decision": "permit", "stage": "insert", "diagnostic": null, "terminals": terminals})
        }
        Err(error) => {
            json!({"decision": "deny", "stage": "insert", "diagnostic": error.to_string(), "terminals": terminals})
        }
    }
}
