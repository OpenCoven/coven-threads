# Owner-attested close for undeterminable veto-window outcomes (#144)

**Design record, 2026-12-06.** This is the Threads side of Val's
criterion-4.2 decision (option B) in the
[#13 decision record](https://github.com/OpenCoven/coven-threads/issues/13#issuecomment-7276211955).
It ships in `coven-threads-core` 0.3.0. Coven owns the owner command that
writes the close, and Cave owns how it is displayed. Val decides the final
names, the merge and the release.

| Input | Revision |
| --- | --- |
| Threads base | `e6a611de421947b85e8a9b59f1b8b56c22e6364d` |
| Coven main (read) | `956f929c11a036cbdd3f8f29fc18783f7e072d41` |
| Criterion-4 options memo | [`fa0fd523`](https://github.com/OpenCoven/coven-threads/blob/fa0fd52302b40172bcc00d231af78f16eabe5f9e/docs/reviews/2026-11-29-criterion-4-options.md) §3, §4 column B, §5 items 2–4, §10 |

The retained contract is unchanged:

- every opened veto window gets exactly one typed terminal close;
- a census classification is not a close;
- contradictory histories, including untyped legacy terminals such as
  `proposal_expired`, are integrity incidents (decision 4.4). This reason never
  closes them.

## 1. Names and meaning

| Item | Proposed value | Alternatives Val may prefer |
| --- | --- | --- |
| `WindowCloseReason` variant / tag | `RecoveryUnresolved` / `recovery_unresolved` (memo placeholder) | `outcome_unknown` |
| Terminal event type | `AuditEventType::ProposalOutcomeUnresolved` / `proposal_outcome_unresolved` | `proposal_unresolved` |
| `decision` column | `recovery_unresolved` | — |
| Schema state | `current_v030` | — |

**Meaning.** The window is closed. Its outcome is unknown, and the target may
have been written. Consumers must treat it as "may have been written". It is
neither `applied` (`proposal_approved`) nor any `proposal_rejected` reason.
Both of those assert a fact about the write that is not known here.

**Why a new terminal event type, not `proposal_rejected`.** The memo (§3.1)
holds that every `proposal_rejected` reason asserts that nothing was applied.
Storing this reason on `proposal_rejected` would let every consumer that keys
on `event_type` show it as a rejection. Coven's `terminal_decision_label`
(`crates/coven-cli/src/api.rs:14504` at `956f929c`) does exactly that: its
wildcard arm maps any unknown terminal to `"rejected"`. A distinct event type
has three effects:

- the `event_type` CHECK refuses it on a 0.2.x store;
- a 0.2.x daemon sees a 0.3.0 store as `unknown` and fails closed, instead of
  misreading the row;
- each consumer has to handle it explicitly. The wildcard in
  `terminal_decision_label` is listed as consumer work in §8.

The cost is a table rebuild in the forward migration and in the rollback,
because SQLite cannot `ALTER` a CHECK constraint. The v0.1.3 → v0.2.0
migration already uses this pattern.

## 2. Eligibility

Only two histories are eligible. Nothing else is.

| Eligibility tag | Required facts |
| --- | --- |
| `interrupted_apply` | An apply intent row is present for the proposal, or a retained applying sidecar is attested, or both. |
| `pre_marker_history` | The proposal's submission receipt was committed before the Coven #1305 store marker (decision 4.3, keyed to staging, not opening). |

A proposal staged **before** the marker and opened **after** it is eligible
as `pre_marker_history`, because eligibility is keyed to staging. A proposal
staged after the marker, with no intent and no applying sidecar, is not
eligible. Option A owns that history and closes it with an existing reason
when "nothing was written" can be proven.

## 3. "Owner-attested, never automatic" as an audit contract

Threads cannot authenticate anyone. Coven authenticates the owner, and it owns
the only command allowed to write this close. Threads makes the record
**unconstructable from facts that automatic recovery holds**. A valid record
must carry inputs that only an owner ceremony produces, and the store refuses
it otherwise.

Detail payload (`OwnerAttestedCloseAuditDetail`, JSON in `detail`):

```json
{
  "reason": "recovery_unresolved",
  "replay_hash_matched": null,
  "rationale": "<non-empty owner text>",
  "attestation": {
    "proposal_id": "<must equal the row's proposal_id>",
    "owner_principal": "<must equal the row's approver>",
    "method": "owner_command",
    "evidence_sha256": "<64 lower-case hex: digest of the authenticated owner request the daemon verified>",
    "opening_evidence_replay_hash": "<must equal the opening's evidence_replay_hash_hex>",
    "eligibility": "interrupted_apply | pre_marker_history",
    "apply_intent_present": true,
    "applying_sidecar_retained": false,
    "staged_at": "<RFC 3339; must equal the submission row's submitted_at>",
    "store_marker_at": "<RFC 3339 or null>"
  }
}
```

### 3.1 Record rules (per row; `WardAuditRecord::validate_event_detail` and the store trigger)

| Rule | Check |
| --- | --- |
| R1 | `event_type = proposal_outcome_unresolved` if and only if `reason = recovery_unresolved`, and `decision = recovery_unresolved`. |
| R2 | `replay_hash_matched` is `null`. Recovery does not replay. |
| R3 | `approver` is non-empty and equals `attestation.owner_principal`. |
| R4 | `proposal_id` is present and equals `attestation.proposal_id` (binding). |
| R5 | `method = owner_command`; `evidence_sha256` is 64 lower-case hex; `rationale` is non-empty. |
| R6 | Eligibility matches the facts: `interrupted_apply` requires `apply_intent_present` or `applying_sidecar_retained`; `pre_marker_history` requires a non-null `store_marker_at` later than `staged_at`. |

### 3.2 History rules (`check_owner_attested_close`, against the committed history; the store trigger enforces the same rules)

| Rule | Check | Refusal class |
| --- | --- | --- |
| H1 | Exactly one `proposal_window_opened` row for the proposal | none: no window; two or more: duplicate opening (integrity incident) |
| H2 | No terminal row of any kind for the proposal, including a legacy untyped one | existing terminal or repeated close |
| H3 | `opening_evidence_replay_hash` equals the opening's `evidence_replay_hash_hex` | attestation bound to a different window |
| H4 | `decided_at` (daemon-trusted time) is not before the opening's `deadline` | the window is still live; the ordinary path owns it |
| H5 | Exactly one `proposal_submitted` row, and its `submitted_at` equals `staged_at` | missing or contradictory submission receipt |
| H6 | `apply_intent_present` agrees with the stored intent row (`validation_verdict` with `decision = proposal-apply-intent`, Coven's intent row). A claimed intent with no row, or a row the attestation denies, is contradictory. | contradictory facts |
| H7 | Rust API only: `owner_principal` equals the owner identity that the caller authenticated. The store cannot check this. | non-owner |

H6 adopts Coven's intent row shape as recognised evidence. The row itself
stays Coven-owned. The retained applying sidecar lives on the filesystem, so
the owner attests it and Threads cannot cross-check it.

### 3.3 Why automatic recovery cannot produce a valid record

Automatic recovery (the option-A reconciler, `api/window_recovery.rs` in
Coven) holds no owner principal, no authenticated owner request digest and no
owner rationale:

- the Rust constructor `WardAuditRecord::for_owner_attested_close` requires an
  `OwnerAttestation` and a rationale;
- `check_owner_attested_close` additionally requires the authenticated owner
  (H7);
- the store trigger refuses any `proposal_outcome_unresolved` row that fails R1–R6 or H1–H6.

A record built from what the reconciler holds is refused at all three layers.
The tests and the comparison corpus include this case (`automatic-recovery`).
What Threads cannot prevent is a Coven code path that fabricates owner inputs.
Coven covers that by keeping the command owner-only. It is consumer work (§8)
and is named in the acceptance ledger as an end-to-end assertion that awaits
the command.

## 4. Store contract

- **Table.** The `event_type` CHECK gains `proposal_outcome_unresolved`.
  Nothing else in the table changes.
- **`ward_audit_require_single_terminal_insert`.** The new type joins both
  terminal lists. A second terminal of any type, including a second
  unresolved close, aborts.
- **New trigger `ward_audit_require_owner_attested_close_insert`.** It enforces
  R1–R6 and H1, H3–H6 (H2 is the single-terminal trigger). It joins the
  durable reserved-namespace whitelist. The whitelist is shared by all states.
  An extra trigger on a v0.2.0 table still breaks the exact v0.2.0 trigger
  fingerprint, so it still classifies as `unknown`.
- **Schema states.** `WARD_AUDIT_SCHEMA_STATE_SQL` returns:
  - `missing`;
  - `legacy_v013`;
  - `current_v020`, now the previous state, still detected;
  - `current_v030`, the new target;
  - `unknown`.

  Accepted v0.3.0 table SQL variants are the fresh form and the quoted form
  that SQLite stores after the migration rename.
- **`WARD_AUDIT_SCHEMA_SQL`** permits only `missing` or `current_v030` and
  requires `current_v030` before `COMMIT`. A v0.2.0 store fails its pre-guard,
  so it must be migrated first, just as a legacy store must be today.
- **`WARD_AUDIT_MIGRATION_V030_SQL`** (v0.2.0 → v0.3.0).
  1. `BEGIN IMMEDIATE`.
  2. Guard on exact `current_v020`.
  3. Rebuild the table, copying every row with its `id`.
  4. Recreate the indexes and all seven triggers.
  5. A TEMP post-guard requires exact `current_v030`.
  6. `COMMIT`.

  Re-running it on a v0.3.0 store fails at the guard and leaves the store
  unchanged. Callers branch on the state query first, so a re-run is a no-op.
- **`WARD_AUDIT_ROLLBACK_V030_SQL`** (v0.3.0 → v0.2.0).
  1. `BEGIN IMMEDIATE`.
  2. Guard on exact `current_v030` **and** zero `proposal_outcome_unresolved`
     rows.
  3. Rebuild to the exact v0.2.0 migrated table SQL.
  4. Recreate the six v0.2.0 triggers.
  5. A TEMP post-guard requires `current_v020`.
  6. `COMMIT`.

  With a row of the new type present, the rollback refuses and the history is
  preserved. Deleting the row would breach append-only, and downgrading it
  would hide an outcome-unknown close from a 0.2.x consumer.
- **Legacy.** `WARD_AUDIT_MIGRATION_V020_SQL` is unchanged. A legacy store
  goes v0.1.3 → v0.2.0 → v0.3.0.

`current_v020` is kept as a public constant, so callers can recognise a store
that needs the forward migration.

## 5. Interaction with the exactly-one-terminal rule and the census

- The new event is a typed terminal. A window closed by it has exactly one
  terminal, and the census counts it as `typed_terminal_recorded` with close
  reason `recovery_unresolved`. Coven's census `load` checks the schema
  against `CURRENT_V020` (`ward_audit_census.rs:144`), so it must move to
  `CURRENT_V030` (§8).
- It never repairs an inconsistent history (H1, H2, H5, H6).

## 6. Consumer rules

1. The Coven reconciler never emits this reason or event. Only the owner-only
   command writes it, under `ward_write_audit_lock`, in the transaction that
   re-checks for an existing terminal.
2. `terminal_decision_label` and Cave render it as "outcome unknown — may have
   been written", never "rejected" or "applied".
3. The census counts it as a typed close.
4. Quarantined artifacts and the intent row are preserved after the close.

## 7. Semver

`WindowCloseReason` and `AuditEventType` are public exhaustive enums. Adding a
variant to each is a breaking change, so the workspace becomes 0.3.0. The
`current_v030` schema is the new `ward-audit` contract. The new public structs
are `#[non_exhaustive]`, with constructors, so later fields stay additive.

## 8. Consumer work for Coven and Cave (handed to OpenCoven/coven#1899)

- Move the dependency requirement from `version = "0.2.0"` to `0.3.0`. A
  `[patch]` override cannot satisfy `^0.2.0` with a 0.3.0 crate.
- Store open: branch on `current_v030`. Run `WARD_AUDIT_MIGRATION_V030_SQL` for
  `current_v020` (after the v0.2.0 migration, for legacy stores). Keep the
  fresh-store fingerprint tests.
- Census: accept `CURRENT_V030`, and classify `proposal_outcome_unresolved` as
  a typed terminal.
- Exhaustive matches on `WindowCloseReason` and `AuditEventType`.
- Remove the wildcard `"rejected"` mapping in `terminal_decision_label` for
  the new event.
- An owner-only IPC command that writes the close from an authenticated owner
  request. It fills `evidence_sha256` from the verified request and reads
  `store_marker_at`, the intent row and the sidecar under the write lock.
- Cave: an "outcome unknown — may have been written" label.

## 9. Engine comparison companion

An executable comparison runs the same decision corpus through:

- this validator;
- a Rego policy evaluated by OPA;
- a Cedar policy evaluated by Cedar.

It lives in `comparison/` and is not a production dependency. Its expected
outcomes come from §2–§3 of this record. Results and tradeoffs are in
`comparison/README.md`.

## 10. Residual risk and rollback

- Threads cannot authenticate. An owner-only Coven command is the boundary for
  "never automatic", and it does not exist yet.
- The `applying_sidecar_retained` fact is attested, not verifiable in the
  store.
- Rollback of the code: close the draft PR. Rollback of a migrated store: use
  `WARD_AUDIT_ROLLBACK_V030_SQL` while no new-type row exists. After one exists,
  a store can only move forward.

## 11. Independent review

Pending. Findings and their fixes will be recorded here.
