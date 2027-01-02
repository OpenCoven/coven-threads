# Changelog

All notable changes to `coven-threads-core` are documented here.

## [0.4.0] — 2027-01-02 (#174)

Compatibility note: callers compile unchanged, but `apply_lifecycle_event` and
`verify_lifecycle_chain` now refuse chains they used to accept. That is why
this is `0.4.0` and not a `0.3.x` patch release: a `^0.3` requirement does not
accept it, so a consumer moves deliberately. The `ward_audit` contract stays
`current_v030`, and there is no migration.

### Changed

- Automation-authority profile errata 3 to 5 (#174), with the wire version
  still `1.0.0`. Callers compile unchanged, but three results
  differ:
  - a `degrade_to_proposal` or `reject` decision lists no
    `granted_capabilities`. The digest of an affected decision changes, so
    `verify_decision_bundle` refuses one signed earlier, including one that a
    caller stored and checks again. Neither kind could be dispatched or
    consumed;
  - a revocation in phase `completed` or `not_applicable` accepts one
    disposition each, and refuses the rest with
    `revocation_disposition_invalid`;
  - a rejection or expiry from `requested` must name the run of its request.
    `apply_lifecycle_event` and `verify_lifecycle_chain` take no request, so
    they now always refuse it with `lifecycle_request_missing`; a caller that
    replays such a chain must use the new functions below. `verify_dispatch`
    supplies the request itself. The run that an expiry names after a recurring
    approval is still not verified, nor, outside `verify_dispatch`, whether a
    single-use approval names its request's run.

### Added

- `apply_lifecycle_event_for_request` and `verify_lifecycle_chain_for_request`,
  which take the request the chain concerns and check that every event binds
  it, and the error codes
  `lifecycle_request_missing` and `lifecycle_request_mismatch`.

## [0.3.0] — 2026-12-12 (#144)

Compatibility note: this release adds `WindowCloseReason::RecoveryUnresolved`
and `AuditEventType::ProposalOutcomeUnresolved`. Both enums are public and
exhaustive, so downstream `match` arms break, and the `ward_audit` contract
moves to `current_v030`. A `^0.2` requirement does not accept this release.

### Added

- The owner-attested `recovery_unresolved` close, from Val's 2026-11-30
  decision 4.2 (option B). It closes a veto window whose outcome cannot be
  determined: an interrupted apply, or a history staged before the Coven #1305
  store marker. It rides on its own terminal event, `proposal_outcome_unresolved`,
  and means "may have been written" (`CloseWriteOutcome::MayHaveBeenWritten`).
  It is neither `applied` nor a rejection. The new public items are
  `OwnerAttestation`, `OwnerAttestedCloseAuditDetail`, `UnresolvedEligibility`,
  `AttestationMethod`, `WardAuditRecord::for_owner_attested_close`,
  `check_owner_attested_close`, `OwnerAttestedCloseRefusal`,
  `WindowCloseReason::write_outcome`, `WindowCloseReason::terminal_event`,
  `CommittedAuditRow` (a history row with its committed id; history rules
  compare commit order) and `APPLY_INTENT_DECISION_TAG`. Pre-marker
  eligibility is attested as `OwnerAttestation::store_marker_audit_id`, the
  marker's audit id. Rules R1–R6 and H1–H8 are in
  `docs/reviews/2026-12-06-owner-attested-close.md`. "Never automatic" is
  Coven's guarantee: Threads cannot authenticate the owner.
- `ward_audit` schema `current_v030`:
  - the `event_type` CHECK gains `proposal_outcome_unresolved`;
  - the single-terminal trigger counts it as a terminal;
  - a new `ward_audit_require_owner_attested_close_insert` trigger enforces
    every rule except H7 in the store (the existing-terminal half of H2 stays
    in the single-terminal trigger);
  - the v0.3.0 single-terminal and owner triggers compare proposal ids
    case-insensitively;
  - `WARD_AUDIT_SCHEMA_SQL` now initializes `current_v030`;
  - `WARD_AUDIT_MIGRATION_V030_SQL` migrates exact `current_v020`;
  - `WARD_AUDIT_ROLLBACK_V030_SQL` returns to `current_v020`. It refuses while
    any `proposal_outcome_unresolved` row exists.
- `WARD_AUDIT_SCHEMA_V020_SQL` keeps the previous initializer, for fixtures
  and as the rollback target, and `WARD_AUDIT_SCHEMA_STATE_CURRENT_V030` is the
  new state tag. `current_v020` and `legacy_v013` remain detected.
- The `owner_attested_close_eval` example is the Threads adapter for the engine
  comparison in `comparison/`, which is not a production dependency.

## [0.2.0] — unreleased

Compatibility note: `AuditEventType::ApplyAudit` and `WardAuditRecord::detail`
expand public exhaustive APIs. Downstream `match` arms and struct literals can
break under Cargo `^0.1`, so this ships on the `0.2.x` line rather than as a
`0.1.x` patch release.

### Added

- Automation-authority v1 now includes a conformance vector requiring refusal of consumption on an empty lifecycle chain.

- `automation_authority`: a Rust port of the profile's reference validator for
  the trusted daemon. It covers:
  - strict I-JSON parsing;
  - canonical digests;
  - keyring validation;
  - Ed25519 artifact verification through a caller-supplied `SignatureVerifier`, and signing through `ArtifactSigner`. `sign_artifact` refuses an empty signer key id with `integrity_signer_required`, as the reference's `signArtifact` does, instead of filing a real signature under `""`; the variant joins the `#[non_exhaustive]` `ErrorCode`, so existing `match` arms keep compiling, and the approved profile spec's §11 names the producer-side refusal (`coven-threads#99`). The helper reads the key id once and reuses the guarded value in the artifact (`coven-threads#104`);
  - request validation and adoption;
  - `evaluate_authorization`;
  - decision validation, bundle verification and consumption;
  - consumption-snapshot and approval validation;
  - the approval lifecycle (`apply_lifecycle_event`, `verify_lifecycle_chain`);
  - final dispatch verification (`verify_dispatch`);
  - proposal validation and evidence-read authorization.

  It matches `validator.mjs` on all 132 conformance vectors and on about
  126,000 differential mutants, which run in the agent gate. Every case
  crosses to the port as serialized text through `strict_parse_json`, and the
  reference parses the same text, so the parsers are compared on the same
  bytes (`coven-threads#92`): each vector body is also rewritten at every
  depth with duplicate, escaped and escaped-duplicate keys, reordered
  members, integers spelled with a fraction or exponent, numbers at and
  beyond the safe bound, non-finite numbers, escaped strings, lone
  surrogates and escaped surrogate pairs. A rewrite that spells the same
  document must get the plain text's exact answer from both validators, and
  the canonical parsed document is the `strict_parse` result. `ring` is a
  dev-dependency only; dev builds optimize it and `sha2` so the differential
  stays within a few minutes.
- Automation Authority Profile v1 (`coven-threads#29`):
  - closed schemas and a Node-core validator for request, decision, approval,
    append-only lifecycle, proposal-only, evidence-read, R0–R4,
    capability/scope, replay, privacy, and final-dispatch contracts;
  - domain-separated SHA-256 canonical digests and Ed25519 authentication;
  - an exact manifest with 132 vectors covering all 18 issue categories plus
    duplicate-key, non-I-JSON, broad-scope, risk-lowering, replay,
    protected-owner/auditor roles, authenticated lifecycle heads, recurring
    approval usage, runtime binding, evidence-read validity, and
    semantic-forgery, pinned-policy, runtime-exactness, evidence-metadata, and
    impossible-calendar timestamp, identity-keyring, and self-only generic
    evidence-scope and evidence-role-substitution mutations;
  - errata 1 and 2 to `validator.mjs`, with the wire version still `1.0.0`:
    a consume is accepted only from `approved`, so a revoked, expired or
    rejected recurring approval can no longer return to `approved`; and an
    evidence sensitivity must be one of the four names, so `["internal"]` is
    no longer read as `internal`. The Rust port follows both.
- `AuditEventType::ApplyAudit` variant + `"apply_audit"` tag in `WARD_AUDIT_SCHEMA_SQL`'s CHECK constraint (coven-threads#5).
  - Enables the coven daemon to persist Gate-4 Tier-2 applied-write records into `ward.audit` (downstream: coven#414).
- `WardAuditRecord::detail` field — nullable JSON column for event-type-specific payload.
  - For `ApplyAudit` events: `{"prev_sha256":"<hex>","bytes_written":N}`.
- `WardAuditRecord::for_apply(...)` constructor — builds the audit row for a Gate-4 applied write.
- `WardAuditRecord::apply_prev_sha256_hex()` / `apply_bytes_written()` — decode helpers for `ApplyAudit` detail.
- `APPLY_AUDIT_DETAIL_KEY_PREV` / `APPLY_AUDIT_DETAIL_KEY_BYTES` — stable JSON key constants.
- Phase 5 approval semantics (spec: `specs/PHASE-5-APPROVAL-SEMANTICS.md`):
  - **Approval paths** — the typed promotion ceremony for a proposal: auto / familiar-review / human / human-with-rationale.
  - **Veto windows** — delayed-apply with a minimum-visible duration; proposals stay pending-visible until the window closes.
  - **Semantic surface regions** — daemon-replayable semantic regions extracted from diffs.
  - **Evidence replay hash** — the Gate-4 commitment revalidated at the veto-window deadline.
  - **Wire envelope** — validated daemon-to-client label round-trip.
- Deterministic compilation of the retired Ward identity declarations for name, person, pronouns, purpose, and Coven membership.
- RFC-0001 provenance events with persistence-level required-detail constraints.
- `WARD_AUDIT_SCHEMA_STATE_SQL` plus stable state tags (`missing`,
  `legacy_v013`, `current_v020`, `unknown`) — reusable table-local schema
  fingerprint contract for daemon callers, using exact stored
  `main.sqlite_master.sql` fingerprints for the durable `main.ward_audit`
  table, explicit main indexes, and append-only main triggers, plus ordered
  durable column metadata discovered through schema-qualified PRAGMAs.
  Across all durable states, the reserved main-schema `ward_audit` /
  `ward_audit_*` namespace is whitelisted to exactly `main.ward_audit`, its two
  explicit indexes, its two append-only triggers, and all four Phase-5
  authority triggers attached to `main.ward_audit`; every other reserved main
  object (including `ward_audit_new`, views, backup/shadow tables, or
  reserved-name indexes/triggers attached elsewhere) fail-closes as `unknown`.
  `missing` means `main.ward_audit` is absent, no unexpected durable reserved
  object exists, **and** no temp shadow/reserved temp object exists; any
  temp-schema table/view/index/trigger named `ward_audit` or `ward_audit_*`
  also fail-closes as `unknown`. The controlled fresh/repaired-migration
  v0.2.0 table SQL variants and the exact comment-free quoted variant emitted
  by the daemon-pinned predecessor preserve the Phase-5 proposal-window and
  memory-admission CHECK clauses, so exact deployed stores remain current.
  Those variants and the shipped v0.1.3 table SQL are the only accepted shapes;
  no whitespace-destroying normalization is applied.
- `WARD_AUDIT_SCHEMA_SQL` — atomic, self-guarding schema initialization for the
  exact `current_v020` fingerprint. It now begins with `BEGIN IMMEDIATE`, so
  the main-database write reservation is acquired before any guard read or
  classification. That makes concurrent initializers serialize cleanly: the
  second caller waits, re-runs the guard against the winner's committed schema,
  and idempotently sees exact `current_v020` instead of racing into
  `sqlite_master` lock errors. The SQL still permits only `missing` or exact
  `current_v020` before any mutation, uses idempotent `IF NOT EXISTS` DDL for
  daemon compatibility, targets durable schema objects in `main` wherever
  SQLite syntax permits, then requires exact `current_v020` before `COMMIT`.
  Exact `legacy_v013`, every drifted `unknown` shape, any unexpected durable
  reserved object, and any temp shadow/reserved temp object fail closed;
  callers must `ROLLBACK` after any init error.
- `WARD_AUDIT_MIGRATION_V020_SQL` — transaction SQL for a detail-preserving
  rebuild of `main.ward_audit` guarded by the exact `legacy_v013` fingerprint
  plus durable-whitelist and temp-shadow rejection. The daemon should query
  `WARD_AUDIT_SCHEMA_STATE_SQL`, initialize when missing, migrate only
  `legacy_v013`, continue on `current_v020`, and fail closed on `unknown`. The
  migration independently re-checks `legacy_v013` before any `ALTER`, now
  inside `BEGIN IMMEDIATE` so concurrent migrators serialize before the guard
  read. After the rebuild, a distinct TEMP postcondition guard reruns the same
  shared schema-state CTE/predicates and requires exact `current_v020` before
  `COMMIT`, so a caller cannot durably commit a self-unknown rebuilt schema if
  unexpected `main.ward_audit` / `main.ward_audit_*` drift appears mid-
  transaction. After the first caller upgrades, a second caller waits, re-runs
  the guard against exact current, and fails only at the legacy guard instead
  of racing into `sqlite_master` lock errors. The SQL otherwise uses the same
  exact stored-table + column/index/trigger predicate plus durable namespace
  whitelist and temp-shadow rejection, then copies rows into the replacement
  table without discarding evidence.
- Exhaustiveness test `schema_names_all_event_tags` extended to cover `ApplyAudit`.
- New tests: `for_apply_produces_correct_shape`,
  `for_apply_roundtrips_json`,
  `schema_state_query_returns_missing_on_empty_db`,
  `fresh_schema_sql_initializes_current_schema_atomically_and_enforces_append_only`,
  `fresh_schema_rejects_invalid_proposal_window_detail`,
  `fresh_schema_rejects_invalid_memory_admission_detail`,
  `exact_legacy_fixture_returns_legacy_v013`,
  `exact_current_schema_returns_current_v020`,
  `pre_fingerprint_migrated_schema_remains_current_v020`,
  `current_schema_sql_reruns_idempotently_and_preserves_rows_and_objects`,
  `fresh_and_migrated_current_schemas_use_controlled_exact_sql_variants`,
  `current_schema_with_spaced_event_type_literal_is_unknown`,
  `legacy_schema_with_spaced_event_type_literal_is_unknown_and_guard_preserves_state`,
  `legacy_schema_sql_rejects_and_rollback_preserves_state`,
  `fresh_schema_preserves_user_version_zero_and_creates_current_shape`,
  `fresh_schema_preserves_user_version_ninety_nine_and_creates_current_shape`,
  `legacy_plus_extra_column_and_data_is_unknown_and_guard_preserves_state`,
  `legacy_schema_with_extra_table_check_is_unknown_and_guard_preserves_constraint`,
  `legacy_schema_with_extra_unique_is_unknown_and_guard_preserves_constraint`,
  `current_schema_with_extra_table_check_is_unknown`,
  `current_schema_with_extra_unique_is_unknown`,
  `current_schema_missing_append_only_trigger_is_unknown_and_update_succeeds`,
  `current_schema_with_extra_index_is_unknown`,
  `current_schema_with_desc_index_is_unknown`,
  `current_schema_with_collated_index_is_unknown`,
  `current_schema_with_extra_reserved_main_view_or_table_is_unknown_and_schema_sql_preserves_state`,
  `current_schema_with_altered_trigger_error_literal_is_unknown`,
  `current_schema_with_altered_trigger_body_is_unknown`,
  `schema_and_migration_sql_use_begin_immediate`,
  `migration_sql_uses_distinct_pre_and_post_guards_before_commit`,
  `absent_ward_audit_with_reserved_index_collision_is_unknown_and_schema_sql_preserves_other_objects`,
  `absent_ward_audit_with_reserved_trigger_collision_is_unknown_and_schema_sql_preserves_other_objects`,
  `unknown_partial_current_schema_rejects_schema_sql_and_preserves_state`,
  `migration_rejects_current_schema_rows_with_detail_and_preserves_state`,
  `legacy_schema_with_preexisting_main_ward_audit_new_is_unknown_and_guard_rejects_before_alter`,
  `legacy_schema_upgrade_passes_post_guard_and_preserves_append_only_behavior`,
  `post_guard_rejects_durable_drift_and_rollback_restores_exact_legacy_state`,
  `rerunning_migration_after_legacy_upgrade_errors_and_preserves_rows`,
  `concurrent_schema_initialization_serializes_without_locked_errors`,
  `concurrent_legacy_migration_waits_then_rejects_current_at_guard`,
  `sqlite_post_alter_failure_rollback_restores_legacy_schema_for_production_migration_contract`,
  `schema_qualified_table_valued_pragmas_resolve_main_and_temp_separately`,
  `current_main_with_temp_shadow_is_unknown_and_guards_preserve_main_and_temp_rows`,
  `missing_main_with_temp_ward_audit_shadow_is_unknown_and_schema_sql_rejects_without_creating_main`,
  `missing_main_with_reserved_temp_objects_is_unknown_and_schema_sql_preserves_temp_objects`,
  `legacy_main_with_temp_shadow_is_unknown_and_migration_rejects_before_mutating_either_schema`, and
  `unqualified_insert_targets_temp_shadow_while_schema_state_stays_unknown`.

### Design notes

- **Column approach (Option A):** `diff_hash` carries `next_sha256`; `prev_sha256` + `bytes_written` ride in the new `detail` TEXT column as JSON. This avoids a second table rebuild by not adding typed hash columns while keeping the data query-accessible via SQLite JSON functions.
- **Migration approach (Option B-lite):** exports
  `WARD_AUDIT_SCHEMA_STATE_SQL`, `WARD_AUDIT_SCHEMA_SQL`, and
  `WARD_AUDIT_MIGRATION_V020_SQL` so the daemon can classify `missing` /
  `legacy_v013` / `current_v020` / `unknown`, perform a quiet fail-closed init
  or upgrade, and recover cleanly with explicit rollback after any init or
  migration error. The durable contract is explicitly `main.ward_audit`, and
  the reserved durable namespace is valid only for that table plus its two
  explicit indexes, two append-only triggers, and four Phase-5 authority
  triggers; any other durable reserved
  object or TEMP shadow/reserved temp object keeps the contract fail-closed as
  `unknown`. Production dependencies stay unchanged, while `coven-threads-core`
  now carries bundled `rusqlite` as a dev-dependency for executable migration
  tests.

## [0.1.3] — prior release

Initial audit module with seven `AuditEventType` variants (`proposal_submitted`, `proposal_approved`, `proposal_rejected`, `proposal_vetoed`, `ward_updated`, `validation_verdict`, `compaction_ledger`).
