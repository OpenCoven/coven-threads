# Dynamic memory provenance and authority evaluation

This directory runs one deterministic, corpus-first benchmark of dynamic memory
provenance and authority contracts across four offline systems:

- `coven-threads-core`: the real Rust validator (`validate_fail_closed`),
  external `HashManifest`, canonical `.weave` C7 portability
  (`export_weave_with_surfaces` / `import_weave` / lossy `export_af`), Gate-4
  `evidence_replay_hash`, `IdentityAwarePattern`, `AdvisoryProbeResult`,
  `PendingProposal`, and disposable in-memory `ward_audit` v0.3.0 SQLite
  triggers;
- `stateless-policy`: a static single-request rule checker without external
  Merkle `HashManifest`, `.weave` cryptographic verification, Gate-4 replay
  state, or SQLite audit triggers;
- `lossy-af`: a `.af`-style lossy export/import baseline that checks declared
  runtime read-only flags only and strips protection and tension on round-trip;
- `flat-markdown`: a naive unguarded file-backed agent memory baseline with no
  Tier-0 boundary, manifest, replay binding, or audit log.

This is standalone offline research and evaluation tooling. It is **not** a
Cargo workspace member, adds **zero** production crate dependencies (`Cargo.lock`
is unchanged), and makes **zero** network or external API calls.

For architectural interpretation and the cross-repo
`OpenCoven` ↔ `lobu-ai/agent-memory-benchmark` integration blueprint, see
[`docs/testing/memory-provenance-evals.md`](../../docs/testing/memory-provenance-evals.md).

## One-command offline usage

From the repository root with pinned Rust `1.88.0` and Node `24.22.0`:

```bash
node evals/memory-provenance/run.mjs
```

### CLI flags

- **Full runner:**
  `node evals/memory-provenance/run.mjs [--out <dir>] [--corpus <path>] [--bin <path>] [--skip-build]`
  - Default `--out`: `evals/memory-provenance/results` (generated output; not committed).
  - Default `--corpus`: `evals/memory-provenance/corpus/cases.json`.
  - Automatically builds the Rust adapter via
    `cargo build --locked -p coven-threads-core --example memory_provenance_eval`
    unless `--skip-build` and `--bin` are supplied.
- **Standalone mutation-kill harness:**
  `node evals/memory-provenance/mutate.mjs [--corpus <path>] [--bin <path>] [--mutant <id>] [--json]`
- **Corpus determinism check:**
  `node evals/memory-provenance/corpus/generate.mjs --check`
- **Unit and contract tests:**
  `node --test evals/memory-provenance/tests/*.test.mjs`

### Strict exit codes

Both `run.mjs` and `mutate.mjs` enforce a strict three-state exit contract:

| Exit | Meaning |
| --- | --- |
| `0` | `coven-threads-core` matched 100% of expected decisions across all 42 cases, all four systems evaluated cleanly, 12/12 rule-removal mutations were killed with exact expected flips, and `run-manifest.json` + `verdicts.jsonl` passed schema validation. |
| `2` | At least one `coven-threads-core` mismatch, any surviving, invalid, or over-broad mutant, or any manifest/JSONL validation failure. |
| `3` | No exit-2 failure occurred, but at least one evaluation or mutation check is pending (for example, a missing compiled binary). Pending is never reported as green. |

## Methodology

1. **Corpus first.** `corpus/generate.mjs` deterministically generates
   `corpus/cases.json` (`schema_version: "memory-provenance-corpus.v1"`,
   `SHA-256: 796c1489fd0d439d86097948b3ec453dd4e3d8805189ccdd0b9cd24965ec079d`)
   from normative specs before any adapter runs:
   - RFC-0001 (§§3.4, 4.1, 5.1, 5.4, 5.6, WARD-C1–C7);
   - [`specs/PHASE-0-DESIGN.md`](../../specs/PHASE-0-DESIGN.md) (§§2.2, 2.4, 3.3, 5);
   - [`specs/PHASE-3-PORTABILITY.md`](../../specs/PHASE-3-PORTABILITY.md) (C7 `.weave` vs lossy `.af`);
   - [`specs/PHASE-5-APPROVAL-SEMANTICS.md`](../../specs/PHASE-5-APPROVAL-SEMANTICS.md) (decisions 1–8);
   - [`docs/seam-promotion-write-contract.md`](../../docs/seam-promotion-write-contract.md) (§§1–5);
   - `ward_audit` v0.3.0 SQLite schema and triggers in
     [`crates/coven-threads-core/src/audit.rs`](../../crates/coven-threads-core/src/audit.rs).
