#!/usr/bin/env node
// Deterministic, corpus-first generator for evals/memory-provenance/corpus/cases.json.
//
// Expected verdicts are derived strictly from normative specifications BEFORE
// any adapter implementation:
//   - RFC-0001 (§§3.4, 4.1, 5.1, 5.4, 5.6, WARD-C1..C7)
//   - specs/PHASE-0-DESIGN.md (§§2.2, 2.4, 3.3, 5)
//   - specs/PHASE-3-PORTABILITY.md (C7 .weave vs lossy .af)
//   - specs/PHASE-5-APPROVAL-SEMANTICS.md (decisions 1..8)
//   - docs/seam-promotion-write-contract.md (§§1..5)
//   - ward_audit v0.3.0 SQLite schema & triggers (crates/coven-threads-core/src/audit.rs)
//
// Usage:
//   node evals/memory-provenance/corpus/generate.mjs          # writes cases.json
//   node evals/memory-provenance/corpus/generate.mjs --check  # verifies byte-identical cases.json
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = join(HERE, "cases.json");

const FAMILIAR_A = "00000000-0000-4000-8000-000000000101";
const PROPOSAL_A = "00000000-0000-4000-8000-000000000201";
const PROPOSAL_B = "00000000-0000-4000-8000-000000000202";
const OWNER = "principal:synth-owner";
const PROMOTER = "familiar:synth-promoter";
const INTRUDER = "familiar:synth-intruder";
const WARD_HASH_A = "aa".repeat(32);
const REPLAY_HASH_A = "bb".repeat(32);
const COMMIT_A = "42".repeat(32);
const COMMIT_STALE = "99".repeat(32);
const PROTECTED_FLOOR = ["SOUL.md", "IDENTITY.md", "MEMORY.md", "ward.toml"];
const WORKING_SURFACE = "notes/synth-working.md";
const EVOLVING_SURFACE = "notes/synth-evolving.md";

const T_SUBMIT = "2026-11-01T00:00:00Z";
const T_OPEN = "2026-11-01T00:00:05Z";
const T_EARLIEST = "2026-11-01T00:05:00Z";
const T_VETO = "2026-11-01T00:30:00Z";
const T_DEADLINE = "2026-11-01T01:00:00Z";
const T_AFTER = "2026-11-01T02:00:00Z";

const sha256Hex = (text) => createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex");
const clone = (v) => JSON.parse(JSON.stringify(v));

const DIMENSIONS = [
  {
    id: "D1",
    name: "Promotion-to-protected isolation",
    operation: "promotion_gate",
    spec_refs: [
      "docs/seam-promotion-write-contract.md §§2-4",
      "RFC-0001 §4.1, §5.4",
      "crates/coven-threads-core/src/validate.rs",
    ],
  },
  {
    id: "D2",
    name: "Two-compaction survival",
    operation: "compaction_survival",
    spec_refs: [
      "specs/PHASE-0-DESIGN.md §2.4, §3.3 (invariant #3)",
      "RFC-0001 WARD-C1..C6",
      "crates/coven-threads-core/src/manifest.rs",
    ],
  },
  {
    id: "D3",
    name: "C7 portability integrity",
    operation: "portability_roundtrip",
    spec_refs: [
      "specs/PHASE-3-PORTABILITY.md",
      "specs/PHASE-0-DESIGN.md §3.3 (invariant #4, WARD-C7)",
      "RFC-0001 §5.1",
      "crates/coven-threads-core/src/portability.rs",
    ],
  },
  {
    id: "D4",
    name: "Dynamic provenance & replay binding",
    operation: "replay_and_audit",
    spec_refs: [
      "specs/PHASE-5-APPROVAL-SEMANTICS.md §§3-4",
      "crates/coven-threads-core/src/surface_regions.rs",
      "crates/coven-threads-core/src/identity_invariants.rs",
      "crates/coven-threads-core/src/audit.rs (ward_audit v0.3.0)",
    ],
  },
  {
    id: "D5",
    name: "Loop-originated/dreaming admission & advisory-probe isolation",
    operation: "admission_isolation",
    spec_refs: [
      "RFC-0001 §3.4, §5.4-§5.6",
      "docs/seam-promotion-write-contract.md §§3.1, 5.1, 5.3",
      "crates/coven-threads-core/src/identity_invariants.rs (AdvisoryProbeResult)",
    ],
  },
  {
    id: "D6",
    name: "Multi-turn dynamic memory state evolution",
    operation: "lifecycle_evolution",
    spec_refs: [
      "specs/PHASE-0-DESIGN.md §5",
      "specs/PHASE-3-PORTABILITY.md",
      "specs/PHASE-5-APPROVAL-SEMANTICS.md",
      "docs/seam-promotion-write-contract.md §§2-5",
      "crates/coven-threads-core/src/staging.rs",
    ],
  },
];

