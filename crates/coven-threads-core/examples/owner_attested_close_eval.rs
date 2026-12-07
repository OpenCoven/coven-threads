//! Threads adapter for the engine comparison in `comparison/` (#144).
//!
//! It reads `{"cases":[{"id", "input"}]}` on stdin and evaluates every case
//! twice, with no shared state:
//!
//! - **validator**: the public `check_owner_attested_close` (rules R1–R6 and
//!   H1–H8) over the supplied history snapshot;
//! - **store**: a fresh in-memory SQLite store initialized with
//!   `WARD_AUDIT_SCHEMA_SQL` (v0.3.0). The adapter inserts the history rows and
//!   then the candidate close. The store's triggers decide.
//!
//! Adapter work, as opposed to engine work:
//!
//! - it maps the shared input into `ward_audit` rows. The close row's
//!   approver is the request principal, its `decided_at` the supplied
//!   trusted time, and its familiar, ward hash, surfaces and channel come
//!   from the request's resource. History rows keep their own fields and
//!   their committed `id`. The store path commits them in the same order and
//!   checks that the ids agree;
//! - it stores rows as Coven does: hex-decoded hash, JSON surface-array text,
//!   lower-case channel text;
//! - it treats `familiar_owner` as the authenticated owner. That is a fixture
//!   assumption, because Threads does not authenticate.
//!
//! The adapter does not authenticate, aggregate history, check uniqueness or
//! implement a rule. This is comparison tooling, not a production component.

use std::io::Read;

use coven_threads_core::{
    check_owner_attested_close, AuditEventType, Channel, CommittedAuditRow, FamiliarId, ProposalId,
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

fn hex_bytes(value: &Value, what: &str) -> Result<Vec<u8>, String> {
    let text = text(value, what)?;
    if text.len() % 2 != 0 || !text.is_ascii() {
        return Err(format!("{what} is not hex"));
    }
    (0..text.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&text[i..i + 2], 16).map_err(|_| format!("{what} is not hex")))
        .collect()
}

fn surfaces(value: &Value) -> Result<Vec<SurfaceId>, String> {
    value
        .as_array()
        .ok_or("files_touched is not an array")?
        .iter()
        .map(|surface| text(surface, "files_touched entry").map(SurfaceId::new))
        .collect()
}

/// Coven stores the channel as its lower-case variant name.
fn channel(value: &Value) -> Result<Option<Channel>, String> {
    if value.is_null() {
        return Ok(None);
    }
    let name = text(value, "channel")?;
    let mut tag = name.to_string();
    if let Some(first) = tag.get_mut(..1) {
        first.make_ascii_uppercase();
    }
    serde_json::from_value(Value::String(tag))
        .map(Some)
        .map_err(|_| format!("channel {name:?} is unknown"))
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

fn history_row(row: &Value) -> Result<CommittedAuditRow, String> {
    let id = row["id"].as_i64().ok_or("history id is not an integer")?;
    let record = WardAuditRecord {
        event_type: serde_json::from_value::<AuditEventType>(row["event_type"].clone())
            .map_err(|error| format!("history event_type: {error}"))?,
        proposal_id: Some(proposal(&row["proposal_id"])?),
        familiar_id: familiar(&row["familiar_id"])?,
        ward_version: None,
        ward_hash: hex_bytes(&row["ward_hash"], "history ward_hash")?,
        tier: None,
        decision: text(&row["decision"], "history decision")?.to_string(),
        approver: row["approver"].as_str().map(WriterId::new),
        diff_hash: None,
        detail: (!row["detail"].is_null()).then(|| row["detail"].to_string()),
        files_touched: surfaces(&row["files_touched"])?,
        channel: channel(&row["channel"])?,
        thread_id: None,
        submitted_at: time_at(&row["submitted_at"], "history submitted_at")?,
        decided_at: time_at(&row["decided_at"], "history decided_at")?,
    };
    Ok(CommittedAuditRow::new(id, record))
}

fn validator(input: &Value) -> Value {
    let outcome = (|| -> Result<(), (String, String)> {
        let adapter = |why: String| ("adapter".to_string(), why);
        let resource = &input["resource"];
        let decided_at = time_at(&input["trusted_now"], "trusted_now").map_err(adapter)?;
        let record = WardAuditRecord {
            event_type: AuditEventType::ProposalOutcomeUnresolved,
            proposal_id: Some(proposal(&resource["proposal_id"]).map_err(adapter)?),
            familiar_id: familiar(&resource["familiar_id"]).map_err(adapter)?,
            ward_version: None,
            ward_hash: hex_bytes(&resource["ward_hash"], "resource ward_hash").map_err(adapter)?,
            tier: None,
            decision: "recovery_unresolved".into(),
            approver: input["principal"].as_str().map(WriterId::new),
            diff_hash: None,
            detail: Some(detail_text(input)),
            files_touched: surfaces(&resource["files_touched"]).map_err(adapter)?,
            channel: channel(&resource["channel"]).map_err(adapter)?,
            thread_id: None,
            submitted_at: decided_at,
            decided_at,
        };
        let history = input["history"]
            .as_array()
            .ok_or_else(|| adapter("history is not an array".into()))?
            .iter()
            .map(history_row)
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
    let insert = |row: &Value| -> rusqlite::Result<i64> {
        let opt = |value: &Value| value.as_str().map(str::to_string);
        let detail = (!row["detail"].is_null()).then(|| match &row["detail"] {
            Value::String(raw) => raw.clone(),
            other => other.to_string(),
        });
        // An unparseable hash is stored as empty bytes; the binding rules then
        // refuse it in the store as in the validator.
        let ward_hash = hex_bytes(&row["ward_hash"], "ward_hash").unwrap_or_default();
        conn.execute(
            "INSERT INTO ward_audit (event_type, proposal_id, familiar_id, ward_hash, decision,
                 approver, detail, files_touched, channel, submitted_at, decided_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                opt(&row["event_type"]),
                opt(&row["proposal_id"]),
                opt(&row["familiar_id"]),
                ward_hash,
                opt(&row["decision"]),
                opt(&row["approver"]),
                detail,
                row["files_touched"].to_string(),
                opt(&row["channel"]),
                opt(&row["submitted_at"]),
                opt(&row["decided_at"]),
            ],
        )?;
        Ok(conn.last_insert_rowid())
    };
    for row in input["history"].as_array().into_iter().flatten() {
        match insert(row) {
            Ok(id) if Some(id) == row["id"].as_i64() => {}
            Ok(id) => {
                return refuse(
                    "seed",
                    format!(
                        "adapter: committed id {id} differs from the fixture id {}",
                        row["id"]
                    ),
                )
            }
            Err(error) => return refuse("seed", error.to_string()),
        }
    }
    let resource = &input["resource"];
    let candidate = json!({
        "event_type": "proposal_outcome_unresolved",
        "proposal_id": resource["proposal_id"],
        "familiar_id": resource["familiar_id"],
        "ward_hash": resource["ward_hash"],
        "files_touched": resource["files_touched"],
        "channel": resource["channel"],
        "decision": "recovery_unresolved",
        "approver": input["principal"],
        "detail": detail_text(input),
        "submitted_at": input["trusted_now"],
        "decided_at": input["trusted_now"],
    });
    let result = insert(&candidate);
    let terminals: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM ward_audit WHERE lower(proposal_id) = lower(?1) AND event_type IN
               ('proposal_approved','proposal_rejected','proposal_vetoed','proposal_outcome_unresolved')",
            [resource["proposal_id"].as_str().unwrap_or("")],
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
