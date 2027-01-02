# Code map

Which test exercises the change you are making? Find the public type below, then follow the [change recipes](#change-recipes) to the narrowest check.

Read [`AGENTS.md`](../../AGENTS.md) first for ownership, normative precedence and the R4 rules. This page is a map, not a contract: when it disagrees with a spec, a public type or a test, those win. Fix the map.

`node scripts/code-map-check.mjs` fails when this map drifts. It checks that every Rust source, test and example, every script, and every protected path in [`agent/manifest.yaml`](../../agent/manifest.yaml) is listed here, and that every path listed here exists.

Section references written as a bare `§` point into [`specs/PHASE-0-DESIGN.md`](../../specs/PHASE-0-DESIGN.md).

## Castle writer coverage

Use the [writer inventory](../reviews/2026-12-16-castle-writers.json) and [rehearsal](../testing/requalification-runbook.md#castle-writer-rehearsal) to trace Coven’s `api.rs` and `host_sync.rs` through Host’s `peer.rs`, `client/reconcile.rs` and `folder.rs`. Run the [census](../../scripts/castle-census.py) against a committed Coven revision. Keep daemon ownership checks and content exclusions in their owning repositories.

## Repository layout

| Path | What it is | Who may change it |
|---|---|---|
| `crates/coven-threads-core` | The validator crate the Coven daemon imports. | R4: see [AGENTS.md § R4 change rules](../../AGENTS.md#r4-change-rules) |
| `crates/coven-threads-authority-model` | Bounded verification pilot of the automation-authority lifecycle (#95). Not imported by Coven. | ordinary review |
| `profiles/automation-authority/v1` | The portable Automation Authority Profile v1: schemas, the Node reference validator, and 146 conformance vectors. | protected; any change also updates the Rust port |
| `specs/` | Frozen or active decision records. Normative. | protected; change control (see the recipe below) |
| `rfcs/` | Proposals that have not been adopted as specs. | ordinary review |
| `docs/` | Explanatory documentation, dated records, plans. Descriptive, never normative. | ordinary review; `docs/reviews/` records are immutable |
| `e2e/` | The pinned Coven revision and native daemon scenarios. | protected |
| `scripts/` | Gates, guards, differentials and evidence tooling, with tests in `scripts/tests/`. | ordinary review |
| `comparison/` | An executable comparison of the owner-attested close contract with Open Policy Agent and Cedar (#144). Not a workspace member and not a production dependency. | ordinary review |
| `evals/memory-provenance/` | Offline ClickBench-style dynamic-memory provenance and authority evaluation (42 synthetic cases across D1–D6, 3 baselines, 12 mutation-kill controls). Not a workspace member and not a production dependency. | ordinary review |
| `website/` | The documentation site rendered from `docs/`. | ordinary review |
| `slides/` | The community explainer deck and the pinned Mermaid toolchain. | ordinary review |
| `.github/workflows/` | CI. | protected |
| `agent/manifest.yaml` | Bootstrap, verification and risk contract for agents. | protected |

## `coven-threads-core`

The crate root, [`lib.rs`](../../crates/coven-threads-core/src/lib.rs), states the line-one property: Gate 4 fails closed (RFC-0001 §5.4).

| Module | Purpose | Key public items | Spec | Protected |
|---|---|---|---|---|
| `crates/coven-threads-core/src/validate.rs` | The single gate entry point the daemon calls. | `validate`, `validate_fail_closed`, `MutationRequest`, `Verdict`, `RejectReason` | §1, §5; RFC-0001 §5.1, §5.4 | yes |
| `crates/coven-threads-core/src/weave.rs` | The enforced pattern of threads across a familiar. | `Weave`, `WeaveRecord`, `WeaveError` | §2.2, §4 | no |
| `crates/coven-threads-core/src/thread.rs` | One authority relationship, surface → writer, and its tension state. | `Thread`, `TensionState` | §2.1, §2.4, §4 | no |
| `crates/coven-threads-core/src/strand.rs` | Fibers inside a thread. | `Strand`, `StrandKind`, `HashAlgo`, `SigKind` | §2.3, §4 | no |
| `crates/coven-threads-core/src/channel.rs` | The four channels of load and the strands each requires. | `Channel`, `Channel::required_strand_kinds` | §2.4 | no |
| `crates/coven-threads-core/src/pattern.rs` | The authoritative pattern predicate; descriptors are derived, never enforced on. | `PatternPredicate`, `PatternDescriptor`, `StrandRequirement`, `WeaveCoherence` | §2.2, §3.3.1, §4 | no |
| `crates/coven-threads-core/src/fray.rs` | Failure taxonomy for `Thread::holds_under`. | `FrayOrSnap`, `FrayReason`, `SnapReason` | §2.3, §4, §5 | no |
| `crates/coven-threads-core/src/manifest.rs` | Hash manifests for `Channel::Forced` and `weave_hash`. | `HashManifest`, `merkle_root`, `manifest_entry_hash` | §2.4, §4 | no |
| `crates/coven-threads-core/src/ids.rs` | Newtype identifiers. | ID newtypes | §4 | no |
| `crates/coven-threads-core/src/identity_invariants.rs` | Identity invariant compilation and predicates. | `IdentityInvariantSet`, `IdentityAwarePattern`, `AdvisoryProbes` | §2.3, §3.2; RFC-0001 §5.4 | yes |
| `crates/coven-threads-core/src/surface_regions.rs` | Surface-region predicates and Gate-4 evidence replay. | `SurfaceRegionPredicate`, `SurfaceRegionRegistry`, `evidence_replay_hash` | §2.2, §3.3 | yes |
| `crates/coven-threads-core/src/approval.rs` | Phase-5 approval paths, veto windows and typed closes. | `ApprovalPath`, `ApprovalPathKind`, `VetoWindow`, `WindowCloseReason`, `OwnerAttestation`, `UnresolvedEligibility` | [PHASE-5-APPROVAL-SEMANTICS](../../specs/PHASE-5-APPROVAL-SEMANTICS.md) | yes |
| `crates/coven-threads-core/src/staging.rs` | `DegradeToProposal` staging records. | `PendingProposal`, `StagedEdit`, `StagedContents` | §5 | yes |
| `crates/coven-threads-core/src/audit.rs` | The `ward_audit` record and the SQLite schema and migration contract. | `WardAuditRecord`, `AuditEventType`, `WARD_AUDIT_SCHEMA_SQL`, `WARD_AUDIT_MIGRATION_V030_SQL`, `check_owner_attested_close` | §3.4; RFC-0001 §5.6 | yes |
| `crates/coven-threads-core/src/portability.rs` | `.weave` export and import, and the lossy one-way `.af` export. | `PortableWeave`, `export_weave`, `export_af`, `from_json_bytes` | [PHASE-3-PORTABILITY](../../specs/PHASE-3-PORTABILITY.md); §3.3 | yes |
| `crates/coven-threads-core/src/lib.rs` | Crate root and module list. | — | — | no |

### `automation_authority`

A port of the profile's reference validator, [`validator.mjs`](../../profiles/automation-authority/v1/validator.mjs). Each module names the reference function it ports. A change to a reference function or to a vector updates the port in the same pull request.

| Module | Ports |
|---|---|
| `crates/coven-threads-core/src/automation_authority/mod.rs` | the public surface, `AuthorityError`, `AuthorityResult` |
| `crates/coven-threads-core/src/automation_authority/json.rs` | `StrictJsonParser` → `strict_parse_json` |
| `crates/coven-threads-core/src/automation_authority/canonical.rs` | `canonicalize`, domain-separated digests |
| `crates/coven-threads-core/src/automation_authority/shape.rs` | shape checks, with the reference's codes |
| `crates/coven-threads-core/src/automation_authority/keys.rs` | `normalizeKeyring`, signatures, signing |
| `crates/coven-threads-core/src/automation_authority/proposal.rs` | `validateProposal` |
| `crates/coven-threads-core/src/automation_authority/request.rs` | `validateAuthorizationRequest`, adoption |
| `crates/coven-threads-core/src/automation_authority/approval.rs` | `validateApproval` |
| `crates/coven-threads-core/src/automation_authority/lifecycle.rs` | `validateLifecycleEvent`, `applyLifecycleEvent`, chain verification |
| `crates/coven-threads-core/src/automation_authority/evaluate.rs` | `evaluateAuthorization`, `decisionBase` |
| `crates/coven-threads-core/src/automation_authority/decision.rs` | `validateDecision`, `verifyDecisionBundle`, `consumeDecision` |
| `crates/coven-threads-core/src/automation_authority/snapshot.rs` | `validateConsumptionSnapshot` |
| `crates/coven-threads-core/src/automation_authority/dispatch.rs` | `validateDispatchSnapshot`, final dispatch verification |
| `crates/coven-threads-core/src/automation_authority/evidence.rs` | `authorizeEvidenceRead` |

### Tests and examples

| Path | What it proves |
|---|---|
| `crates/coven-threads-core/tests/rfc0001_s5_conformance.rs` | RFC-0001 §5 conformance, mirrored in Rust. |
| `crates/coven-threads-core/tests/c7_roundtrip.rs` | The C7 `.weave` round trip (Phase 3, §3.3 invariant 4). |
| `crates/coven-threads-core/tests/phase5_retired_ward_corpus.rs` | The public synthetic retired-Ward corpus generator. |
| `crates/coven-threads-core/tests/support/phase5_retired_ward_corpus.rs` | Shared corpus support for the test above and its generator. |
| `crates/coven-threads-core/tests/automation_authority_vectors.rs` | All 146 profile vectors against the Rust port. |
| `crates/coven-threads-core/tests/automation_authority_signer_checks.rs` | Request signer role and canonical signature encoding refusals, each failing if its check is removed. |
| `crates/coven-threads-core/tests/automation_authority_request_refusals.rs` | Request, decision and proposal refusals no vector reaches, each failing if its check is removed. |
| `crates/coven-threads-core/tests/automation_authority_dispatch_refusals.rs` | Approval, consumption-snapshot and dispatch refusals no vector reaches, each failing if its check is removed. |
| `crates/coven-threads-core/tests/automation_authority_lifecycle_refusals.rs` | Lifecycle chain, approval-binding, disposition and signer-role refusals, each failing if its check is removed. |
| `crates/coven-threads-core/tests/automation_authority_evidence_refusals.rs` | Evidence-read refusals: reader, subject, sensitivity, retention, interval and time. |
| `crates/coven-threads-core/tests/support/automation_authority.rs` | Test keyring and re-signing support for the refusal tests. |
| `crates/coven-threads-core/tests/promotion_seam_conformance.rs` | [The promotion seam contract](../seam-promotion-write-contract.md) §§2–5 mapped to public contracts. |
| `crates/coven-threads-core/tests/output_format_region.rs` | Closed output-format regions never confer authority over other content. |
| `crates/coven-threads-core/tests/owner_attested_close.rs` | The owner-attested `recovery_unresolved` close and the `current_v030` schema: rules R1–R6 and H1–H8 of the [design record](../reviews/2026-12-06-owner-attested-close.md), migration, re-run and refusing rollback. |
| `crates/coven-threads-core/tests/owner_attested_close_review.rs` | Regressions from the two independent reviews of that close, checked in the validator and in the store triggers wherever both layers can decide. |
| `crates/coven-threads-core/tests/portability_refusals.rs` | Surface payloads and authority edits that `.weave` export and import refuse. |
| `crates/coven-threads-core/tests/merkle_golden.rs` | Merkle roots against values computed by a separate BLAKE3 implementation. |
| `crates/coven-threads-core/tests/audit_user_version.rs` | The v0.3.0 audit migration and rollback leave `PRAGMA user_version` alone. |
| `crates/coven-threads-core/tests/closed_names.rs` | Unknown channel and hash-algorithm names are refused when read. |
| `crates/coven-threads-core/tests/verdict_audit_record.rs` | Verdict audit records carry no `diff_hash`. |
| `crates/coven-threads-core/tests/phase5_coherence_trace.rs` | Phase-5 coherence criteria 1, 2, 5, 7 and 8: all eight §6 design defaults, descriptor-ignored enforcement, reachable/stale/unreachable Gate-4 approval-path matrix, four-region replay-hash and 6×3 close-reason rules, 4×4 label/variant cross-product and side-by-side advisory-probe isolation. |
| `crates/coven-threads-core/tests/core_api_coverage.rs` | Public API, `Display`/`Debug`/`Default` trait implementations and refusal-rule helpers across `ids`, `fray`, `weave`, `manifest`, `surface_regions`, `approval` and `audit` (#109). |
| `crates/coven-threads-core/examples/automation_authority_batch.rs` | Answers differential cases in one process, for `scripts/automation-authority-differential.mjs`. |
| `crates/coven-threads-core/examples/automation_authority_keyring_batch.rs` | The ordered-keyring companion batch. |
| `crates/coven-threads-core/examples/generate_phase5_retired_ward_corpus.rs` | Emits the retired-Ward corpus as canonical JSON. |
| `crates/coven-threads-core/examples/owner_attested_close_eval.rs` | The Threads adapter for the engine comparison: evaluates each case in the validator and in a fresh v0.3.0 store, for `node comparison/run.mjs`. |
| `crates/coven-threads-core/examples/memory_provenance_eval.rs` | Offline Threads adapter for `evals/memory-provenance/`: evaluates D1–D6 dynamic-memory provenance scenarios against `validate_fail_closed`, `HashManifest`, `.weave` C7 portability, Gate-4 replay/identity invariants, and disposable v0.3.0 `ward_audit` SQLite triggers, for `node evals/memory-provenance/run.mjs`. |

Unit tests live beside the code in each module (`#[cfg(test)]`).

## `coven-threads-authority-model`

| Path | What it is |
|---|---|
| `crates/coven-threads-authority-model/src/lib.rs` | Crate root for the bounded verification pilot. |
| `crates/coven-threads-authority-model/src/lifecycle.rs` | A small, pure model of the approval lifecycle. |
| `crates/coven-threads-authority-model/src/decision.rs` | The at-most-once adoption and consumption layers. |
| `crates/coven-threads-authority-model/src/explore.rs` | Exhaustive bounded exploration of the lifecycle. |
| `crates/coven-threads-authority-model/src/kani.rs` | Kani harnesses, compiled only under `cargo kani`. See the [one-time measurement](../reviews/2026-11-28-kani-measurement.md). |
| `crates/coven-threads-authority-model/tests/explore.rs` | Runs the exhaustive exploration. |
| `crates/coven-threads-authority-model/tests/differential.rs` | Compares the model with `automation_authority`. |

## Automation Authority Profile v1

| Path | What it is |
|---|---|
| `profiles/automation-authority/v1/manifest.json` | Operations, outcomes and the vector list. |
| `profiles/automation-authority/v1/validator.mjs` | The Node reference validator. |
| `profiles/automation-authority/v1/schemas/` | JSON Schemas for each artifact. |
| `profiles/automation-authority/v1/vectors/` | The 146 conformance vectors. |
| `profiles/automation-authority/v1/keyring.json` | The synthetic test keyring. |
| `profiles/automation-authority/v1/run-vectors.mjs` | Runs every vector against the reference validator. |
| `profiles/automation-authority/v1/tools/generate-vectors.mjs` | Regenerates vectors. |
| `profiles/automation-authority/v1/tests/` | Node tests for the profile. |

The contract is [`specs/AUTOMATION-AUTHORITY-PROFILE-v1.md`](../../specs/AUTOMATION-AUTHORITY-PROFILE-v1.md), explained in [automation-authority-profile.md](../automation-authority-profile.md).

## Scripts

| Script | What it does | Run by |
|---|---|---|
| `scripts/agent-bootstrap.sh` | Checks prerequisites and fetches the only allowed downloads (pinned gitleaks, website dependencies). | you, once per clone |
| `scripts/agent-check.sh` | The fast and full gates. | you; CI `quality_checks` |
| `scripts/castle-census.py` | Records dispatch headers, tracked source blobs, writer leads and audit insert lines at a full Coven commit. | [Castle writer rehearsal](../testing/requalification-runbook.md#castle-writer-rehearsal) |
| `scripts/check-ci-pins.mjs` | Every external action pinned by SHA; the Rust and Node versions match the repository pins. | the gates |
| `scripts/privacy-guard.mjs` | Blocks home paths, session keys, phone numbers and similar in the git index. | the gates; CI `privacy` (required) |
| `scripts/secret-guard.mjs` | Runs the pinned gitleaks over the index and history. | the gates when gitleaks is present; CI `secrets` (required) |
| `scripts/install-gitleaks.sh` | Installs the checksum-pinned gitleaks. | bootstrap; CI `secrets` |
| `scripts/authority-differential-matrix.sh` | Builds the batch examples and runs both differentials in debug or release, in both `serde_json` modes. | the gates; CI `quality_checks`, `authority_release` |
| `scripts/automation-authority-differential.mjs` | Compares the Rust port with the reference over every vector, with text-level rewrites. | the matrix script |
| `scripts/automation-authority-keyring-differential.mjs` | The ordered-keyring companion differential. | the matrix script |
| `scripts/daemon-compatibility.mjs` | Reads and validates `e2e/compatibility.toml`, prints the pinned Coven ref, and checks a Coven checkout against it. | CI `daemon-compatibility.yml`, `daemon-reliability.yml` |
| `scripts/run-daemon-canary.mjs` | Proves the local Cargo override is active, then runs Coven's Threads E2E targets against this checkout. | CI `daemon-compatibility.yml`, `daemon-observation.yml` |
| `scripts/run-daemon-reliability.mjs` | The native three-OS reliability matrix runner. | CI `daemon-reliability.yml` |
| `scripts/retain-daemon-evidence.mjs` | Archives exact native attempts (#110). | maintainer; see [daemon evidence retention](../testing/daemon-evidence-retention.md) |
| `scripts/replay-daemon-evidence.mjs` | Counts opened windows and their closes in retained journeys, offline. | anyone; see [daemon evidence replay](../testing/daemon-evidence-replay.md) |
| `scripts/verify-daemon-recovery.mjs` | Compares reviewed recovery histories with original manual-dispatch evidence offline (#91, #31), bound to the inventory frozen in `scripts/lib/daemon-recovery-inventory-36ca01e9.json`. | anyone following the [recovery review](../testing/daemon-evidence-replay.md#review-recovery-evidence-at-the-36ca01e9-pin) |
| `scripts/compare-daemon-recovery.mjs` | Checks committed daemon evidence against reviewed producer profiles and compares ordered histories. | [Offline procedure and route matrix](../testing/recovery-comparison.md) |
| `scripts/qualify-daemon-window.mjs` | Qualifies the #111 window from retained evidence. | the designated collector; see [the 30-day ledger](../testing/native-daemon-window.md) |
| `scripts/retain-nextest-evidence.mjs` | Retains core Nextest telemetry (#110). | maintainer; see [Nextest retention](../testing/nextest-evidence-retention.md) |
| `scripts/nextest_census.py` | Discovers and verifies retained CI runs for the Nextest retention census. | maintainer; see [Nextest retention](../testing/nextest-evidence-retention.md) |
| `scripts/measure-rust-coverage.mjs` | Source-bound coverage measurement (#109). | CI `coverage` (informational) |
| `scripts/code-map-check.mjs` | Fails when this map drifts. | the gates, through `scripts/tests/code-map-check.test.mjs` |
| `scripts/docs-check.mjs` | Fails on broken links, anchors or unindexed docs. | the gates, through `scripts/tests/docs-check.test.mjs` |
| `scripts/worktree-audit.mjs` | Read-only worktree and branch inventory. | you; see [worktrees and branches](../contributing/worktrees-and-branches.md) |

Shared helpers live in `scripts/lib/`, and every script's tests in `scripts/tests/`. The gates run `node --test scripts/tests/*.test.mjs`.

## Documentation tooling

| Path | What it does | Run by |
|---|---|---|
| `docs/design/coven-tokens.json` | Pinned snapshot of the OpenCoven brand tokens (`--oc-*`); the only source of color for diagrams, website and deck. | read by the two tools below and `scripts/tests/coven-design.test.mjs` |
| `docs/design/extract-tokens.mjs` | Rewrites the snapshot from an `OpenCoven/ui` commit. | you, when adopting a newer upstream profile |
| `docs/diagrams/build-theme.mjs` | Writes `docs/diagrams/mermaid-config.json` and each source's generated `classDef` block; `--check` fails on drift, color literals or contrast. | you; the gates through `scripts/tests/coven-design.test.mjs` |
| `docs/diagrams/render.sh` | Calls `docs/diagrams/render.mjs` to render every `docs/diagrams/src/*.mmd` to SVG and 2x PNG with the pinned Mermaid CLI. | you, after `build-theme.mjs` |

See the [design tokens README](../design/README.md) for the role table and the refresh procedure.

## End-to-end and daemon evidence

| Path | What it is |
|---|---|
| `e2e/compatibility.toml` | The full-SHA Coven pin for the required pinned-daemon check. |
| `e2e/native-daemon-scenarios.json` | Scenarios for the native reliability matrix. |

Start with the [E2E contract](../testing/e2e-contract.md). Calling `gate_protected_edits` directly is not E2E.

## Change recipes

| To change… | Touch | Then run | Also |
|---|---|---|---|
| a verdict, predicate or Gate-4 rule | `validate.rs`, `pattern.rs`, `identity_invariants.rs` or `surface_regions.rs` | `cargo test --locked -p coven-threads-core --lib <module>`, then `cargo test --locked -p coven-threads-core --test rfc0001_s5_conformance` | R4. The spec section comes first; the PR needs a downstream canary or a stated reason. |
| the audit record, schema or migration | `audit.rs` | `cargo test --locked -p coven-threads-core --lib audit`, then `cargo test --locked -p coven-threads-core --test phase5_retired_ward_corpus --test owner_attested_close --test owner_attested_close_review` | R4. Classification, migration, rollback and fingerprint tests. Never a second audit store. |
| approval paths or veto windows | `approval.rs`, `staging.rs` | `cargo test --locked -p coven-threads-core --lib approval`, then `cargo test --locked -p coven-threads-core --test phase5_retired_ward_corpus --test owner_attested_close --test owner_attested_close_review` | R4. Every opened window gets exactly one typed close. |
| `.weave` portability | `portability.rs` | `cargo test --locked -p coven-threads-core --lib portability`, then `cargo test --locked -p coven-threads-core --test c7_roundtrip` | R4. The Phase-3 envelope is frozen. |
| an automation-authority rule | `validator.mjs`, the vectors, and the matching `automation_authority/*.rs` in the same PR | `node --test profiles/automation-authority/v1/tests/*.test.mjs`, `node profiles/automation-authority/v1/run-vectors.mjs`, `cargo test --locked -p coven-threads-core --test automation_authority_vectors`, then `bash scripts/authority-differential-matrix.sh debug` | R4. The matrix runs both `serde_json` modes. A change to a batch example's input protocol changes its differential script in the same PR. |
| the authority model pilot | `crates/coven-threads-authority-model/` | `cargo test --locked -p coven-threads-authority-model` | Kani runs only by hand. |
| a CI pin or action | `.github/workflows/*.yml` | `node scripts/check-ci-pins.mjs "$(sed -n 's/^channel = "\(.*\)"/\1/p' rust-toolchain.toml)"` | Protected path. |
| the Coven pin | `e2e/compatibility.toml` | `node --test scripts/tests/daemon-compatibility.test.mjs` | Protected path. A full 40-character SHA. |
| a spec under `specs/` | the spec | `node scripts/docs-check.mjs` | Change control: open or cite an issue, add a dated blockquote erratum naming the issue (for example `> **Delivery erratum (2026-09-11, #44):** …`) rather than silently rewriting frozen text, and get Val's explicit approval for that PR. Semantic changes to a frozen spec reopen its phase gate. |
| a diagram | `docs/diagrams/src/*.mmd`, naming roles with `class ID role`, never colors | `node docs/diagrams/build-theme.mjs`, then `docs/diagrams/render.sh` | Never hand-edit rendered files; see the [diagrams README](../diagrams/README.md). |
| the palette | `docs/design/coven-tokens.json` via `docs/design/extract-tokens.mjs` | `node docs/diagrams/build-theme.mjs`, `docs/diagrams/render.sh`, then `node --test scripts/tests/coven-design.test.mjs` | Update the website and deck variables in the same PR; see the [design tokens README](../design/README.md). |
| a docs page | `docs/*.md` | `node scripts/docs-check.mjs`; for pages in `website/pages.json` also `npm test --prefix website`, `npm run build --prefix website`, `npm run check --prefix website` | Docs never amend specs. |
| a script | `scripts/*` | `node --test scripts/tests/<name>.test.mjs` | Add it to this map. |

## Narrowest suite for a path

| Changed path | Fastest proof | Before review |
|---|---|---|
| `crates/coven-threads-core/src/automation_authority/**` | `cargo test --locked -p coven-threads-core --test automation_authority_vectors` | `bash scripts/authority-differential-matrix.sh debug` |
| other `crates/coven-threads-core/src/**` | `cargo test --locked -p coven-threads-core --lib <module>`, plus the integration test named in its recipe above | `bash scripts/agent-check.sh fast` |
| `crates/coven-threads-core/tests/<name>.rs` | `cargo test --locked -p coven-threads-core --test <name>` | `bash scripts/agent-check.sh fast` |
| `crates/coven-threads-authority-model/**` | `cargo test --locked -p coven-threads-authority-model` | `bash scripts/agent-check.sh full` |
| `profiles/automation-authority/**` | `node --test profiles/automation-authority/v1/tests/*.test.mjs` and `node profiles/automation-authority/v1/run-vectors.mjs` | `bash scripts/authority-differential-matrix.sh debug` |
| `scripts/**` | `node --test scripts/tests/<name>.test.mjs` | `node --test scripts/tests/*.test.mjs` |
| `docs/**`, `README.md`, `AGENTS.md` | `node scripts/docs-check.mjs` | the website steps for listed pages |
| `website/**` | `npm test --prefix website` | `npm run check --prefix website` |

To check the port under `serde_json/arbitrary_precision` alone (Coven builds with it), add the feature to the targeted commands: `cargo test --locked -p coven-threads-core --features serde_json/arbitrary_precision --test automation_authority_vectors`. The matrix script runs both configurations and the differentials in each.

`cargo test --locked --workspace` is the compatibility source of truth. Nextest adds telemetry and does not redefine test semantics.

## Protected paths

These come from [`agent/manifest.yaml`](../../agent/manifest.yaml). A change to any of them is R4:

- `crates/coven-threads-core/src/approval.rs`
- `crates/coven-threads-core/src/audit.rs`
- `crates/coven-threads-core/src/identity_invariants.rs`
- `crates/coven-threads-core/src/portability.rs`
- `crates/coven-threads-core/src/staging.rs`
- `crates/coven-threads-core/src/surface_regions.rs`
- `crates/coven-threads-core/src/validate.rs`
- `profiles/automation-authority/**`
- `specs/**`
- `.github/workflows/**`
- `agent/manifest.yaml`
- `e2e/**`