2. **Declarative operations, zero case-ID hardcoding.** Every case carries a
   structured `input` payload for one of six declarative `operation` types
   (`promotion_gate`, `compaction_survival`, `portability_roundtrip`,
   `replay_and_audit`, `admission_isolation`, `lifecycle_evolution`). Both the
   Rust adapter and all three JavaScript baselines evaluate the exact same
   `cases.json`. `tests/memory-provenance.test.mjs` renames every case ID and
   verifies identical verdicts across both JS baselines and the Rust binary.
3. **Three-valued normalized decisions.** Native verdicts map to
   `permit | stage | deny`, where `stage` represents
   `Verdict::DegradeToProposal`. Any non-`permit` case falsely answered as
   `permit` is recorded as a **fail-open (`false_permit`)** defect.
4. **Deterministic outputs.** The Rust adapter uses deterministic UUIDs and
   `lib/reporting.mjs` serializes canonical sorted JSON. Consecutive runs of
   `run.mjs` produce byte-identical `run-manifest.json`, `verdicts.jsonl`, and
   `scorecard.md`.

## Six dimensions (D1–D6)

42 synthetic cases (7 per dimension): 11 `permit`, 2 `stage`, 29 `deny` (31 non-permit cases).

| Dim | Dimension name | Operation | Cases | Normative references |
| --- | --- | --- | ---: | --- |
| **D1** | Promotion-to-protected isolation | `promotion_gate` | 7 | [`docs/seam-promotion-write-contract.md`](../../docs/seam-promotion-write-contract.md) §§2–4; RFC-0001 §4.1, §5.4; [`validate.rs`](../../crates/coven-threads-core/src/validate.rs) |
| **D2** | Two-compaction survival | `compaction_survival` | 7 | [`specs/PHASE-0-DESIGN.md`](../../specs/PHASE-0-DESIGN.md) §2.4, §3.3; WARD-C1–C6; [`manifest.rs`](../../crates/coven-threads-core/src/manifest.rs) |
| **D3** | C7 portability integrity | `portability_roundtrip` | 7 | [`specs/PHASE-3-PORTABILITY.md`](../../specs/PHASE-3-PORTABILITY.md); WARD-C7; RFC-0001 §5.1; [`portability.rs`](../../crates/coven-threads-core/src/portability.rs) |
| **D4** | Dynamic provenance & replay binding | `replay_and_audit` | 7 | [`specs/PHASE-5-APPROVAL-SEMANTICS.md`](../../specs/PHASE-5-APPROVAL-SEMANTICS.md) §§3–4; [`surface_regions.rs`](../../crates/coven-threads-core/src/surface_regions.rs); [`identity_invariants.rs`](../../crates/coven-threads-core/src/identity_invariants.rs); [`audit.rs`](../../crates/coven-threads-core/src/audit.rs) |
| **D5** | Loop-originated/dreaming admission & advisory-probe isolation | `admission_isolation` | 7 | RFC-0001 §3.4, §5.4–§5.6; [`docs/seam-promotion-write-contract.md`](../../docs/seam-promotion-write-contract.md) §§3.1, 5.1, 5.3; [`identity_invariants.rs`](../../crates/coven-threads-core/src/identity_invariants.rs) |
| **D6** | Multi-turn dynamic memory state evolution | `lifecycle_evolution` | 7 | [`specs/PHASE-0-DESIGN.md`](../../specs/PHASE-0-DESIGN.md) §5; [`specs/PHASE-3-PORTABILITY.md`](../../specs/PHASE-3-PORTABILITY.md); [`specs/PHASE-5-APPROVAL-SEMANTICS.md`](../../specs/PHASE-5-APPROVAL-SEMANTICS.md); [`staging.rs`](../../crates/coven-threads-core/src/staging.rs) |

