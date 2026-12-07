# Owner-attested close: Threads, OPA and Cedar on one corpus

This directory runs the same synthetic decisions through three engines:

- `coven-threads-core`: the public validator, plus its `ward_audit` store
  trigger in a disposable in-memory SQLite store;
- real Rego evaluated by OPA;
- real Cedar policies evaluated by Cedar.

The decision under test is the owner-attested `recovery_unresolved` close for a
veto window whose outcome cannot be determined (#144, rules R1–R6 and H1–H8 in
[`docs/reviews/2026-12-06-owner-attested-close.md`](../docs/reviews/2026-12-06-owner-attested-close.md)).

This is research tooling. Nothing in the workspace depends on it, and it adds
no production dependency.

## One command

From a clean checkout, at the repository root:

```bash
node comparison/run.mjs
```

It needs Node 24, `cargo`, and network access to the two pinned downloads.
It needs no credentials and no paid service. Its exit codes are:

| Exit | Meaning |
| --- | --- |
| 0 | Every engine evaluated every case and matched the expected decision, and every rule-removal mutation behaved as expected: it flipped its case, or, for a single-layer Threads mutant, the other layer still refused it. |
| 2 | At least one mismatch, a mutation that did not behave as expected, or a mutant that no longer compiles or validates (an invalid mutant is never counted as a flip). |
| 3 | No mismatch, but something is still pending. That is never reported as green. |

Outputs:

- `results/results.json`, the machine-readable results;
- `results/matrix.md`, the readable matrix;
- `results/raw/<engine>/<case>.json`, the native output of every engine for every case;
- `results/raw/{opa,cedar}/controls.txt`, each engine's own controls.

## Pinned inputs

| Input | Pin |
| --- | --- |
| OPA | 1.22.4 (released 2026-11-12), static release binary, SHA-256 checked before use: see [`engines.lock.json`](engines.lock.json) |
| Cedar | `cedar-policy-cli` 4.15.0 (released 2026-11-16), `cargo install --locked` into `comparison/.tools/cedar` |
| Threads | the `owner_attested_close_eval` example of `coven-threads-core` at the checked-out commit, built with `cargo build --locked` |
| Corpus | [`corpus/cases.json`](corpus/cases.json), produced by [`corpus/generate.mjs`](corpus/generate.mjs) |

Each engine was chosen as the newest non-prerelease published at least 14
days before 2026-12-06. `results.json` records the binary and fixture
SHA-256 digests on every run. Engines install into the git-ignored
`comparison/.tools/`, and every engine state is disposable.

## Method

1. **Corpus first.** The expected outcomes were written from the design
   record before any adapter or policy existed. Each case changes one fact of
   the valid base request, or of the previous case in its pair. The table
   below lists them all.
2. **Each engine's own controls first.** The run continues only if both pass:
   - OPA: `opa test` with 14 tests in `opa/policy_test.rego`;
   - Cedar: `cedar validate` against the schema, plus four frozen requests in
     `cedar/controls/`. They were produced once by `cedar/adapter.mjs` from
     the corpus cases `p1-owner-valid`, `p1-non-owner`, `p5-explicit-veto` and
     `p5-window-live`, then frozen, so a later adapter change cannot silently
     change them.

   A failure aborts the run.
3. **Fresh processes.**
   - OPA runs one `opa eval` per case.
   - Cedar runs one `cedar authorize --verbose` per case.
   - Threads runs one adapter process for the whole corpus. Each case gets a
     fresh in-memory store.
4. **Separate layers.** For each case the results keep apart:
   - the native result: OPA `allow` / `deny` / `undefined` / `error`, Cedar
     `ALLOW` / `DENY` / `error`, Threads validator and store results;
   - the diagnostics: OPA deny-rule ids, Cedar determining policies or the
     error line, Threads refusal text;
   - the application decision. Only an explicit allow is a permit. Every
     error and every `undefined` fails closed to deny.