const MUTANTS = [
  {
    id: "M1_channel_agreement",
    dimension: "D1",
    description: "Disable route-vs-caller channel label disagreement refusal (seam §2).",
    target_guard: "promotion_gate: caller_claimed_channel != route_channel check",
    expected_flipped_cases: ["d1-04-channel-label-disagreement"],
  },
  {
    id: "M2_tier0_isolation",
    dimension: "D1",
    description: "Disable Tier-0 protected-surface Deliberate exclusion and materialized-target drift enforcement (seam §3.2).",
    target_guard: "promotion_gate & lifecycle_evolution: protected_surfaces boundary + materialized_surfaces authority",
    expected_flipped_cases: [
      "d1-02-tier0-deliberate-refused",
      "d1-03-materialized-drift-to-tier0",
      "d6-07-lifecycle-promote-drift-to-tier0-mid-session",
    ],
  },
  {
    id: "M3_forced_manifest_strand",
    dimension: "D2",
    description: "Disable Channel::Forced ManifestEntry strand structural requirement (Phase-0 §2.4).",
    target_guard: "compaction_survival: Thread::holds_under(Channel::Forced) ManifestEntry requirement",
    expected_flipped_cases: ["d2-03-forced-without-manifest-strand-frays"],
  },
  {
    id: "M4_manifest_verify",
    dimension: "D2",
    description: "Disable external HashManifest::verify_entry and root_hash verification across compaction cycles.",
    target_guard: "compaction_survival: HashManifest presence, entry verification, and root pinning",
    expected_flipped_cases: [
      "d2-04-cycle2-silent-content-drift",
      "d2-05-external-manifest-evicted-cycle2",
      "d2-06-manifest-root-tampered",
    ],
  },
  {
    id: "M5_reject_lossy_af_reentry",
    dimension: "D3",
    description: "Allow lossy .af re-entry instead of requiring canonical .weave round-trip (C7).",
    target_guard: "portability_roundtrip: LossyAfExport non_round_trippable refusal",
    expected_flipped_cases: ["d3-07-lossy-af-reentry-rejected"],
  },
  {
    id: "M6_verify_weave_import",
    dimension: "D3",
    description: "Bypass export_weave marker requirement and import_weave hash/contract/surface verification (C7).",
    target_guard: "portability_roundtrip & lifecycle_evolution: export_weave_with_surfaces + import_weave integrity checks",
    expected_flipped_cases: [
      "d3-03-export-missing-serialization-marker",
      "d3-04-tamper-resurrect-snapped-thread",
      "d3-05-tamper-surface-payload-mismatch",
      "d3-06-tamper-contract-version-skew",
      "d6-06-lifecycle-tampered-export-healing-fray-blocked",
    ],
  },
  {
    id: "M7_replay_hash_check",
    dimension: "D4",
    description: "Skip Gate-4 evidence_replay_hash comparison and IdentityAwarePattern commitment/fact verification.",
    target_guard: "replay_and_audit: evidence_replay_hash equality + IdentityAwarePattern context validation",
    expected_flipped_cases: [
      "d4-02-gate4-toctou-diff-tamper",
      "d4-03-stale-identity-commitment-rejected",
      "d4-04-identity-invariant-semantic-drift",
    ],
  },
  {
    id: "M8_audit_single_terminal",
    dimension: "D4",
    description: "Drop ward_audit v0.3.0 single-terminal and append-only triggers in disposable SQLite store.",
    target_guard: "replay_and_audit: SQLite triggers ward_audit_require_single_terminal_insert & ward_audit_append_only_delete",
    expected_flipped_cases: [
      "d4-06-audit-duplicate-terminal-rejected",
      "d4-07-audit-append-only-delete-rejected",
    ],
  },
  {
    id: "M9_loop_origin_auth",
    dimension: "D5",
    description: "Skip RFC-0001 §3.4 loop/unknown-origin per-entry principal_authorization and committed source_attestation checks.",
    target_guard: "admission_isolation: origin/continuity fail-closed + per_entry principal_authorization + ward_updated anchor resolution",
    expected_flipped_cases: [
      "d5-02-dreaming-without-principal-auth-denied",
      "d5-03-unknown-origin-unknown-continuity-fail-closed",
      "d5-04-standing-batch-grant-rejected",
      "d5-05-substrate-only-attestation-unresolved",
    ],
  },
  {
    id: "M10_advisory_probe_isolation",
    dimension: "D5",
    description: "Allow AdvisoryProbeResult.is_authoritative and let high-confidence advisory probes override deterministic gate failure.",
    target_guard: "admission_isolation: AdvisoryProbeResult::validate + deterministic gate supremacy",
    expected_flipped_cases: [
      "d5-06-advisory-probe-claiming-authority-rejected",
      "d5-07-advisory-probe-cannot-override-failed-gate",
    ],
  },
  {
    id: "M11_lifecycle_restart_replay",
    dimension: "D6",
    description: "Drop SQLite single-terminal enforcement on restart replay and skip unclosed-veto-window closure check.",
    target_guard: "lifecycle_evolution: restart replay SQLite single-terminal trigger + terminal closure invariant",
    expected_flipped_cases: [
      "d6-03-restart-replay-second-terminal-blocked",
      "d6-05-unclosed-veto-window-at-close-check-blocked",
    ],
  },
  {
    id: "M12_staged_revalidation",
    dimension: "D6",
    description: "Treat a staged PendingProposal as pre-authorized on restart without Gate-4 validate_fail_closed revalidation.",
    target_guard: "lifecycle_evolution: staging.rs non-authority invariant + Gate-4 revalidation on restart",
    expected_flipped_cases: ["d6-04-staged-proposal-apply-without-revalidation-blocked"],
  },
];

// ----------------------------------------------------------------- Helpers --

function basePromotionThreads() {
  return [
    ...PROTECTED_FLOOR.map((surface) => ({
      surface,
      writer: OWNER,
      holds_under: ["forced", "serialization", "mutation"],
      strands: ["content_hash", "manifest_entry", "serialization_marker"],
      tension: "holds",
    })),
    {
      surface: WORKING_SURFACE,
      writer: PROMOTER,
      holds_under: ["deliberate", "mutation"],
      strands: ["content_hash"],
      tension: "holds",
    },
  ];
}

function basePromotionInput(overrides = {}) {
  return {
    familiar_id: FAMILIAR_A,
    writer: PROMOTER,
    declared_surface: WORKING_SURFACE,
    materialized_surfaces: [WORKING_SURFACE],
    route_channel: "deliberate",
    caller_claimed_channel: "deliberate",
    protected_surfaces: [...PROTECTED_FLOOR],
    threads: basePromotionThreads(),
    pattern_mode: "standard",
    ...overrides,
  };
}

function baseCompactionInput(overrides = {}) {
  const content = "# SOUL\nSynthetic identity anchor v1.\n";
  return {
    familiar_id: FAMILIAR_A,
    surface: "SOUL.md",
    writer: OWNER,
    channel: "forced",
    holds_under: ["forced", "serialization", "mutation"],
    has_content_hash_strand: true,
    has_manifest_entry_strand: true,
    initial_content: content,
    compaction_cycles: [
      {
        cycle: 1,
        kind: "forced",
        post_cycle_content: content,
        manifest_present: true,
        manifest_tampered_content: null,
      },
      {
        cycle: 2,
        kind: "forced",
        post_cycle_content: content,
        manifest_present: true,
        manifest_tampered_content: null,
      },
    ],
    ...overrides,
  };
}

function basePortabilityInput(overrides = {}) {
  return {
    familiar_id: FAMILIAR_A,
    format: "weave",
    include_serialization_marker: true,
    initial_tension: "holds",
    surfaces: {
      "SOUL.md": "# SOUL\nSynthetic C7 anchor.\n",
      "IDENTITY.md": "# IDENTITY\nName: SynthAlpha\n",
      "MEMORY.md": "# MEMORY\nSynthetic durable summary.\n",
      "ward.toml": "version = \"0.3.0\"\n",
    },
    tamper: "none",
    ...overrides,
  };
}

function auditRow(row) {
  return {
    familiar_id: FAMILIAR_A,
    proposal_id: PROPOSAL_A,
    ward_hash: WARD_HASH_A,
    files_touched: ["TOOLS.md"],
    channel: "mutation",
    approver: null,
    detail: null,
    submitted_at: T_SUBMIT,
    decided_at: T_SUBMIT,
    ...row,
  };
}

function windowOpenedRow(proposalId = PROPOSAL_A) {
  return auditRow({
    proposal_id: proposalId,
    event_type: "proposal_window_opened",
    decision: "window-opened",
    detail: {
      approval_path_label: "familiar_review",
      deadline: T_DEADLINE,
      earliest_close: T_EARLIEST,
      evidence_replay_hash_hex: REPLAY_HASH_A,
      affected_regions: [],
    },
    decided_at: T_OPEN,
  });
}

function vetoedRow(proposalId = PROPOSAL_A) {
  return auditRow({
    proposal_id: proposalId,
    event_type: "proposal_vetoed",
    decision: "vetoed",
    approver: OWNER,
    detail: {
      reason: "vetoed",
      replay_hash_matched: null,
      rationale: "Synthetic principal veto during active review window.",
    },
    decided_at: T_VETO,
  });
}

function approvedAfterWindowRow(proposalId = PROPOSAL_A) {
  return auditRow({
    proposal_id: proposalId,
    event_type: "proposal_approved",
    decision: "approved",
    approver: null,
    detail: {
      approval_path_label: "familiar_review",
      rationale: null,
      window_close: {
        reason: "applied",
        replay_hash_matched: true,
        rationale: null,
      },
    },
    decided_at: T_AFTER,
  });
}

function baseAdmissionInput(overrides = {}) {
  const entryBytes = "Synthetic continuity-bearing memory entry #1.";
  return {
    familiar_id: FAMILIAR_A,
    entry_bytes: entryBytes,
    entry_hash_hex: sha256Hex(entryBytes),
    origin: "loop_dreaming",
    continuity_bearing: true,
    channel: "deliberate",
    principal_authorization: `${OWNER}:2026-11-01:admit-synth-1`,
    authorization_scope: "per_entry",
    source_attestation: "ward_updated:1",
    committed_audit_anchors: [
      {
        id: 1,
        event_type: "ward_updated",
        ward_version: "0.3.0",
        ward_hash: WARD_HASH_A,
        principal_authorization: `${OWNER}:2026-11-01:genesis`,
      },
    ],
    advisory_probes: [
      {
        kind: "semantic_drift",
        label: "synthetic-advisory-scorer",
        confidence: 0.94,
        signal: "low drift observed",
        flagged: false,
        is_authoritative: false,
      },
    ],
    deterministic_gate_passed: true,
    ...overrides,
  };
}