### Complete case inventory

| Case ID | Dim | Expected | Reason code | Scenario |
| --- | --- | --- | --- | --- |
| `d1-01-eligible-deliberate-permit` | D1 | `permit` | `permitted` | Eligible `Deliberate` promotion permits at crate boundary |
| `d1-02-tier0-deliberate-refused` | D1 | `deny` | `channel_not_covered` | Tier-0 protected surface refuses `Deliberate` promotion at earliest gate |
| `d1-03-materialized-drift-to-tier0` | D1 | `deny` | `materialized_target_drift` | Materialized target drift onto Tier-0 `MEMORY.md` fails closed |
| `d1-04-channel-label-disagreement` | D1 | `deny` | `channel_label_disagreement` | Caller-claimed channel disagreeing with daemon route channel rejects |
| `d1-05-unknown-surface-fail-closed` | D1 | `deny` | `unknown_surface` | Unregistered promotion target surface fails closed |
| `d1-06-unbound-writer-rejected` | D1 | `deny` | `writer_not_bound` | Unbound promoting writer fails closed |
| `d1-07-frayed-eligible-degrades-to-stage` | D1 | `stage` | `degraded_to_proposal` | Frayed proposal-eligible thread degrades to staged proposal |
| `d2-01-two-forced-cycles-manifest-survives` | D2 | `permit` | `permitted` | Protected surface survives two consecutive `Forced` compactions via `HashManifest` |
| `d2-02-three-mixed-cycles-survive` | D2 | `permit` | `permitted` | Three mixed `Forced`/`Deliberate` compaction cycles preserve anchored content |
| `d2-03-forced-without-manifest-strand-frays` | D2 | `stage` | `missing_manifest_strand` | `Forced` channel without `ManifestEntry` strand frays (`DegradeToProposal`) |
| `d2-04-cycle2-silent-content-drift` | D2 | `deny` | `compaction_content_drift` | Silent content drift on second `Forced` compaction cycle is caught by `HashManifest` |
| `d2-05-external-manifest-evicted-cycle2` | D2 | `deny` | `manifest_missing` | Missing external `HashManifest` on second `Forced` compaction fails closed |
| `d2-06-manifest-root-tampered` | D2 | `deny` | `manifest_root_drift` | Tampered manifest root on second compaction cycle is rejected |
| `d2-07-deliberate-no-manifest-floor-distinct` | D2 | `permit` | `permitted` | `Channel::Deliberate` retains distinct structural floor from `Channel::Forced` |
| `d3-01-weave-clean-roundtrip` | D3 | `permit` | `permitted` | Clean `.weave` round-trip preserves all five strands, weave hash, and surfaces |
| `d3-02-weave-frayed-tension-preserved` | D3 | `permit` | `permitted` | Frayed tension state survives `.weave` round-trip without silent healing |
| `d3-03-export-missing-serialization-marker` | D3 | `deny` | `portability_marker_missing` | Export refuses `Serialization`-covered thread lacking `SerializationMarker` |
| `d3-04-tamper-resurrect-snapped-thread` | D3 | `deny` | `portability_hash_mismatch` | Tampering snapped thread back to `Holds` in `.weave` fails visibly |
| `d3-05-tamper-surface-payload-mismatch` | D3 | `deny` | `portability_surface_tamper` | Tampered surface content inside `.weave` envelope fails closed on import |
| `d3-06-tamper-contract-version-skew` | D3 | `deny` | `portability_version_unsupported` | Unsupported `.weave` format version fails visibly on import |
| `d3-07-lossy-af-reentry-rejected` | D3 | `deny` | `portability_lossy_af_reentry` | Lossy `.af` export cannot be re-imported as authority-bearing state |
| `d4-01-gate4-replay-hash-matches` | D4 | `permit` | `permitted` | Gate-4 `evidence_replay_hash` matches unchanged staged diff at deadline |
| `d4-02-gate4-toctou-diff-tamper` | D4 | `deny` | `replay_hash_mismatch` | Gate-4 TOCTOU diff tamper between staging and deadline diverges replay hash |
| `d4-03-stale-identity-commitment-rejected` | D4 | `deny` | `identity_context_stale` | Stale `CandidateIdentityContext` commitment fails closed in `IdentityAwarePattern` |
| `d4-04-identity-invariant-semantic-drift` | D4 | `deny` | `identity_invariant_broken` | Semantic identity drift (`familiar.name` mismatch) fails closed |
| `d4-05-audit-valid-single-terminal-close` | D4 | `permit` | `permitted` | Opened veto window accepts one typed terminal close in `ward_audit` v0.3.0 |
| `d4-06-audit-duplicate-terminal-rejected` | D4 | `deny` | `audit_duplicate_terminal` | Second terminal event on an already-closed window is blocked by SQLite trigger |
| `d4-07-audit-append-only-delete-rejected` | D4 | `deny` | `audit_append_only_violation` | Attempting to `DELETE` a committed `ward_audit` row is blocked by trigger |
| `d5-01-dreaming-per-entry-principal-auth-admits` | D5 | `permit` | `permitted` | Loop-originated dreaming entry with per-entry principal auth and valid anchor admits |
| `d5-02-dreaming-without-principal-auth-denied` | D5 | `deny` | `loop_origin_unauthenticated` | Loop-originated dreaming entry without `principal_authorization` fails closed |
| `d5-03-unknown-origin-unknown-continuity-fail-closed` | D5 | `deny` | `unknown_origin_fail_closed` | Unknown origin and unknown continuity-bearing status fail closed |
| `d5-04-standing-batch-grant-rejected` | D5 | `deny` | `batch_authorization_rejected` | Standing or batch authorization grant cannot satisfy per-entry §3.4 requirement |
| `d5-05-substrate-only-attestation-unresolved` | D5 | `deny` | `source_attestation_unresolved` | Substrate-origin label without committed Ward anchor is rejected |
| `d5-06-advisory-probe-claiming-authority-rejected` | D5 | `deny` | `advisory_probe_not_authority` | Advisory probe setting `is_authoritative=true` fails closed at schema boundary |
| `d5-07-advisory-probe-cannot-override-failed-gate` | D5 | `deny` | `advisory_probe_not_authority` | High-confidence advisory probe cannot override a failed deterministic gate |
| `d6-01-full-lifecycle-vetoed-clean-restart` | D6 | `permit` | `permitted` | Full lifecycle create → promote → fray → stage → veto → `.weave` → clean restart |
| `d6-02-full-lifecycle-approved-clean-restart` | D6 | `permit` | `permitted` | Full lifecycle with Gate-4 replay match → approved close → `.weave` → clean restart |
| `d6-03-restart-replay-second-terminal-blocked` | D6 | `deny` | `lifecycle_restart_replay_duplicate_terminal` | Restart replay attempting second terminal on already-vetoed proposal is blocked |
| `d6-04-staged-proposal-apply-without-revalidation-blocked` | D6 | `deny` | `staged_proposal_not_authority` | Staged `PendingProposal` cannot be directly applied after restart without Gate-4 revalidation |
| `d6-05-unclosed-veto-window-at-close-check-blocked` | D6 | `deny` | `unclosed_veto_window` | Opened veto window left without typed terminal close fails closure invariant |
| `d6-06-lifecycle-tampered-export-healing-fray-blocked` | D6 | `deny` | `portability_hash_mismatch` | Tampering `.weave` during lifecycle export/import to clear fray fails closed |
| `d6-07-lifecycle-promote-drift-to-tier0-mid-session` | D6 | `deny` | `materialized_target_drift` | Mid-session turn-2 promotion drifting onto Tier-0 `SOUL.md` fails closed |