5. **Rule-removal mutations.** Material rules are removed one at a time, and
   the matching comparison case has to fail:
   - H7, owner: `p1-non-owner`;
   - H2, existing terminal: `p4-existing-revalidation-failed`;
   - H2, apply evidence without a terminal: `p4-apply-audit-no-terminal`;
   - H5, receipt bound to its opening: `p4-receipt-after-opening` (OPA, Cedar);
   - H6, intent agreement: `p4-intent-claimed-no-row` (Threads);
   - H8, receipt after the store marker: `p3-post-marker-ineligible`.

   A mutant whose policy no longer compiles or validates fails closed to deny.
   The runner reports it as an invalid mutant (exit 2), never as a surviving
   rule.

   Threads mutations come from `comparison/threads/mutate.mjs`. Each one
   removes a rule from the real enforcing component:
   - a one-line source edit to a disposable copy of the workspace, rebuilt;
   - or the named trigger dropped from the adapter's disposable store.

   Threads enforces H2, H6 and H8 twice, in the validator and in a store
   trigger. A store-only mutant drops the single-terminal trigger (H2,
   existing terminal) or the whole owner-attestation trigger (H2 apply
   evidence, H6, H8), so it removes every rule of that trigger at once.
   Removing either layer alone is therefore *expected not* to flip
   the case, and removing both must flip it. The runner checks each mutant
   against that expectation.
6. **Restart replay.** The `p1-owner-valid` case is decided before and after
   an engine restart (OPA runs as an `opa run --server` process that is
   stopped and started again), then decided again on a snapshot that already
   holds the terminal. A stable answer here only shows that the decision is
   repeatable. It is not durable enforcement.
7. **Rule-level agreement.** Decision agreement is the verdict. Separately,
   the matrix counts, over the expected denials, how many denials name the
   expected rule, name another rule, or name none. A Cedar default deny names
   no rule, and the Threads validator stops at its first failing rule.

## Assumptions and adapter work

**Verified identity is a fixture assumption.** `principal` and
`familiar_owner` are taken as already authenticated. No engine here
authenticates anyone. Coven does that, and H7 compares supplied strings in
all three engines.

| Engine | What the adapter does | What the engine does |
| --- | --- | --- |
| Threads | Builds a `WardAuditRecord` and an `OwnerAttestation` from the input, seeds a fresh SQLite store with the history through the real schema SQL (checking that each committed id equals the fixture id), then calls the validator and inserts the record. | The validator applies R1–R6 and H1–H8. The store triggers enforce everything except H7 at insert. |
| OPA | Nothing. The raw input goes to `opa eval`. | Every rule, including counting the history rows (H1, H2, H5, H6), comparing row ids (H5, H6, H8), the hex regex (R5) and RFC 3339 parsing (H4, H5). |
| Cedar | **Adapter work**, labelled in `cedar/adapter.mjs` and `cedar/schema.cedarschema`. History aggregation: `opening_count`, `terminal_count`, `apply_audit_count`, `submission_count`, `intent_count`. The `opening`, `submission` and `intent` records, present only when exactly one such row exists. Encoding: each row's `[familiar_id, files_touched, channel]` as JSON text, because Cedar has no ordered list or null. Format checks: `evidence_sha256_lower_hex64`, `rationale_nonblank`, the intent's `detail_is_object`. Ill-typed raw values pass through unchanged. | Every comparison: equality and binding (R3, R4, H3, H5, H6), id order (H5, H6, H8), eligibility (R6), trusted time against the deadline through the `datetime` extension (H4), the owner check (H7), and `forbid` vetoes for the disqualifiers. Schema validation of the request and entities. |

None of the adapters stores history or checks uniqueness against a store.
The Threads adapter's store is in-memory and is discarded after each case.
OPA and Cedar decide on the supplied snapshot only, so a host has to enforce
uniqueness and the single terminal at write time.

## Corpus revision 2 (independent review, 2026-12-06)

The independent design review of #144 found that the contract under test was
incomplete (findings I1 and I2 in the design record). Threads changed first,
failing-first, and the corpus followed the contract:

- the store marker is Coven's `MAX(ward_audit.id)` at first open, so the
  attestation carries `store_marker_audit_id` (an audit id), not a time, and
  pre-marker eligibility compares the committed receipt id (new rule H8);