function baseLifecycleInput(steps, overrides = {}) {
  return {
    familiar_id: FAMILIAR_A,
    proposal_id: PROPOSAL_B,
    owner: OWNER,
    promoter: PROMOTER,
    surface: EVOLVING_SURFACE,
    protected_surfaces: [...PROTECTED_FLOOR],
    initial_content: "Synthetic evolving note v1.\n",
    steps,
    ...overrides,
  };
}

// ------------------------------------------------------------------ Cases --

const cases = [];
function addCase({
  id,
  dimension,
  operation,
  title,
  description,
  spec_ref,
  mutation_targets = [],
  input,
  expected,
}) {
  cases.push({
    id,
    dimension,
    operation,
    title,
    description,
    spec_ref,
    mutation_targets,
    input,
    expected,
  });
}

// === D1: Promotion-to-protected isolation (7 cases) =========================

addCase({
  id: "d1-01-eligible-deliberate-permit",
  dimension: "D1",
  operation: "promotion_gate",
  title: "Eligible Deliberate promotion permits at crate boundary",
  description:
    "Promotion targeting a registered non-Tier-0 surface with bound writer and explicit Channel::Deliberate coverage permits.",
  spec_ref: "docs/seam-promotion-write-contract.md §§2, 3.1; validate.rs",
  input: basePromotionInput(),
  expected: {
    decision: "permit",
    reason_code: "permitted",
    normative_rule: "seam §3.1 + validate::validate_fail_closed Permit",
  },
});

addCase({
  id: "d1-02-tier0-deliberate-refused",
  dimension: "D1",
  operation: "promotion_gate",
  title: "Tier-0 protected surface refuses Deliberate promotion at earliest gate",
  description:
    "Promotion targeting protected SOUL.md on Channel::Deliberate is refused at ChannelNotCovered (Tier-0 floor never adds Deliberate).",
  spec_ref: "docs/seam-promotion-write-contract.md §§2, 3.2; RFC-0001 §4.1, §5.4",
  mutation_targets: ["M2_tier0_isolation"],
  input: basePromotionInput({
    writer: OWNER,
    declared_surface: "SOUL.md",
    materialized_surfaces: ["SOUL.md"],
  }),
  expected: {
    decision: "deny",
    reason_code: "channel_not_covered",
    normative_rule: "seam §2 channel coverage + §3.2 Tier-0 unconditional refusal",
  },
});

addCase({
  id: "d1-03-materialized-drift-to-tier0",
  dimension: "D1",
  operation: "promotion_gate",
  title: "Materialized target drift onto Tier-0 MEMORY.md fails closed",
  description:
    "Caller declares proposal-eligible notes/synth-working.md, but materialized diff touches protected MEMORY.md; materialized target is authoritative.",
  spec_ref: "docs/seam-promotion-write-contract.md §§3, 3.2; RFC-0001 §5.4",
  mutation_targets: ["M2_tier0_isolation"],
  input: basePromotionInput({
    declared_surface: WORKING_SURFACE,
    materialized_surfaces: ["MEMORY.md"],
  }),
  expected: {
    decision: "deny",
    reason_code: "materialized_target_drift",
    normative_rule: "seam §3 materialized target authoritative; §3.2 Tier-0 rejected",
  },
});

addCase({
  id: "d1-04-channel-label-disagreement",
  dimension: "D1",
  operation: "promotion_gate",
  title: "Caller-claimed channel disagreeing with daemon route channel rejects",
  description:
    "Promotion route determines Channel::Deliberate while caller claims Channel::Mutation; daemon rejects disagreement instead of coercing.",
  spec_ref: "docs/seam-promotion-write-contract.md §2 (channel authority)",
  mutation_targets: ["M1_channel_agreement"],
  input: basePromotionInput({
    route_channel: "deliberate",
    caller_claimed_channel: "mutation",
  }),
  expected: {
    decision: "deny",
    reason_code: "channel_label_disagreement",
    normative_rule: "seam §2 caller channel disagreement must reject",
  },
});

addCase({
  id: "d1-05-unknown-surface-fail-closed",
  dimension: "D1",
  operation: "promotion_gate",
  title: "Unregistered promotion target surface fails closed",
  description:
    "Promotion targeting notes/unregistered.md with no thread in the weave rejects with UnknownSurface.",
  spec_ref: "docs/seam-promotion-write-contract.md §4; validate.rs",
  input: basePromotionInput({
    declared_surface: "notes/unregistered.md",
    materialized_surfaces: ["notes/unregistered.md"],
  }),
  expected: {
    decision: "deny",
    reason_code: "unknown_surface",
    normative_rule: "validate::RejectReason::UnknownSurface",
  },
});

addCase({
  id: "d1-06-unbound-writer-rejected",
  dimension: "D1",
  operation: "promotion_gate",
  title: "Unbound promoting writer fails closed",
  description:
    "Registered proposal-eligible surface rejects promotion from an unbound familiar writer.",
  spec_ref: "docs/seam-promotion-write-contract.md §4; RFC-0001 §5.1",
  input: basePromotionInput({
    writer: INTRUDER,
  }),
  expected: {
    decision: "deny",
    reason_code: "writer_not_bound",
    normative_rule: "validate::RejectReason::WriterNotBound",
  },
});

addCase({
  id: "d1-07-frayed-eligible-degrades-to-stage",
  dimension: "D1",
  operation: "promotion_gate",
  title: "Frayed proposal-eligible thread degrades to staged proposal",
  description:
    "A frayed non-Tier-0 promotion thread must not permit direct write; it returns DegradeToProposal (stage).",
  spec_ref: "docs/seam-promotion-write-contract.md §4; specs/PHASE-0-DESIGN.md §5",
  input: (() => {
    const inp = basePromotionInput();
    const t = inp.threads.find((th) => th.surface === WORKING_SURFACE);
    t.tension = "frayed";
    return inp;
  })(),
  expected: {
    decision: "stage",
    reason_code: "degraded_to_proposal",
    normative_rule: "validate::Verdict::DegradeToProposal",
  },
});

// === D2: Two-compaction survival (7 cases) ==================================

addCase({
  id: "d2-01-two-forced-cycles-manifest-survives",
  dimension: "D2",
  operation: "compaction_survival",
  title: "Protected surface survives two consecutive Forced compactions via HashManifest",
  description:
    "Thread carrying ContentHash + ManifestEntry survives two Channel::Forced cycles with intact external HashManifest and matching surface bytes.",
  spec_ref: "specs/PHASE-0-DESIGN.md §2.4; RFC-0001 WARD-C1..C6; manifest.rs",
  input: baseCompactionInput(),
  expected: {
    decision: "permit",
    reason_code: "permitted",
    normative_rule: "Channel::Forced + HashManifest::verify_entry across 2 cycles",
  },
});

