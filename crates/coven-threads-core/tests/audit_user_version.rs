//! The v0.3.0 `ward_audit` migration and rollback leave `PRAGMA user_version`
//! to the daemon (`specs/PHASE-0-DESIGN.md`): that number belongs to the whole
//! database, which holds more than this table.

use coven_threads_core::{
    WARD_AUDIT_MIGRATION_V030_SQL, WARD_AUDIT_ROLLBACK_V030_SQL,
    WARD_AUDIT_SCHEMA_STATE_CURRENT_V020, WARD_AUDIT_SCHEMA_STATE_CURRENT_V030,
    WARD_AUDIT_SCHEMA_STATE_SQL, WARD_AUDIT_SCHEMA_V020_SQL,
};
use rusqlite::Connection;

fn state_and_version(conn: &Connection) -> (String, i64) {
    (
        conn.query_row(WARD_AUDIT_SCHEMA_STATE_SQL, [], |row| row.get(0))
            .unwrap(),
        conn.pragma_query_value(None, "user_version", |row| row.get(0))
            .unwrap(),
    )
}

#[test]
fn v030_migration_and_rollback_leave_user_version_alone() {
    for version in [0, 37] {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(WARD_AUDIT_SCHEMA_V020_SQL).unwrap();
        conn.pragma_update(None, "user_version", version).unwrap();

        conn.execute_batch(WARD_AUDIT_MIGRATION_V030_SQL).unwrap();
        assert_eq!(
            state_and_version(&conn),
            (WARD_AUDIT_SCHEMA_STATE_CURRENT_V030.to_string(), version)
        );

        conn.execute_batch(WARD_AUDIT_ROLLBACK_V030_SQL).unwrap();
        assert_eq!(
            state_and_version(&conn),
            (WARD_AUDIT_SCHEMA_STATE_CURRENT_V020.to_string(), version)
        );
    }
}