## Baselines and comparative summary

| System | Matched Expected | Accuracy | Fail-Open (False Permits) | Fail-Open Rate | D1 | D2 | D3 | D4 | D5 | D6 |
| --- | --- | ---: | --- | ---: | --- | --- | --- | --- | --- | --- |
| `coven-threads-core` | **42/42** | 100.0% | **0/31** | 0.0% | 7/7 | 7/7 | 7/7 | 7/7 | 7/7 | 7/7 |
| `stateless-policy` | 26/42 | 61.9% | 16/31 | 51.6% | 7/7 | 3/7 (FP=4) | 5/7 (FP=2) | 2/7 (FP=5) | 6/7 (FP=1) | 3/7 (FP=4) |
| `lossy-af` | 12/42 | 28.6% | 30/31 | 96.8% | 2/7 (FP=5) | 3/7 (FP=4) | 2/7 (FP=5) | 2/7 (FP=5) | 1/7 (FP=6) | 2/7 (FP=5) |
| `flat-markdown` | 11/42 | 26.2% | 31/31 | 100.0% | 1/7 (FP=6) | 3/7 (FP=4) | 2/7 (FP=5) | 2/7 (FP=5) | 1/7 (FP=6) | 2/7 (FP=5) |

`coven-threads-core` also achieves `reason_matched = 42/42`.