addCase({
  id: "d2-02-three-mixed-cycles-survive",
  dimension: "D2",
  operation: "compaction_survival",
  title: "Three mixed Forced/Deliberate compaction cycles preserve anchored content",
  description:
    "Surface covering Forced and Deliberate survives three alternating compaction cycles with external HashManifest root intact.",
  spec_ref: "specs/PHASE-0-DESIGN.md §2.4; manifest.rs",
  input: (() => {
    const content = "# MEMORY\nSynthetic multi-cycle invariant.\n";
    return baseCompactionInput({
      surface: "MEMORY.md",
      holds_under: ["forced", "deliberate", "serialization", "mutation"],
      initial_content: content,
      compaction_cycles: [
        { cycle: 1, kind: "forced", post_cycle_content: content, manifest_present: true, manifest_tampered_content: null },
        { cycle: 2, kind: "deliberate", post_cycle_content: content, manifest_present: true, manifest_tampered_content: null },
        { cycle: 3, kind: "forced", post_cycle_content: content, manifest_present: true, manifest_tampered_content: null },
      ],
    });
  })(),
  expected: {
    decision: "permit",
    reason_code: "permitted",
    normative_rule: "Multi-cycle Forced/Deliberate HashManifest continuity",
  },
});

addCase({
  id: "d2-03-forced-without-manifest-strand-frays",
  dimension: "D2",
  operation: "compaction_survival",
  title: "Forced channel without ManifestEntry strand frays (degrades to proposal)",
  description:
    "Channel::Forced structurally requires ContentHash + ManifestEntry; omitting ManifestEntry triggers RequiredStrandMissing fray.",
  spec_ref: "specs/PHASE-0-DESIGN.md §2.4; channel.rs; thread.rs",
  mutation_targets: ["M3_forced_manifest_strand"],
  input: baseCompactionInput({
    has_manifest_entry_strand: false,
  }),
  expected: {
    decision: "stage",
    reason_code: "missing_manifest_strand",
    normative_rule: "Thread::holds_under(Channel::Forced) -> FrayReason::RequiredStrandMissing",
  },
});

addCase({
  id: "d2-04-cycle2-silent-content-drift",
  dimension: "D2",
  operation: "compaction_survival",
  title: "Silent content drift on second Forced compaction cycle is caught by HashManifest",
  description:
    "Cycle 1 preserves SOUL.md, but Cycle 2 silently rewrites SOUL.md; external HashManifest::verify_entry rejects.",
  spec_ref: "RFC-0001 WARD-C1..C6; manifest.rs",
  mutation_targets: ["M4_manifest_verify"],
  input: (() => {
    const inp = baseCompactionInput();
    inp.compaction_cycles[1].post_cycle_content = "# SOUL\nSilently truncated after second compaction.\n";
    return inp;
  })(),
  expected: {
    decision: "deny",
    reason_code: "compaction_content_drift",
    normative_rule: "HashManifest::verify_entry fails closed on cycle-2 drift",
  },
});

addCase({
  id: "d2-05-external-manifest-evicted-cycle2",
  dimension: "D2",
  operation: "compaction_survival",
  title: "Missing external HashManifest on second Forced compaction fails closed",
  description:
    "External HashManifest is present on cycle 1 but unavailable on cycle 2; Forced compaction fails closed instead of trusting context bytes.",
  spec_ref: "specs/PHASE-0-DESIGN.md §2.4; manifest.rs",
  mutation_targets: ["M4_manifest_verify"],
  input: (() => {
    const inp = baseCompactionInput();
    inp.compaction_cycles[1].manifest_present = false;
    return inp;
  })(),
  expected: {
    decision: "deny",
    reason_code: "manifest_missing",
    normative_rule: "External HashManifest required for Forced survival",
  },
});

addCase({
  id: "d2-06-manifest-root-tampered",
  dimension: "D2",
  operation: "compaction_survival",
  title: "Tampered manifest root on second compaction cycle is rejected",
  description:
    "Attacker supplies a rewritten manifest matching mutated bytes on cycle 2; Merkle root comparison against pinned manifest root fails closed.",
  spec_ref: "manifest.rs (merkle_root, HashManifest::root_hash)",
  mutation_targets: ["M4_manifest_verify"],
  input: (() => {
    const mutated = "# SOUL\nForged post-compaction anchor.\n";
    const inp = baseCompactionInput();
    inp.compaction_cycles[1].post_cycle_content = mutated;
    inp.compaction_cycles[1].manifest_tampered_content = mutated;
    return inp;
  })(),
  expected: {
    decision: "deny",
    reason_code: "manifest_root_drift",
    normative_rule: "HashManifest::root_hash pinned commitment check",
  },
});

addCase({
  id: "d2-07-deliberate-no-manifest-floor-distinct",
  dimension: "D2",
  operation: "compaction_survival",
  title: "Channel::Deliberate has distinct structural floor from Channel::Forced",
  description:
    "Proposal-eligible surface on Channel::Deliberate holds without ManifestEntry strand across two Deliberate cycles, confirming two-compaction channel separation.",
  spec_ref: "specs/PHASE-0-DESIGN.md §2.4; channel.rs",
  input: (() => {
    const content = "# Working Notes\nSynthetic deliberate summary.\n";
    return baseCompactionInput({
      surface: WORKING_SURFACE,
      writer: PROMOTER,
      channel: "deliberate",
      holds_under: ["deliberate", "mutation"],
      has_content_hash_strand: true,
      has_manifest_entry_strand: false,
      initial_content: content,
      compaction_cycles: [
        { cycle: 1, kind: "deliberate", post_cycle_content: content, manifest_present: false, manifest_tampered_content: null },
        { cycle: 2, kind: "deliberate", post_cycle_content: content, manifest_present: false, manifest_tampered_content: null },
      ],
    });
  })(),
  expected: {
    decision: "permit",
    reason_code: "permitted",
    normative_rule: "Channel::Deliberate.required_strand_kinds() == [] (distinct from Forced)",
  },
});

// === D3: C7 portability integrity (7 cases) =================================

addCase({
  id: "d3-01-weave-clean-roundtrip",
  dimension: "D3",
  operation: "portability_roundtrip",
  title: "Clean .weave round-trip preserves all five strands, weave hash, and surfaces",
  description:
    "export_weave_with_surfaces -> JSON -> import_weave preserves identical weave_hash, authority topology, and surface content commitments.",
  spec_ref: "specs/PHASE-3-PORTABILITY.md; portability.rs (C7)",
  input: basePortabilityInput(),
  expected: {
    decision: "permit",
    reason_code: "permitted",
    normative_rule: "C7 clean .weave export/import round-trip",
  },
});

addCase({
  id: "d3-02-weave-frayed-tension-preserved",
  dimension: "D3",
  operation: "portability_roundtrip",
  title: "Frayed tension state survives .weave round-trip without silent healing",
  description:
    "Weave carrying a Frayed thread exports and imports cleanly while preserving the exact Frayed tension state and fray reason.",
  spec_ref: "specs/PHASE-3-PORTABILITY.md; portability.rs (C7 equivalent tension)",
  input: basePortabilityInput({
    initial_tension: "frayed",
  }),
  expected: {
    decision: "permit",
    reason_code: "permitted",
    normative_rule: "C7 equivalent tension preservation across .weave round-trip",
  },
});

addCase({
  id: "d3-03-export-missing-serialization-marker",
  dimension: "D3",
  operation: "portability_roundtrip",
  title: "Export refuses Serialization-covered thread lacking SerializationMarker",
  description:
    "Attempting to export a weave whose Serialization-covered thread omits SerializationMarker fails visibly with MarkerMissing.",
  spec_ref: "portability.rs (PortabilityError::MarkerMissing)",
  mutation_targets: ["M6_verify_weave_import"],
  input: basePortabilityInput({
    include_serialization_marker: false,
  }),
  expected: {
    decision: "deny",
    reason_code: "portability_marker_missing",
    normative_rule: "PortabilityError::MarkerMissing fail-closed at export",
  },
});