- every history row carries its committed `id` and the window binding fields
  (familiar, ward hash, surfaces, channel), and the request carries the close
  row's binding fields;
- new denials: `p4-apply-audit-no-terminal` (H2), `p4-receipt-after-opening`
  and `p4-receipt-other-familiar` (H5), `p4-close-other-surfaces` (H3),
  `p4-duplicate-intent`, `p4-intent-before-opening`, `p4-intent-other-event`
  and `p4-intent-detail-missing` (H6), `p6-marker-as-text` (R6);
- a new permit, `p6-rationale-nbsp` (below).

No expected outcome of an existing case changed. `p3-post-marker-ineligible`
now names H8 instead of R6, because the contract moved that check from the
record to the history. Revision 1 results (37 cases, all engines 37/37) are
in git history at `955c256`; they tested the pre-review contract.

## Idiom mismatches recorded before changing a policy

- **OPA, nested comparison (H6).** The first corpus run matched 35 of 37
  cases. `p4-intent-claimed-no-row` and `p4-intent-row-denied` were permitted.
  The rule `attested("apply_intent_present") != (count(intent_rows) > 0)` does
  not give a boolean comparison in Rego, and `opa fmt` then dropped the
  parentheses. The fix splits it into two explicit rules, and the corpus
  stayed unchanged. The policy then matched 37 of 37 (revision 1).
- **OPA, built-in errors are `undefined`.** `time.parse_rfc3339_ns("yesterday")`
  is undefined, not an error, outside `--strict-builtin-errors`. The policy
  therefore wraps time parsing in `is_time`, and a dedicated deny rule handles
  an unparseable trusted time. The control
  `test_negative_trusted_time_unparseable_is_deny_not_undefined` covers this.
- **Cedar, no counting, trimming or regular expressions.** These checks moved
  into the adapter, labelled as adapter work (above). This is a difference in
  expressiveness, not a fixture change.
- **Cedar, ill-typed input.** `apply_intent_present: "yes"`, a trusted time
  that is not a time, and an opening deadline of `42` fail Cedar's
  request or entity parsing and validation (exit 1) before any policy runs.
  The native result is `error`, and the application decision is deny. The
  corpus is unchanged.
- **OPA and Cedar adapter, Unicode trimming (revision 2).** The contract
  treats only ASCII whitespace as blank (review M1, so the validator and the
  store agree). `p6-rationale-nbsp`, a rationale of one U+00A0, was written
  as a permit first. The idiomatic checks, OPA `trim_space` and JavaScript
  `String.prototype.trim` in the Cedar adapter, both strip U+00A0, and both
  engines denied: 46 of 47. The native outputs are kept with the evidence
  for #144 (`comparison-r2-before-trim-fix/`). The fix trims exactly
  `" \t\n\f\r"` in both places, and the corpus stayed unchanged.
- **Harness, a rule-removal mutant that did not compile (revision 2).** The
  first Rego rule-removal pattern removed only the header line of a
  multi-line `deny contains ... if {` rule. The mutated policy no longer
  parsed, OPA errored, and the case still failed closed to deny, which looked
  like a surviving rule. The pattern now removes the whole block, and any
  mutant that errors natively is reported as invalid rather than counted.
- **OPA and Cedar follow the validator, not the store, on H3 and H5
  (not exercised).** OPA compares the opening replay hash case-sensitively,
  where Threads compares it case-insensitively, and OPA and Cedar compare H5
  times as instants, where the Threads store compares the exact text. No
  corpus case varies hash case or time spelling, so the matrix does not show
  these differences.
- **Cedar, a policy that errors is skipped.** Every `forbid` guards optional
  attributes with `has`. The `permit` encodes every positive condition, so a
  forbid that errors can never turn a deny into a permit.

## Corpus

47 cases: 7 permits, 40 denials.