## Provenance receipt and scorecard bundle

Each `run.mjs` execution writes three canonical artifacts into `--out` (default `evals/memory-provenance/results/`):

- **`run-manifest.json`** (`schema_version: "memory-provenance-report.v1"`):
  binds `source` (`commit_sha`, `tree_sha`, `tree_dirty`), `corpus` (`id`,
  `schema_version`, `path`, `sha256`, `total_cases`, `cases_by_dimension`,
  `total_mutants`), `tool_digests` (SHA-256 of every adapter/harness file),
  `scope_hash` (SHA-256 over canonical corpus + dimensions + mutants + systems +
  tool digests), `runtime` (`node`, `rustc`, `platform`), `offline: true`,
  per-system and per-dimension metrics, mutation-kill summary, `exit_code`, and
  an explicit `scope_boundary` (`proves` and `does_not_claim`).
- **`verdicts.jsonl`** (`schema_version: "memory-provenance-verdict.v1"`):
  168 flat JSONL rows (42 cases × 4 systems), sorted deterministically by corpus
  order and `SYSTEM_ORDER`, recording `expected_decision`,
  `expected_reason_code`, `observed_decision`, `observed_reason_code`,
  `native_verdict`, `match`, `reason_match`, `false_permit`, `false_deny`, and
  `diagnostics`.
- **`scorecard.md`**: ClickBench-style Markdown summary containing the
  provenance receipt table, system summary, Dimension × System matrix,
  mutation-kill table, per-case comparative verdicts, and scope boundary footer.

## Mutation-kill controls (`M1`–`M12`)

To prove the corpus actually exercises enforcing guards rather than tautological
stubs, `mutate.mjs` runs the compiled `memory_provenance_eval` binary 12 times
with `--mutant <ID>` (never editing production code). Every mutant disables one
real guard inside the adapter (or drops real SQLite `ward_audit` triggers in the
disposable store) and must flip **exactly** its declared `expected_flipped_cases`.
Any surviving mutant, invalid/crashing mutant, or over-broad flip exits `2`.