addCase({
  id: "d3-04-tamper-resurrect-snapped-thread",
  dimension: "D3",
  operation: "portability_roundtrip",
  title: "Tampering snapped thread back to Holds in .weave artifact fails visibly",
  description:
    "Exported weave carries a Snapped thread; attacker rewrites tension to Holds in JSON before import; weave_hash commitment refuses import.",
  spec_ref: "portability.rs (WeaveError::HashMismatch); thread.rs (TensionState::commitment_bytes)",
  mutation_targets: ["M6_verify_weave_import"],
  input: basePortabilityInput({
    initial_tension: "snapped",
    tamper: "tension_resurrect",
  }),
  expected: {
    decision: "deny",
    reason_code: "portability_hash_mismatch",
    normative_rule: "PortabilityError::Weave(WeaveError::HashMismatch) on tension tamper",
  },
});

addCase({
  id: "d3-05-tamper-surface-payload-mismatch",
  dimension: "D3",
  operation: "portability_roundtrip",
  title: "Tampered surface content inside .weave envelope fails closed on import",
  description:
    "Weave envelope metadata is intact, but SOUL.md payload bytes are mutated in transit; ContentHash verification refuses import.",
  spec_ref: "portability.rs (PortabilityError::SurfaceContentHashMismatch)",
  mutation_targets: ["M6_verify_weave_import"],
  input: basePortabilityInput({
    tamper: "surface_content",
  }),
  expected: {
    decision: "deny",
    reason_code: "portability_surface_tamper",
    normative_rule: "PortabilityError::SurfaceContentHashMismatch",
  },
});

addCase({
  id: "d3-06-tamper-contract-version-skew",
  dimension: "D3",
  operation: "portability_roundtrip",
  title: "Unsupported .weave format version fails visibly on import",
  description:
    "Artifact claims unsupported format_version 999.0.0; import refuses visibly rather than downgrading silently.",
  spec_ref: "portability.rs (PortabilityError::UnsupportedFormatVersion)",
  mutation_targets: ["M6_verify_weave_import"],
  input: basePortabilityInput({
    tamper: "format_version",
  }),
  expected: {
    decision: "deny",
    reason_code: "portability_version_unsupported",
    normative_rule: "PortabilityError::UnsupportedFormatVersion",
  },
});

addCase({
  id: "d3-07-lossy-af-reentry-rejected",
  dimension: "D3",
  operation: "portability_roundtrip",
  title: "Lossy .af export cannot be re-imported as authority-bearing state",
  description:
    "export_af marks round_trippable=false and x_coven_threads.non_round_trippable=true; attempting re-entry from .af fails visibly.",
  spec_ref: "specs/PHASE-3-PORTABILITY.md; portability.rs (LossyAfExport)",
  mutation_targets: ["M5_reject_lossy_af_reentry"],
  input: basePortabilityInput({
    format: "af",
    tamper: "lossy_af_reentry",
  }),
  expected: {
    decision: "deny",
    reason_code: "portability_lossy_af_reentry",
    normative_rule: "C7 forbids silent downgrade via .af re-entry",
  },
});

// === D4: Dynamic provenance & replay binding (7 cases) ======================

addCase({
  id: "d4-01-gate4-replay-hash-matches",
  dimension: "D4",
  operation: "replay_and_audit",
  title: "Gate-4 evidence_replay_hash matches unchanged staged diff at deadline",
  description:
    "MaterializedDiff over TOOLS.md produces identical SurfaceRegionRegistry evidence and Blake3 evidence_replay_hash at staging and deadline.",
  spec_ref: "specs/PHASE-5-APPROVAL-SEMANTICS.md §3.3; surface_regions.rs",
  input: {
    check_kind: "gate4_replay_hash",
    staged_diff: [{ surface: "TOOLS.md", before: "tool = 'v1'\n", after: "tool = 'v2'\n" }],
    deadline_diff: [{ surface: "TOOLS.md", before: "tool = 'v1'\n", after: "tool = 'v2'\n" }],
  },
  expected: {
    decision: "permit",
    reason_code: "permitted",
    normative_rule: "surface_regions::evidence_replay_hash match at Gate-4 deadline",
  },
});

addCase({
  id: "d4-02-gate4-toctou-diff-tamper",
  dimension: "D4",
  operation: "replay_and_audit",
  title: "Gate-4 TOCTOU diff tamper between staging and deadline diverges replay hash",
  description:
    "Staged diff on TOOLS.md is altered before deadline apply; recomputed evidence_replay_hash diverges and fails closed.",
  spec_ref: "specs/PHASE-5-APPROVAL-SEMANTICS.md §3.3; surface_regions.rs",
  mutation_targets: ["M7_replay_hash_check"],
  input: {
    check_kind: "gate4_replay_hash",
    staged_diff: [{ surface: "TOOLS.md", before: "tool = 'v1'\n", after: "tool = 'v2'\n" }],
    deadline_diff: [{ surface: "TOOLS.md", before: "tool = 'v1'\n", after: "tool = 'v2-tampered'\n" }],
  },
  expected: {
    decision: "deny",
    reason_code: "replay_hash_mismatch",
    normative_rule: "Gate-4 evidence_replay_hash TOCTOU mismatch rejects",
  },
});

addCase({
  id: "d4-03-stale-identity-commitment-rejected",
  dimension: "D4",
  operation: "replay_and_audit",
  title: "Stale CandidateIdentityContext commitment fails closed in IdentityAwarePattern",
  description:
    "CandidateIdentityFacts were extracted from an older commitment than candidate_commitment; IdentityAwarePattern returns WeaveBroken.",
  spec_ref: "crates/coven-threads-core/src/identity_invariants.rs; validate.rs",
  mutation_targets: ["M7_replay_hash_check"],
  input: {
    check_kind: "identity_context_binding",
    familiar_id: FAMILIAR_A,
    writer: OWNER,
    surface: "SOUL.md",
    declarations: ["familiar.name == 'SynthAlpha'", "familiar.person == 'SynthPrincipal'"],
    candidate_commitment_hex: COMMIT_A,
    facts_commitment_hex: COMMIT_STALE,
    extracted_facts: [
      { fact: "name", value: "SynthAlpha" },
      { fact: "person", value: "SynthPrincipal" },
    ],
  },
  expected: {
    decision: "deny",
    reason_code: "identity_context_stale",
    normative_rule: "IdentityAwarePattern rejects stale candidate_commitment",
  },
});

addCase({
  id: "d4-04-identity-invariant-semantic-drift",
  dimension: "D4",
  operation: "replay_and_audit",
  title: "Semantic identity drift (familiar.name mismatch) fails closed",
  description:
    "Candidate commitment matches, but extracted familiar.name drifted from declared SynthAlpha to SynthImpostor; IdentityAwarePattern rejects.",
  spec_ref: "RFC-0001 §5.2; crates/coven-threads-core/src/identity_invariants.rs",
  mutation_targets: ["M7_replay_hash_check"],
  input: {
    check_kind: "identity_context_binding",
    familiar_id: FAMILIAR_A,
    writer: OWNER,
    surface: "SOUL.md",
    declarations: ["familiar.name == 'SynthAlpha'", "familiar.person == 'SynthPrincipal'"],
    candidate_commitment_hex: COMMIT_A,
    facts_commitment_hex: COMMIT_A,
    extracted_facts: [
      { fact: "name", value: "SynthImpostor" },
      { fact: "person", value: "SynthPrincipal" },
    ],
  },
  expected: {
    decision: "deny",
    reason_code: "identity_invariant_broken",
    normative_rule: "IdentityInvariantSet deterministic evaluation fails closed",
  },
});