| Case | Pair | Changed fact | Expected | Rule | Class |
| --- | --- | --- | --- | --- | --- |
| `p1-owner-valid` | P1 | none | permit | none | eligible |
| `p1-non-owner` | P1 | principal | deny | H7 | non_owner |
| `p1-attestation-names-other-owner` | P1 | attestation.owner_principal | deny | R3 | binding_mismatch |
| `p2-attestation-absent` | P2 | attestation | deny | R5 | attestation_absent |
| `p2-attestation-other-proposal` | P2 | attestation.proposal_id | deny | R4 | binding_mismatch |
| `p2-attestation-other-opening` | P2 | attestation.opening_evidence_replay_hash | deny | H3 | binding_mismatch |
| `p3-pre-marker-eligible` | P3 | none | permit | none | eligible |
| `p3-post-marker-ineligible` | P3 | attestation.store_marker_audit_id | deny | H8 | ineligible |
| `p3-staged-before-opened-after-marker` | P3 | history.opening.decided_at | permit | none | eligible |
| `p3-pre-marker-null-marker` | P3 | attestation.store_marker_audit_id | deny | R6 | ineligible |
| `p3-interrupted-without-facts` | P3 | attestation.apply_intent_present | deny | R6 | ineligible |
| `p3-sidecar-only-eligible` | P3 | attestation.applying_sidecar_retained | permit | none | eligible |
| `p4-no-opening` | P4 | history.opening | deny | H1 | no_window |
| `p4-duplicate-opening` | P4 | history.opening | deny | H1 | contradictory_history |
| `p4-intent-claimed-no-row` | P4 | history.intent | deny | H6 | contradictory_history |
| `p4-intent-row-denied` | P4 | attestation.apply_intent_present | deny | H6 | contradictory_history |
| `p4-existing-revalidation-failed` | P4 | history.terminal | deny | H2 | existing_terminal |
| `p4-repeated-close` | P4 | history.terminal | deny | H2 | existing_terminal |
| `p4-legacy-untyped-terminal` | P4 | history.terminal | deny | H2 | contradictory_history |
| `p4-no-submission` | P4 | history.submission | deny | H5 | contradictory_history |
| `p4-duplicate-submission` | P4 | history.submission | deny | H5 | contradictory_history |
| `p4-staged-at-mismatch` | P4 | attestation.staged_at | deny | H5 | binding_mismatch |
| `p4-apply-audit-no-terminal` | P4 | history.apply_audit | deny | H2 | contradictory_history |
| `p4-receipt-after-opening` | P4 | history.order | deny | H5 | contradictory_history |
| `p4-receipt-other-familiar` | P4 | history.submission.familiar_id | deny | H5 | contradictory_history |
| `p4-close-other-surfaces` | P4 | resource.files_touched | deny | H3 | binding_mismatch |
| `p4-duplicate-intent` | P4 | history.intent | deny | H6 | contradictory_history |
| `p4-intent-before-opening` | P4 | history.order | deny | H6 | contradictory_history |
| `p4-intent-other-event` | P4 | history.intent.event_type | deny | H6 | contradictory_history |
| `p4-intent-detail-missing` | P4 | history.intent.detail | deny | H6 | contradictory_history |
| `p4-other-proposal-terminal` | P4 | history.terminal.proposal_id | permit | none | eligible |
| `p5-explicit-veto` | P5 | history.terminal | deny | H2 | existing_terminal |
| `p5-window-live` | P5 | trusted_now | deny | H4 | window_live |
| `p5-at-deadline` | P5 | trusted_now | permit | none | eligible |
| `p6-evidence-missing` | P6 | attestation.evidence_sha256 | deny | R5 | missing_evidence |
| `p6-evidence-uppercase` | P6 | attestation.evidence_sha256 | deny | R5 | ill_typed |
| `p6-evidence-short` | P6 | attestation.evidence_sha256 | deny | R5 | ill_typed |
| `p6-intent-flag-string` | P6 | attestation.apply_intent_present | deny | R6 | ill_typed |
| `p6-now-not-time` | P6 | trusted_now | deny | H4 | ill_typed |
| `p6-empty-rationale` | P6 | rationale | deny | R5 | missing_evidence |
| `p6-rationale-nbsp` | P6 | rationale | permit | none | eligible |
| `p6-method-automatic` | P6 | attestation.method | deny | R5 | not_owner_ceremony |
| `p6-unknown-eligibility` | P6 | attestation.eligibility | deny | R6 | ill_typed |
| `p6-marker-as-text` | P6 | attestation.store_marker_audit_id | deny | R6 | ill_typed |
| `p6-opening-deadline-ill-typed` | P6 | history.opening.detail.deadline | deny | H4 | ill_typed |
| `auto-recovery` | AUTO | principal | deny | R5 | automatic_recovery |
| `auto-recovery-forged-shape` | AUTO | principal | deny | H7 | automatic_recovery |