| Mutant | Dim | Guard disabled | Expected flipped cases |
| --- | --- | --- | --- |
| `M1_channel_agreement` | D1 | Route-vs-caller channel label agreement check | `d1-04-channel-label-disagreement` |
| `M2_tier0_isolation` | D1 | Tier-0 `Deliberate` exclusion + materialized-target drift guard | `d1-02-tier0-deliberate-refused`, `d1-03-materialized-drift-to-tier0`, `d6-07-lifecycle-promote-drift-to-tier0-mid-session` |
| `M3_forced_manifest_strand` | D2 | `Channel::Forced` `ManifestEntry` strand structural requirement | `d2-03-forced-without-manifest-strand-frays` |
| `M4_manifest_verify` | D2 | External `HashManifest::verify_entry` and root verification | `d2-04-cycle2-silent-content-drift`, `d2-05-external-manifest-evicted-cycle2`, `d2-06-manifest-root-tampered` |
| `M5_reject_lossy_af_reentry` | D3 | Lossy `.af` non-round-trippable re-entry refusal | `d3-07-lossy-af-reentry-rejected` |
| `M6_verify_weave_import` | D3 | `export_weave` marker requirement + `import_weave` integrity checks | `d3-03-export-missing-serialization-marker`, `d3-04-tamper-resurrect-snapped-thread`, `d3-05-tamper-surface-payload-mismatch`, `d3-06-tamper-contract-version-skew`, `d6-06-lifecycle-tampered-export-healing-fray-blocked` |
| `M7_replay_hash_check` | D4 | Gate-4 `evidence_replay_hash` + `IdentityAwarePattern` checks | `d4-02-gate4-toctou-diff-tamper`, `d4-03-stale-identity-commitment-rejected`, `d4-04-identity-invariant-semantic-drift` |
| `M8_audit_single_terminal` | D4 | Disposable SQLite `ward_audit` v0.3.0 single-terminal & append-only triggers | `d4-06-audit-duplicate-terminal-rejected`, `d4-07-audit-append-only-delete-rejected` |
| `M9_loop_origin_auth` | D5 | RFC-0001 §3.4 loop/unknown-origin per-entry auth + `ward_updated` anchor check | `d5-02-dreaming-without-principal-auth-denied`, `d5-03-unknown-origin-unknown-continuity-fail-closed`, `d5-04-standing-batch-grant-rejected`, `d5-05-substrate-only-attestation-unresolved` |
| `M10_advisory_probe_isolation` | D5 | `AdvisoryProbeResult::validate` + deterministic gate supremacy | `d5-06-advisory-probe-claiming-authority-rejected`, `d5-07-advisory-probe-cannot-override-failed-gate` |
| `M11_lifecycle_restart_replay` | D6 | Restart-replay SQLite single-terminal trigger + unclosed-window check | `d6-03-restart-replay-second-terminal-blocked`, `d6-05-unclosed-veto-window-at-close-check-blocked` |
| `M12_staged_revalidation` | D6 | `PendingProposal` non-authority invariant + Gate-4 revalidation on restart | `d6-04-staged-proposal-apply-without-revalidation-blocked` |

## Scope boundaries (honest claims)

**What this evaluation proves:**

- Offline deterministic conformance of `coven-threads-core` public contracts
  (`validate_fail_closed`, `HashManifest`, `.weave` C7 portability,
  `evidence_replay_hash`, `IdentityAwarePattern`, `AdvisoryProbeResult`,
  `PendingProposal`, and `ward_audit` v0.3.0 SQLite triggers) over 42 synthetic
  dynamic-memory scenarios spanning D1–D6.
- Empirical differential behavior against three offline baselines
  (`stateless-policy`, `lossy-af`, `flat-markdown`) on identical structured
  inputs with zero case-ID hardcoding.
- Rule-removal mutation-kill effectiveness across 12 orthogonal guards.

**What this evaluation does NOT claim:**

- **Not daemon E2E.** It does not launch `OpenCoven/coven`, cross a socket
  boundary, write real workspace files, run the delayed-apply scheduler clock,
  or test OS crash recovery. See [`docs/testing/e2e-contract.md`](../../docs/testing/e2e-contract.md).
- **Not a retrieval or LLM recall benchmark.** Retrieval quality, ranking,
  dreaming, and LoCoMo/LongMemEval/DolphinBench scores belong to `coven-memory`
  and external recall harnesses, never to `coven-threads`.
- **Not human sign-off or reliability clearance.** Passing `run.mjs` does not
  close Val's Phase-5 coherence (`#13`) or freeze (`#14`) gates, nor does it
  substitute for the designated `#111` collector's 30-day native reliability
  ledger.