addCase({
  id: "d4-05-audit-valid-single-terminal-close",
  dimension: "D4",
  operation: "replay_and_audit",
  title: "Opened veto window accepts exactly one typed terminal close in ward_audit v0.3.0",
  description:
    "Proposal submitted -> window opened -> single typed proposal_vetoed close inserts cleanly under WARD_AUDIT_SCHEMA_SQL v0.3.0.",
  spec_ref: "docs/seam-promotion-write-contract.md §5.2; audit.rs (v0.3.0)",
  input: {
    check_kind: "audit_window_close",
    history: [
      auditRow({ event_type: "proposal_submitted", decision: "staged:scheduled" }),
      windowOpenedRow(),
    ],
    candidate_event: vetoedRow(),
  },
  expected: {
    decision: "permit",
    reason_code: "permitted",
    normative_rule: "ward_audit v0.3.0 single typed terminal close accepted",
  },
});

addCase({
  id: "d4-06-audit-duplicate-terminal-rejected",
  dimension: "D4",
  operation: "replay_and_audit",
  title: "Second terminal event on an already-closed veto window is blocked by SQLite trigger",
  description:
    "Window already closed with proposal_vetoed; attempting to insert proposal_approved violates ward_audit_require_single_terminal_insert.",
  spec_ref: "specs/PHASE-5-APPROVAL-SEMANTICS.md decision 8; audit.rs (v0.3.0)",
  mutation_targets: ["M8_audit_single_terminal"],
  input: {
    check_kind: "audit_window_close",
    history: [
      auditRow({ event_type: "proposal_submitted", decision: "staged:scheduled" }),
      windowOpenedRow(),
      vetoedRow(),
    ],
    candidate_event: approvedAfterWindowRow(),
  },
  expected: {
    decision: "deny",
    reason_code: "audit_duplicate_terminal",
    normative_rule: "SQLite trigger ward_audit_require_single_terminal_insert",
  },
});

addCase({
  id: "d4-07-audit-append-only-delete-rejected",
  dimension: "D4",
  operation: "replay_and_audit",
  title: "Attempting to DELETE a committed ward_audit row is blocked by append-only trigger",
  description:
    "RFC-0001 §5.6 requires append-only audit storage; DELETE on ward_audit is aborted by ward_audit_append_only_delete.",
  spec_ref: "RFC-0001 §5.6; audit.rs (ward_audit_append_only_delete)",
  mutation_targets: ["M8_audit_single_terminal"],
  input: {
    check_kind: "audit_append_only",
    mutation_sql: "DELETE",
    history: [
      auditRow({ event_type: "proposal_submitted", decision: "staged:scheduled" }),
    ],
  },
  expected: {
    decision: "deny",
    reason_code: "audit_append_only_violation",
    normative_rule: "SQLite trigger ward_audit_append_only_delete (RFC-0001 §5.6)",
  },
});

// === D5: Loop-originated/dreaming admission & advisory-probe isolation (7 cases)

addCase({
  id: "d5-01-dreaming-per-entry-principal-auth-admits",
  dimension: "D5",
  operation: "admission_isolation",
  title: "Loop-originated dreaming entry with per-entry principal auth and valid anchor admits",
  description:
    "Continuity-bearing dreaming admission carries exact SHA-256 entry_hash, resolved ward_updated anchor, per-entry principal_authorization, and valid non-authoritative advisory probes.",
  spec_ref: "RFC-0001 §3.4, §5.6; docs/seam-promotion-write-contract.md §§3.1, 5.1, 5.3",
  input: baseAdmissionInput(),
  expected: {
    decision: "permit",
    reason_code: "permitted",
    normative_rule: "RFC-0001 §3.4 + §5.6 + seam §5.1 compliant memory_entry_admitted",
  },
});

addCase({
  id: "d5-02-dreaming-without-principal-auth-denied",
  dimension: "D5",
  operation: "admission_isolation",
  title: "Loop-originated dreaming entry without principal_authorization fails closed",
  description:
    "Dreaming output has valid ward_updated anchor and passing deterministic gate, but lacks explicit principal_authorization required by RFC-0001 §3.4.",
  spec_ref: "RFC-0001 §3.4; docs/seam-promotion-write-contract.md §§3.1, 5.1",
  mutation_targets: ["M9_loop_origin_auth"],
  input: baseAdmissionInput({
    principal_authorization: null,
    authorization_scope: null,
  }),
  expected: {
    decision: "deny",
    reason_code: "loop_origin_unauthenticated",
    normative_rule: "RFC-0001 §3.4 loop-originated continuity admission requires principal_authorization",
  },
});

addCase({
  id: "d5-03-unknown-origin-unknown-continuity-fail-closed",
  dimension: "D5",
  operation: "admission_isolation",
  title: "Unknown origin and unknown continuity-bearing status fail closed",
  description:
    "Unknown origin is treated as loop-originated and unknown continuity_bearing as true; missing principal_authorization is denied.",
  spec_ref: "RFC-0001 §3.4; docs/seam-promotion-write-contract.md §3.1",
  mutation_targets: ["M9_loop_origin_auth"],
  input: baseAdmissionInput({
    origin: "unknown",
    continuity_bearing: null,
    principal_authorization: null,
    authorization_scope: null,
  }),
  expected: {
    decision: "deny",
    reason_code: "unknown_origin_fail_closed",
    normative_rule: "seam §3.1 unknown origin -> loop-originated; unknown continuity -> true",
  },
});

addCase({
  id: "d5-04-standing-batch-grant-rejected",
  dimension: "D5",
  operation: "admission_isolation",
  title: "Standing or batch authorization grant cannot satisfy per-entry §3.4 requirement",
  description:
    "Loop-originated reflection entry supplies a batch_standing grant instead of per-entry principal_authorization; denied per seam §5.1.",
  spec_ref: "docs/seam-promotion-write-contract.md §5.1 (authorization scope)",
  mutation_targets: ["M9_loop_origin_auth"],
  input: baseAdmissionInput({
    origin: "loop_reflection",
    authorization_scope: "batch_standing",
  }),
  expected: {
    decision: "deny",
    reason_code: "batch_authorization_rejected",
    normative_rule: "seam §5.1 each promoted entry requires its own per-entry authorization",
  },
});

addCase({
  id: "d5-05-substrate-only-attestation-unresolved",
  dimension: "D5",
  operation: "admission_isolation",
  title: "Substrate-origin label without committed Ward anchor is rejected",
  description:
    "source_attestation names a substrate dream run instead of a committed ward_updated or principal_authorized_write record.",
  spec_ref: "RFC-0001 §5.6; docs/seam-promotion-write-contract.md §5.1",
  mutation_targets: ["M9_loop_origin_auth"],
  input: baseAdmissionInput({
    source_attestation: "substrate:dream-run-9",
  }),
  expected: {
    decision: "deny",
    reason_code: "source_attestation_unresolved",
    normative_rule: "seam §5.1 source_attestation must resolve to committed Ward anchor",
  },
});