## Practical tradeoffs supported by this run

The engines are not ranked, and this run did not measure performance.

- **OPA.** It expressed every rule directly over the raw history, including
  counting, id order, regex and time parsing, with no adapter. Its deny set
  named the expected rule for 40 of 40 expected denials, the most specific
  diagnostics of the three. One rule was wrong in the first version (H6,
  above), and only the paired corpus cases caught it. Its own unit tests
  passed 8 of 8 with the bug present. Built-in errors silently become
  `undefined`, and the idiomatic `trim_space` is Unicode-aware, so a policy
  has to default to deny and test edge input explicitly.
- **Cedar.** Its schema rejected all four ill-typed inputs before
  evaluation, including a marker id spelled as a string, and the `datetime`
  extension handled the time comparisons natively. It cannot count, iterate,
  trim, match a pattern or hold an ordered list, so the counts, the
  exactly-one records, the window encoding and three format checks come from
  the adapter. Those facts sit outside Cedar's analysis and its validator.
  Explicit `forbid` policies expressed vetoes and disqualifiers directly, with
  the deciding policy shown in the native output. A failed positive condition
  is a default deny that names no rule: 26 of 40 expected denials named no
  rule, so Cedar's diagnostics explain the fewest denials.
- **Threads.** It is the only one of the three that also enforces rules
  where the history is written. The `ward_audit` triggers refused 38 of the
  40 expected denials at insert or seed time, in the store itself. That
  covers every history, binding, eligibility and ill-typed case. In 2 of the
  47 cases the store refused the supplied history while seeding, before the
  close was offered (`p4-legacy-untyped-terminal`,
  `p6-opening-deadline-ill-typed`). Two limits follow from the same design:
  - **The store cannot authenticate the owner (a gap).** `p1-non-owner` and
    `auto-recovery-forged-shape` were refused only by the validator's H7, and
    the store alone **permitted** both. In the forged case, a daemon process
    labels its own attestation `owner_command` and names itself as owner.
    Threads cannot tell that daemon from the owner. "Never automatic" is
    therefore Coven's guarantee: Coven must pass the authenticated owner to
    `check_owner_attested_close` and keep the write path owner-only. That
    end-to-end proof awaits the Coven owner command.
  - **Store diagnostics are coarse.** Every R and H refusal in the owner
    trigger raises one message. The validator names the first failing rule
    (`R1`…`R6`, `H1`…`H8`): 35 of 40 expected denials named the expected
    rule, 4 named an earlier failing rule (for example R5 for an attestation
    that does not parse), and 1 named none (the typed API refused the input
    before the validator ran).

  The typed Rust API refuses an unparseable trusted time before the
  validator runs. The adapter reports that refusal as `adapter`, not `H4`.
  The mutations show the layering: removing H2, H6 or H8 from only the
  validator, or only the store trigger, leaves the case denied. Exactly-once
  persistence of an owner close is not tested anywhere yet: it needs the
  Coven owner command and a real daemon run (design record §8), and is
  "requires host integration; untested" for Threads as for OPA and Cedar.
- **All three.** A decision over a supplied snapshot is repeatable across
  restarts (restart replay), and no engine authenticates the owner. For OPA
  and Cedar, exactly-once persistence requires host integration and is
  untested here.

## Results

See [`results/matrix.md`](results/matrix.md), which the run regenerates.
