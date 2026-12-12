# Owner-attested close for undeterminable veto-window outcomes (#144)

**Design record, 2026-12-06.** This is the Threads side of Val's
criterion-4.2 decision (option B) in the
[#13 decision record](https://github.com/OpenCoven/coven-threads/issues/13#issuecomment-7276211955).
It ships in `coven-threads-core` 0.3.0. Coven owns the owner command that
writes the close, and Cave owns how it is displayed. Val decides the final
names, the merge and the release.

**"Never automatic" is Coven's guarantee, not Threads'.** Threads makes the
close record carry facts that only an owner ceremony supplies, binds it to
one held window, and refuses it on contradictory history. It cannot tell an
owner from a daemon that fills the same fields in (§3.3). The independent
review (§11, I3) asked that this be stated here: it is a residual for Val to
accept, and an end-to-end acceptance item for the Coven owner command.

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
| `pre_marker_history` | The proposal's submission receipt was committed at or before the Coven #1305 store marker (decision 4.3, keyed to the committed receipt, not to opening and not to any timestamp). |

The marker is Coven's `store_meta.threads_window_durability_v1`, which holds
`MAX(ward_audit.id)` at first open (`store/schema.rs:316-320` at
`956f929c`). Option A's post-marker test is `submission.id > marker`. The
attestation therefore carries the marker as an audit id
(`store_marker_audit_id`), and H8 compares it with the committed receipt's
row id. Memo §5 item 3: "Neither the row timestamp nor the opening row is
enough." A receipt committed at or before the marker whose opening was
committed after it is eligible as `pre_marker_history`. A receipt committed
after the marker, with no intent and no applying sidecar, is not eligible.
Option A owns that history and closes it with an existing reason when
"nothing was written" can be proven.

## 3. "Owner-attested, never automatic" as an audit contract

Threads cannot authenticate anyone. Coven authenticates the owner, and it owns
the only command allowed to write this close. Threads requires the record to
carry inputs that an owner ceremony produces (an owner principal, a digest of
the verified owner request, a rationale) and binds them to one window. It
cannot verify where those inputs came from (§3.3).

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
    "staged_at": "<RFC 3339; must equal the submission row's submitted_at, byte for byte in the store>",
    "store_marker_audit_id": "<non-negative integer audit id, or null; required for pre_marker_history>"
  }
}
```

### 3.1 Record rules (per row; `WardAuditRecord::validate_event_detail` and the store trigger)

| Rule | Check |
| --- | --- |
| R1 | `event_type = proposal_outcome_unresolved` if and only if `reason = recovery_unresolved`, and `decision = recovery_unresolved`. |
| R2 | `replay_hash_matched` is `null`. Recovery does not replay. |
| R3 | `approver` is not blank and equals `attestation.owner_principal`. Blank means empty or ASCII whitespace only (space, tab, LF, FF, CR), in both layers. |
| R4 | `proposal_id` is present and equals `attestation.proposal_id` (binding). |
| R5 | `method = owner_command`; `evidence_sha256` is 64 lower-case hex; `rationale` is not blank. |
| R6 | Eligibility matches the facts: `interrupted_apply` requires `apply_intent_present` or `applying_sidecar_retained`; `pre_marker_history` requires a non-negative integer `store_marker_audit_id`. |

`staged_at` and `decided_at` must be RFC 3339 date-times. The store checks
their shape (an RFC 3339 pattern plus `julianday`), which refuses the forms
review 1 found. It is still looser than the validator for out-of-range
calendar values such as `2026-11-31` or hour `24`, and at sub-millisecond
precision (§10).

### 3.2 History rules (`check_owner_attested_close`, against the committed history; the store enforces every rule except H7)

The validator takes the history as `CommittedAuditRow`s, each a record with
its committed row id, because H5, H6 and H8 compare commit order. A *window
binding* is the familiar id, ward hash, surfaces and channel that Coven writes
from one staged envelope. The intent row is bound by everything except the
ward hash.

H5 compares times differently in the two layers: the validator compares
instants, and the store compares the stored text byte for byte. A receipt
stored in a non-canonical spelling (for example `.000Z` or `+00:00`) can
therefore never receive this close: the store refuses it, and the window
stays held. Coven writes canonical RFC 3339 text today.

| Rule | Check | Refusal class |
| --- | --- | --- |
| H1 | Exactly one `proposal_window_opened` row for the proposal | none: no window; two or more: duplicate opening (integrity incident) |
| H2 | No terminal row of any kind for the proposal, including a legacy untyped one. No `apply_audit` row: Coven writes it together with `proposal_approved`, so without a terminal it is corruption or proof of a write. | existing terminal or repeated close; apply evidence (integrity incident) |
| H3 | `opening_evidence_replay_hash` equals the opening's `evidence_replay_hash_hex`, and the close row carries the opening's window binding | attestation or close bound to a different window |
| H4 | `decided_at` (daemon-trusted time) is not before the opening's `deadline` | the window is still live; the ordinary path owns it |
| H5 | Exactly one `proposal_submitted` row, committed before the opening, with the opening's window binding, and `opening.submitted_at = submission.submitted_at = staged_at` (Coven's `audit_only_candidates` checks the same) | missing, unbound or contradictory submission receipt |
| H6 | Every row with `decision = proposal-apply-intent` counts, whatever its event type. At most one may exist: a `validation_verdict` committed after the opening, bound to the window, whose detail is a JSON object (Coven's `ProposalApplyingState`). `apply_intent_present` agrees with its presence. | contradictory facts |
| H7 | Rust API only: `owner_principal` equals the owner identity that the caller authenticated. The store cannot check this. | non-owner |
| H8 | `pre_marker_history` only: the receipt's row id is at most `store_marker_audit_id` | receipt after the marker (option A owns it) |

H6 adopts Coven's intent row shape as recognised evidence. The row itself
stays Coven-owned. The retained applying sidecar lives on the filesystem, so
the owner attests it and Threads cannot cross-check it.

### 3.3 What automatic recovery can and cannot produce

Automatic recovery (the option-A reconciler, `api/window_recovery.rs` in
Coven) holds no owner principal, no authenticated owner request digest and no
owner rationale. A record built from only what it holds is refused by the
constructor, the validator and the store (test
`a_record_without_the_owner_ceremony_fields_is_refused`, comparison case
`auto-recovery`).

That does **not** make automatic recovery unable to produce a valid record.
A Coven code path that fills the owner fields in, labelling its own
attestation `owner_command` and naming itself as owner with any 64-hex
digest, produces a well-formed record:

- the store accepts it, because it cannot know who the authenticated owner is
  (comparison case `auto-recovery-forged-shape`);
- `validate_event_detail` accepts it;
- `check_owner_attested_close` refuses it (H7) only when the caller passes the
  real authenticated owner. A caller that passes its own principal passes H7
  (test `threads_cannot_tell_a_self_attesting_daemon_from_the_owner`).

"Never automatic" therefore holds only if Coven keeps the write path
owner-only and passes the authenticated owner to the validator. That is
Coven's guarantee (§6, §8), an explicit residual for Val (§10), and the
end-to-end acceptance assertion that awaits the Coven owner command.

## 4. Store contract

- **Table.** The `event_type` CHECK gains `proposal_outcome_unresolved`.
  Nothing else in the table changes.
- **`ward_audit_require_single_terminal_insert`.** The new type joins both
  terminal lists. A second terminal of any type, including a second
  unresolved close, aborts.
- **New trigger `ward_audit_require_owner_attested_close_insert`.** It enforces
  R1–R6, H1, the apply-evidence half of H2, H3–H6 and H8 (the existing-terminal
  half of H2 is the single-terminal trigger). It compares proposal ids
  case-insensitively, as the v0.3.0 single-terminal trigger does, because Rust
  and the Coven census treat ids that differ only in letter case as one
  proposal. Other UUID spellings (hyphenless, braced, `urn:`) are not unified;
  Coven writes only the hyphenated lower-case form. It joins the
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

  Running it on a v0.3.0 store is not an idempotent no-op: it fails closed at
  the guard, and the caller must `ROLLBACK`, which leaves the store unchanged
  (as for the v0.2.0 migration). Callers branch on the state query first, so
  a correct caller never re-runs it.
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
5. The owner command offers this close only for a window Coven still holds:
   past its deadline, with no terminal, and not closable by the ordinary path
   or by option A. Pre-marker eligibility alone does not make a healthy
   window closable (memo §5.3: B is for histories that "stay held"). Threads
   cannot see whether a window is held, so this is Coven's rule (review M4).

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
  `store_marker_audit_id` (the `threads_window_durability_v1` value), the
  intent row and the sidecar under the write lock. It passes the
  authenticated owner and the proposal's committed rows with their ids to
  `check_owner_attested_close` before it inserts, and offers the close only
  for held windows (§6 rule 5). Acceptance item: the marker value is read
  from `store_meta` in the same transaction, because neither Threads layer
  reads it (§10).
- Cave: an "outcome unknown — may have been written" label.

## 9. Engine comparison companion

An executable comparison runs the same decision corpus through:

- this validator;
- a Rego policy evaluated by OPA;
- a Cedar policy evaluated by Cedar.

It lives in `comparison/` and is not a production dependency. Its expected
outcomes come from §2–§3 of this record. Results and tradeoffs are in
`comparison/README.md`, and the matrix is in `comparison/results/matrix.md`.

Revision 2 (`07f1f35` inputs, `faa231d` results) follows the reviewed
contract: 47 cases, 7 permits and 40 denials. Each engine's own controls
passed first (OPA 14/14, Cedar 5/5). Each engine matched the expected
decision in 47 of 47 cases, and a rerun was byte-identical. Decision
agreement is not rule agreement: over the 40 expected denials, OPA named the
expected rule in 40, the Threads validator in 35 (it stops at the first
failing rule), and Cedar in 14 (a failed `permit` condition is a default deny
that names no rule). Cedar decides on counts, exactly-one records and format
checks that its adapter computes (`comparison/README.md`).

Removing a material rule flipped the matching case in every engine (H7, H2,
H2 apply evidence, H5, H8). In Threads, removing H2, H6 or H8 from only the
validator, or only the store trigger, leaves the case denied; removing both
flips it. A store-only mutant drops a whole trigger, not a single rule.
Revision 1 (37 cases, `e5a542a`) tested the pre-review contract.

## 10. Residual risk and rollback

- Threads cannot authenticate. An owner-only Coven command is the boundary for
  "never automatic", and it does not exist yet.
- The `applying_sidecar_retained` fact is attested, not verifiable in the
  store.
- The store enforces every rule except H7. Taken alone, it accepts a
  non-owner or self-attested row whose approver equals
  `attestation.owner_principal` (comparison cases `p1-non-owner` and
  `auto-recovery-forged-shape`). A consumer must call
  `check_owner_attested_close` with the authenticated owner before it
  inserts.
- The store reports every R and H refusal with one message. The rule id comes
  from `OwnerAttestedCloseRefusal::rule()`.
- The store does not reject unknown attestation fields or duplicate JSON
  keys. The Rust validator does, through `deny_unknown_fields`. The store
  refuses a missing `replay_hash_matched`, which serde would default; that
  direction is stricter, not looser. Readers can also disagree on a
  duplicate key: SQLite's `json_extract` reads the first value, but
  `JSON.parse` (used by `scripts/lib/daemon-window-terminals.mjs`) reads the
  last. In a row the store accepted, they can see different
  `attestation.owner_principal` values. The `approver` column stays the
  authoritative attribution.
- **"Never automatic" rests on Coven (§3.3).** Threads cannot tell an owner
  from a daemon that fills the owner fields in. Val decides whether to accept
  this residual. Its end-to-end proof is the Coven owner command.
- The owner close is not limited to held windows by Threads (§6 rule 5).
- **The store marker is trusted input.** H8 compares the receipt id with
  `store_marker_audit_id` as Coven supplies it; neither layer reads
  `store_meta.threads_window_durability_v1`. A wrong value (for example
  `i64::MAX`) would make every history pre-marker-eligible in both layers.
  Coven must read it under the write lock (§8).
- **Time precision and range (review 2, m1 and m2).** The store's RFC 3339
  check plus `julianday` accepts out-of-range calendar values the validator
  rejects (`2026-11-31`, hour `24`), and H4 in the store resolves to whole
  milliseconds, so the store alone could accept a close up to about 0.5 ms
  before the deadline. Only a writer that skips the validator can reach
  either.
- **Non-canonical receipt times stay held** (§3.2, H5): failing closed, not
  open.
- Rollback of the code: close the draft PR. Rollback of a migrated store: use
  `WARD_AUDIT_ROLLBACK_V030_SQL` while no new-type row exists. After one exists,
  a store can only move forward.

## 11. Independent review

Requirement (#144): a fresh agent given the specs and code. A peer session
could not receive messages (permission-mode mismatch), so a fresh subagent
reviewed the worktree at `03b0761` plus the uncommitted §3.2, §3.3, §9 and
§10 edits. It ran its own experiments (E1–E18). It is independent of the
author's reasoning but not of the author's tooling, and it is not Val's
approval.

| Finding | Disposition | Evidence |
| --- | --- | --- |
| **I1** pre-marker eligibility keyed to timestamps, not commit order; Coven's marker is an audit id | Fixed. `store_marker_audit_id` replaces `store_marker_at`; history rows carry ids (`CommittedAuditRow`); new H8 in both layers. | `c4f36d2`; tests `pre_marker_eligibility_follows_the_committed_submission_id`, `interrupted_apply_does_not_need_a_marker` |
| **I2** contradictory histories closable: `apply_audit` without terminal, unbound receipt, bad or duplicate intent rows, unbound close row | Fixed in both layers: H2 apply evidence, H3 close binding, H5 receipt binding and order, H6 counts every intent row and checks shape, order and binding. | red `10e896d` (7 of 10 failing), green `705fcda` |
| **I3** "never automatic" not enforced by Threads; documents overclaimed; vacuous test | Reframed: lead, §3, §3.3, §10 and spec §4 attribute the guarantee to Coven; residual for Val; test renamed `a_record_without_the_owner_ceremony_fields_is_refused`; characterization test `threads_cannot_tell_a_self_attesting_daemon_from_the_owner`. | `705fcda`, this record |
| **M1** whitespace: SQL `trim()` strips only spaces | Fixed: blank means ASCII whitespace in both layers. The comparison then found OPA's and JavaScript's Unicode-aware trims differ (`p6-rationale-nbsp`). | `705fcda`, `07f1f35` |
| **M2** `julianday` looser than RFC 3339; H5 sub-second tolerance | Fixed: RFC 3339 shape checks on `staged_at` and `decided_at`, exact text equality of `staged_at` and the receipt. Unknown fields and duplicate keys remain a residual (§10). | `705fcda` |
| **M3** a second terminal through a differently cased proposal id | Fixed in the v0.3.0 single-terminal and owner triggers (`lower(proposal_id)`). The v0.2.0 trigger text is unchanged by design. | `705fcda`, test `a_differently_cased_proposal_id_cannot_add_a_second_terminal` |
| **M4** pre-marker eligibility not conditioned on a held window | Consumer rule §6.5 and §8 for Coven; residual in §10. Threads cannot observe "held". | this record |
| **M5** stale `audit.rs` docs | Fixed. | `705fcda` |
| **M6** rollback test passes without the guard | Fixed: asserts the guard's `ok = 1` refusal; with the guard removed the test fails. | `705fcda`; mutation log in the #144 evidence |
| **M7** comparison counted decision agreement only; seed-stage denials; Cedar precomputation | Fixed: revision 2 corpus, rule-level agreement and seed-stage counts in the matrix, qualified claims (§9). | `07f1f35`, `faa231d` |
| **M8** evidence qualifier counted an unattested close | Fixed: approver must equal `attestation.owner_principal`, method `owner_command`. | `222decf` (red 20/24, green 24/24) |
| Nit: migration re-run called idempotent | Reworded (§4). | this record |
| Nit: "opened after the marker" changed an unread field | Now meaningful: with id ordering the opening's row id is after the marker. | `c4f36d2` |
| Nit: `rule()` parses message prefixes; `InvalidRecord` maps to `R` | Kept; diagnostic only. Follow-up candidate. | — |
| Nit: `check_owner_attested_close` validates the record twice | Kept; correctness unaffected. | — |
| Nit: H6 only on `validation_verdict` | Fixed with I2. | `705fcda` |
| Nit: conformance vectors | Not applicable: no existing vector set covers close reasons. The gate still runs the existing vectors. | gate logs |

**Review 2** (a fresh subagent, at `30ad2c5`, over `03b0761..30ad2c5`,
experiments included) found no Important issue. For every record and history
Coven can write, the validator and the store give the same answer, and I1,
I2, I3 and M1, M3 (letter case), M5–M8 are closed.

| Finding | Disposition |
| --- | --- |
| m1 store accepts out-of-range times the validator rejects; §3.1 overclaimed | §3.1 corrected; residual §10 |
| m2 H4 in the store resolves to milliseconds | residual §10 |
| m3 H5 text vs instant comparison | stated in §3.2; residual §10 (fails closed) |
| m4 negative marker under `interrupted_apply`: store refused, validator accepted | fixed failing-first (`a_negative_marker_is_refused_under_either_eligibility`) |
| m5 the store marker is trusted input | residual §10; Coven acceptance item §8 |
| m6 single-layer mutation claims exceeded the mutants run | added validator-only and store-only mutants for H2 apply evidence, H6 and H8; wording names the dropped trigger |
| m7 comparison README claimed a daemon exactly-once test | removed; it is untested until the Coven owner command |
| n1 "UUID spellings" | narrowed to letter case (§4) |
| n2 opening deadline looser in the store | pre-existing; covered by the §10 time residual |
| n3 `RecoveryUnresolved` doc comment stated a Coven rule as fact | reworded |
| n4 OPA/Cedar follow the validator on H3 hash case and H5 time spelling | recorded in `comparison/README.md`; not exercised |
| n5 README date; Unicode `trim()` in the qualifier | fixed (qualifier blank is ASCII-only, with a test) |
| n6 a TEMP trigger does not change the state result | outside this change; follow-up candidate |

Review 1 found the v0.2.0 SQL unchanged apart from the shared state
detection, 0.2.x readers failing closed on a v0.3.0 store, migration and
rollback preserving rows, ids and `sqlite_sequence`, and the meaning
("closed, outcome unknown, may have been written") matching the issue.