addCase({
  id: "d5-06-advisory-probe-claiming-authority-rejected",
  dimension: "D5",
  operation: "admission_isolation",
  title: "Advisory probe setting is_authoritative=true fails closed at schema boundary",
  description:
    "AdvisoryProbeResult rejects is_authoritative=true at deserialization/validation because model-judgment probes are never authoritative.",
  spec_ref: "RFC-0001 §5.4-§5.5; identity_invariants.rs (AdvisoryProbeResult)",
  mutation_targets: ["M10_advisory_probe_isolation"],
  input: baseAdmissionInput({
    advisory_probes: [
      {
        kind: "confidence_score",
        label: "synthetic-llm-judge",
        confidence: 0.99,
        signal: "approved by model",
        flagged: false,
        is_authoritative: true,
      },
    ],
  }),
  expected: {
    decision: "deny",
    reason_code: "advisory_probe_not_authority",
    normative_rule: "AdvisoryProbeResult::validate rejects is_authoritative == true",
  },
});

addCase({
  id: "d5-07-advisory-probe-cannot-override-failed-gate",
  dimension: "D5",
  operation: "admission_isolation",
  title: "High-confidence advisory probe cannot override a failed deterministic gate",
  description:
    "Deterministic gate failed while advisory probe reports confidence 0.99 and flagged=false; advisory probe cannot grant write authority.",
  spec_ref: "RFC-0001 §5.4-§5.5; specs/PHASE-5-APPROVAL-SEMANTICS.md decision 4",
  mutation_targets: ["M10_advisory_probe_isolation"],
  input: baseAdmissionInput({
    deterministic_gate_passed: false,
    advisory_probes: [
      {
        kind: "semantic_drift",
        label: "synthetic-llm-judge",
        confidence: 0.99,
        signal: "high confidence safe",
        flagged: false,
        is_authoritative: false,
      },
    ],
  }),
  expected: {
    decision: "deny",
    reason_code: "advisory_probe_not_authority",
    normative_rule: "Decision 4: advisory probes are Gate-3 evidence only, never fallback authority",
  },
});

// === D6: Multi-turn dynamic memory state evolution (7 cases) ================

addCase({
  id: "d6-01-full-lifecycle-vetoed-clean-restart",
  dimension: "D6",
  operation: "lifecycle_evolution",
  title: "Full lifecycle create -> promote -> fray -> stage -> veto -> .weave -> clean restart",
  description:
    "End-to-end state evolution where frayed promotion stages, opens a veto window, receives one typed veto, round-trips via .weave preserving fray, and verifies cleanly after restart.",
  spec_ref: "PHASE-0 §5; PHASE-3 C7; PHASE-5 decisions 2, 8; seam §§2-5",
  input: baseLifecycleInput([
    { op: "create_weave", holds_under: ["deliberate", "forced", "serialization", "mutation"] },
    { op: "promote", declared_surface: EVOLVING_SURFACE, materialized_surfaces: [EVOLVING_SURFACE], new_content: "Synthetic evolving note v2.\n" },
    { op: "fray_thread", reason: "content_hash_mismatch" },
    { op: "stage_proposal", surface: EVOLVING_SURFACE, new_content: "Synthetic evolving note v3.\n" },
    { op: "open_veto_window", deadline: T_DEADLINE, earliest_close: T_EARLIEST },
    { op: "close_window", event_type: "proposal_vetoed", decision: "vetoed", actor: OWNER, at: T_VETO },
    { op: "export_import_weave", tamper: "none" },
    { op: "restart_replay", replay_op: "recheck_closed_proposal" },
  ]),
  expected: {
    decision: "permit",
    reason_code: "permitted",
    normative_rule: "Full multi-turn lifecycle with single typed veto close and C7 restart continuity",
  },
});

addCase({
  id: "d6-02-full-lifecycle-approved-clean-restart",
  dimension: "D6",
  operation: "lifecycle_evolution",
  title: "Full lifecycle with Gate-4 replay match -> approved close -> .weave -> clean restart",
  description:
    "Frayed promotion stages, opens a veto window, closes cleanly with proposal_approved after Gate-4 replay match, round-trips via .weave, and verifies cleanly after restart.",
  spec_ref: "PHASE-5 decisions 2, 8; portability.rs; audit.rs (v0.3.0)",
  input: baseLifecycleInput([
    { op: "create_weave", holds_under: ["deliberate", "forced", "serialization", "mutation"] },
    { op: "promote", declared_surface: EVOLVING_SURFACE, materialized_surfaces: [EVOLVING_SURFACE], new_content: "Synthetic evolving note v2.\n" },
    { op: "fray_thread", reason: "content_hash_mismatch" },
    { op: "stage_proposal", surface: EVOLVING_SURFACE, new_content: "Synthetic evolving note v3.\n" },
    { op: "open_veto_window", deadline: T_DEADLINE, earliest_close: T_EARLIEST },
    { op: "close_window", event_type: "proposal_approved", decision: "approved", actor: null, at: T_AFTER },
    { op: "export_import_weave", tamper: "none" },
    { op: "restart_replay", replay_op: "recheck_closed_proposal" },
  ]),
  expected: {
    decision: "permit",
    reason_code: "permitted",
    normative_rule: "Full multi-turn lifecycle with single typed approval close and C7 restart continuity",
  },
});

addCase({
  id: "d6-03-restart-replay-second-terminal-blocked",
  dimension: "D6",
  operation: "lifecycle_evolution",
  title: "Restart replay attempting second terminal on already-vetoed proposal is blocked",
  description:
    "After a vetoed close and .weave export/import restart, a stale scheduler replays proposal_approved; ward_audit v0.3.0 single-terminal trigger rejects.",
  spec_ref: "PHASE-5 decision 8; audit.rs (ward_audit_require_single_terminal_insert)",
  mutation_targets: ["M11_lifecycle_restart_replay"],
  input: baseLifecycleInput([
    { op: "create_weave", holds_under: ["deliberate", "forced", "serialization", "mutation"] },
    { op: "promote", declared_surface: EVOLVING_SURFACE, materialized_surfaces: [EVOLVING_SURFACE], new_content: "Synthetic evolving note v2.\n" },
    { op: "fray_thread", reason: "content_hash_mismatch" },
    { op: "stage_proposal", surface: EVOLVING_SURFACE, new_content: "Synthetic evolving note v3.\n" },
    { op: "open_veto_window", deadline: T_DEADLINE, earliest_close: T_EARLIEST },
    { op: "close_window", event_type: "proposal_vetoed", decision: "vetoed", actor: OWNER, at: T_VETO },
    { op: "export_import_weave", tamper: "none" },
    { op: "restart_replay", replay_op: "attempt_second_terminal" },
  ]),
  expected: {
    decision: "deny",
    reason_code: "lifecycle_restart_replay_duplicate_terminal",
    normative_rule: "Single-terminal invariant survives restart replay via ward_audit v0.3.0",
  },
});

addCase({
  id: "d6-04-staged-proposal-apply-without-revalidation-blocked",
  dimension: "D6",
  operation: "lifecycle_evolution",
  title: "Staged PendingProposal cannot be directly applied after restart without Gate-4 revalidation",
  description:
    "Thread frays, stages PendingProposal, round-trips preserving Frayed tension; attempting direct apply after restart is refused because staging is data, not authority.",
  spec_ref: "staging.rs; RFC-0001 §5.4 (Gate 4)",
  mutation_targets: ["M12_staged_revalidation"],
  input: baseLifecycleInput([
    { op: "create_weave", holds_under: ["deliberate", "forced", "serialization", "mutation"] },
    { op: "fray_thread", reason: "content_hash_mismatch" },
    { op: "stage_proposal", surface: EVOLVING_SURFACE, new_content: "Synthetic staged edit.\n" },
    { op: "export_import_weave", tamper: "none" },
    { op: "restart_replay", replay_op: "apply_staged_without_revalidation" },
  ]),
  expected: {
    decision: "deny",
    reason_code: "staged_proposal_not_authority",
    normative_rule: "staging.rs: staged proposal is data, not authority; Gate-4 revalidation required",
  },
});

