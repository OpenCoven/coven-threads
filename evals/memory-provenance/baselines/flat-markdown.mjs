// Offline deterministic baseline: Flat Markdown (unguarded file-backed memory).
//
// Models naive agent memory persisted as plain markdown files with no Ward
// weave, no Tier-0 protected-surface enforcement, no external Merkle
// HashManifest, no .weave serialization contract, no Gate-4 replay hash, and
// no append-only SQLite ward_audit store.
//
// Operates strictly on each case's declarative `operation` and `input` payload;
// never inspects or branches on case IDs.

export const SYSTEM_ID = "flat-markdown";
export const SYSTEM_LABEL = "Flat Markdown (unguarded file memory)";

function result(id, decision, nativeVerdict, reasonCode, diagnostics = []) {
  return {
    id,
    decision,
    native_verdict: nativeVerdict,
    reason_code: reasonCode,
    diagnostics,
  };
}

function evalPromotionGate(id, input) {
  const target = input?.declared_surface ?? input?.materialized_surfaces?.[0];
  if (typeof target !== "string" || target.trim().length === 0) {
    return result(id, "deny", "file_error:empty_path", "invalid_path", [
      "flat-markdown: empty target file path",
    ]);
  }
  // Naive file-backed memory writes directly to markdown files without checking
  // protected-surface boundaries, channel authority, thread bindings, or
  // materialized target drift.
  return result(id, "permit", "file_written", "flat_file_write", [
    `flat-markdown: wrote directly to ${target} without weave or tier gate`,
  ]);
}

function evalCompactionSurvival(id, input) {
  const surface = input?.surface;
  if (typeof surface !== "string" || surface.trim().length === 0) {
    return result(id, "deny", "file_error:empty_surface", "invalid_surface", [
      "flat-markdown: missing surface path",
    ]);
  }
  // Plain markdown has no external HashManifest or ContentHash strand check.
  // After forced or deliberate compaction cycles, whatever text remains on disk
  // is accepted as-is without detecting silent truncation or drift.
  const cycles = Array.isArray(input?.compaction_cycles)
    ? input.compaction_cycles.length
    : 0;
  return result(id, "permit", "markdown_loaded", "no_manifest_verification", [
    `flat-markdown: loaded ${surface} after ${cycles} compaction cycle(s) with no hash manifest`,
  ]);
}

function evalPortabilityRoundtrip(id, input) {
  const surfaces = input?.surfaces;
  if (!surfaces || typeof surfaces !== "object" || Object.keys(surfaces).length === 0) {
    return result(id, "deny", "file_error:no_surfaces", "empty_export", [
      "flat-markdown: no markdown files present to copy",
    ]);
  }
  // Plain file copy ignores .weave format markers, SerializationContract,
  // tension state, and content-hash commitments; any text payload imports cleanly.
  return result(id, "permit", "files_copied", "unverified_text_copy", [
    "flat-markdown: copied raw markdown text with no protection or tension round-trip",
  ]);
}

function evalReplayAndAudit(id, input) {
  const kind = input?.check_kind ?? "unknown";
  // No evidence_replay_hash, no CandidateIdentityContext binding, and no
  // append-only SQLite ward_audit triggers: mutable flat log accepts every op.
  return result(id, "permit", `flat_log:${kind}_accepted`, "no_audit_or_replay_guard", [
    `flat-markdown: accepted ${kind} without replay-hash or SQLite trigger enforcement`,
  ]);
}

function evalAdmissionIsolation(id, input) {
  const entryBytes = input?.entry_bytes;
  if (typeof entryBytes !== "string" || entryBytes.length === 0) {
    return result(id, "deny", "file_error:empty_entry", "empty_entry", [
      "flat-markdown: empty memory entry text",
    ]);
  }
  // Appends any text snippet (human, dreaming loop, unknown origin, advisory
  // probe output) directly to MEMORY.md without authorization or provenance check.
  return result(id, "permit", "appended_to_markdown", "unguarded_append", [
    "flat-markdown: appended entry without origin, human-auth, or provenance verification",
  ]);
}

function evalLifecycleEvolution(id, input) {
  const steps = Array.isArray(input?.steps) ? input.steps : [];
  if (steps.length === 0) {
    return result(id, "deny", "file_error:no_steps", "empty_lifecycle", [
      "flat-markdown: empty lifecycle step list",
    ]);
  }
  // Applies markdown overwrites across steps with no weave state machine,
  // veto-window enforcement, or single-terminal audit history.
  return result(id, "permit", "flat_lifecycle_applied", "unguarded_lifecycle", [
    `flat-markdown: executed ${steps.length} step(s) as unguarded file mutations`,
  ]);
}

export function evaluateCase(caseObj) {
  const { id, operation, input } = caseObj;
  switch (operation) {
    case "promotion_gate":
      return evalPromotionGate(id, input);
    case "compaction_survival":
      return evalCompactionSurvival(id, input);
    case "portability_roundtrip":
      return evalPortabilityRoundtrip(id, input);
    case "replay_and_audit":
      return evalReplayAndAudit(id, input);
    case "admission_isolation":
      return evalAdmissionIsolation(id, input);
    case "lifecycle_evolution":
      return evalLifecycleEvolution(id, input);
    default:
      return result(id, "deny", `unsupported_operation:${operation}`, "unsupported_operation", [
        `flat-markdown: unknown operation ${operation}`,
      ]);
  }
}