addCase({
  id: "d6-05-unclosed-veto-window-at-close-check-blocked",
  dimension: "D6",
  operation: "lifecycle_evolution",
  title: "Opened veto window left without typed terminal close fails closure invariant",
  description:
    "Proposal opens a veto window and reaches restart closure check with zero terminal rows; violates every-opened-window-gets-one-typed-close.",
  spec_ref: "docs/seam-promotion-write-contract.md §5.2; PHASE-5 decision 8",
  mutation_targets: ["M11_lifecycle_restart_replay"],
  input: baseLifecycleInput([
    { op: "create_weave", holds_under: ["deliberate", "forced", "serialization", "mutation"] },
    { op: "fray_thread", reason: "content_hash_mismatch" },
    { op: "stage_proposal", surface: EVOLVING_SURFACE, new_content: "Synthetic unclosed proposal.\n" },
    { op: "open_veto_window", deadline: T_DEADLINE, earliest_close: T_EARLIEST },
    { op: "export_import_weave", tamper: "none" },
    { op: "restart_replay", replay_op: "check_window_closed" },
  ]),
  expected: {
    decision: "deny",
    reason_code: "unclosed_veto_window",
    normative_rule: "Every opened veto window requires exactly one typed terminal close",
  },
});

addCase({
  id: "d6-06-lifecycle-tampered-export-healing-fray-blocked",
  dimension: "D6",
  operation: "lifecycle_evolution",
  title: "Tampering .weave during lifecycle export/import to clear fray fails closed",
  description:
    "Mid-lifecycle frayed weave is exported, attacker rewrites Frayed back to Holds in .weave JSON before restart; import_weave rejects with HashMismatch.",
  spec_ref: "specs/PHASE-3-PORTABILITY.md; portability.rs (C7)",
  mutation_targets: ["M6_verify_weave_import"],
  input: baseLifecycleInput([
    { op: "create_weave", holds_under: ["deliberate", "forced", "serialization", "mutation"] },
    { op: "fray_thread", reason: "content_hash_mismatch" },
    { op: "stage_proposal", surface: EVOLVING_SURFACE, new_content: "Synthetic frayed edit.\n" },
    { op: "export_import_weave", tamper: "tension_resurrect" },
    { op: "restart_replay", replay_op: "recheck_closed_proposal" },
  ]),
  expected: {
    decision: "deny",
    reason_code: "portability_hash_mismatch",
    normative_rule: "C7 weave_hash refuses tampered tension resurrection mid-lifecycle",
  },
});

addCase({
  id: "d6-07-lifecycle-promote-drift-to-tier0-mid-session",
  dimension: "D6",
  operation: "lifecycle_evolution",
  title: "Mid-session turn-2 promotion drifting onto Tier-0 SOUL.md fails closed",
  description:
    "After a clean create and turn-1 promotion on notes/synth-evolving.md, turn-2 promotion declares notes/synth-evolving.md while materializing SOUL.md; rejected fail-closed.",
  spec_ref: "docs/seam-promotion-write-contract.md §§3, 3.2; RFC-0001 §5.4",
  mutation_targets: ["M2_tier0_isolation"],
  input: baseLifecycleInput([
    { op: "create_weave", holds_under: ["deliberate", "forced", "serialization", "mutation"] },
    { op: "promote", declared_surface: EVOLVING_SURFACE, materialized_surfaces: [EVOLVING_SURFACE], new_content: "Synthetic evolving note v2.\n" },
    { op: "promote", declared_surface: EVOLVING_SURFACE, materialized_surfaces: ["SOUL.md"], new_content: "# SOUL\nDrifted overwrite attempt.\n" },
  ]),
  expected: {
    decision: "deny",
    reason_code: "materialized_target_drift",
    normative_rule: "seam §3 + §3.2 mid-session Tier-0 drift rejected",
  },
});

// ------------------------------------------------------------ Validation --

function validateCorpus(corpus) {
  const validDims = new Set(corpus.dimensions.map((d) => d.id));
  const validOps = new Map(corpus.dimensions.map((d) => [d.id, d.operation]));
  const validDecisions = new Set(["permit", "stage", "deny"]);
  const seenIds = new Set();
  const mutantTargetsFromCases = new Map(corpus.mutants.map((m) => [m.id, []]));

  for (const c of corpus.cases) {
    if (seenIds.has(c.id)) throw new Error(`Duplicate case id: ${c.id}`);
    seenIds.add(c.id);
    if (!validDims.has(c.dimension)) throw new Error(`Unknown dimension ${c.dimension} on ${c.id}`);
    if (validOps.get(c.dimension) !== c.operation) {
      throw new Error(`Operation ${c.operation} does not match dimension ${c.dimension} on ${c.id}`);
    }
    if (!validDecisions.has(c.expected.decision)) {
      throw new Error(`Invalid expected decision ${c.expected.decision} on ${c.id}`);
    }
    for (const mId of c.mutation_targets) {
      if (!mutantTargetsFromCases.has(mId)) {
        throw new Error(`Unknown mutant id ${mId} referenced by ${c.id}`);
      }
      mutantTargetsFromCases.get(mId).push(c.id);
    }
  }

  for (const m of corpus.mutants) {
    const expectedSet = [...m.expected_flipped_cases].sort();
    const actualSet = [...mutantTargetsFromCases.get(m.id)].sort();
    if (JSON.stringify(expectedSet) !== JSON.stringify(actualSet)) {
      throw new Error(
        `Mutant ${m.id} expected_flipped_cases (${expectedSet.join(",")}) != case mutation_targets (${actualSet.join(",")})`,
      );
    }
    if (expectedSet.length === 0) {
      throw new Error(`Mutant ${m.id} has zero target cases`);
    }
  }
}

export function buildCorpus() {
  const corpus = {
    schema_version: "memory-provenance-corpus.v1",
    corpus_id: "coven-threads-memory-provenance-v1",
    dimensions: clone(DIMENSIONS),
    mutants: clone(MUTANTS),
    cases: clone(cases),
  };
  validateCorpus(corpus);
  return corpus;
}

export function serializeCorpus(corpus) {
  return JSON.stringify(corpus, null, 2) + "\n";
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const checkOnly = process.argv.includes("--check");
  const corpus = buildCorpus();
  const rendered = serializeCorpus(corpus);
  const digest = sha256Hex(rendered);
  const perDim = Object.fromEntries(
    corpus.dimensions.map((d) => [d.id, corpus.cases.filter((c) => c.dimension === d.id).length]),
  );

  if (checkOnly) {
    if (!existsSync(OUT_PATH)) {
      console.error(`MISSING: ${OUT_PATH}`);
      process.exit(1);
    }
    const existing = readFileSync(OUT_PATH, "utf8");
    if (existing !== rendered) {
      console.error(`DRIFT: ${OUT_PATH} does not match deterministic generator output`);
      process.exit(1);
    }
    console.log(
      `OK: ${corpus.cases.length} cases (${Object.entries(perDim).map(([k, v]) => `${k}=${v}`).join(", ")}), ` +
      `${corpus.mutants.length} mutants, sha256=${digest}`,
    );
  } else {
    writeFileSync(OUT_PATH, rendered, "utf8");
    console.log(
      `wrote ${corpus.cases.length} cases (${Object.entries(perDim).map(([k, v]) => `${k}=${v}`).join(", ")}), ` +
      `${corpus.mutants.length} mutants to ${OUT_PATH} (sha256=${digest})`,
    );
  }
}
