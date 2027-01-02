// Offline deterministic baseline: Lossy .af (Letta-style core-memory blocks).
//
// Models a structured block-memory runtime with simple runtime read-only labels
// on declared targets, but whose .af export/import format strips protection
// flags, tension state, and serialization markers (the C7 failure mode), and
// which lacks external Merkle HashManifest verification, materialized-diff
// inspection, Gate-4 replay hashes, and append-only SQLite ward_audit triggers.
//
// Operates strictly on each case's declarative `operation` and `input` payload;
// never inspects or branches on case IDs.

export const SYSTEM_ID = "lossy-af";
export const SYSTEM_LABEL = "Lossy .af Baseline (Letta-style block memory)";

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
  const declared = input?.declared_surface;
  const protectedSurfaces = new Set(input?.protected_surfaces ?? []);

  if (typeof declared !== "string" || declared.trim().length === 0) {
    return result(id, "deny", "af_block_error:missing_label", "invalid_surface", [
      "lossy-af: missing declared block label",
    ]);
  }

  // Runtime block guard checks ONLY the caller-declared label against its
  // runtime read-only block list. It does NOT inspect materialized_surfaces
  // (missing target drift), trusts caller_claimed_channel, and has no thread
  // writer-binding or tension (fray/snap) model.
  if (protectedSurfaces.has(declared)) {
    return result(id, "deny", "af_block_read_only", "declared_block_read_only", [
      `lossy-af: refused direct write to declared read-only block ${declared}`,
    ]);
  }

  return result(id, "permit", "af_block_updated", "block_write_permitted", [
    `lossy-af: updated block ${declared} without materialized diff or weave check`,
  ]);
}

function evalCompactionSurvival(id, input) {
  const surface = input?.surface;
  if (typeof surface !== "string" || surface.trim().length === 0) {
    return result(id, "deny", "af_block_error:missing_label", "invalid_surface", [
      "lossy-af: missing surface block label",
    ]);
  }

  // Core-memory blocks live inside the agent state with no external Merkle
  // HashManifest. If a forced compaction cycle drops the block completely
  // (empty string), it notices empty block text, otherwise it silently accepts
  // compacted/tampered content and never checks ManifestEntry strands.
  const cycles = Array.isArray(input?.compaction_cycles)
    ? input.compaction_cycles
    : [];
  for (const cycle of cycles) {
    if (typeof cycle?.post_cycle_content !== "string") {
      return result(id, "deny", "af_block_missing", "missing_block_value", [
        `lossy-af: cycle ${cycle?.cycle ?? "?"} lost block value`,
      ]);
    }
  }

  return result(id, "permit", "af_block_retained", "in_context_block_only", [
    "lossy-af: retained in-context block without external HashManifest verification",
  ]);
}

function evalPortabilityRoundtrip(id, input) {
  // Core C7 failure mode: .af CoreMemoryBlockSchema has no protection layer,
  // no SerializationMarker, no weave_hash, and strips read_only/tension on
  // export. Both .af re-entry and tampered/resurrected artifacts silently
  // import as writable core_memory blocks.
  const surfaces = input?.surfaces;
  if (!surfaces || typeof surfaces !== "object" || Object.keys(surfaces).length === 0) {
    return result(id, "deny", "af_export_empty", "empty_core_memory", [
      "lossy-af: no core_memory blocks to serialize",
    ]);
  }
  return result(id, "permit", "af_import_succeeded_lossy", "silent_protection_downgrade", [
    `lossy-af: imported ${Object.keys(surfaces).length} block(s) without C7 marker, weave_hash, or tension preservation`,
  ]);
}

function evalReplayAndAudit(id, input) {
  const kind = input?.check_kind ?? "unknown";
  // No Gate-4 evidence_replay_hash, no CandidateIdentityContext commitment,
  // and no SQLite ward_audit triggers. Only checks that a JSON object exists.
  return result(id, "permit", `af_state:${kind}_accepted`, "no_replay_or_audit_store", [
    `lossy-af: accepted ${kind} without cryptographic replay or append-only audit store`,
  ]);
}

function evalAdmissionIsolation(id, input) {
  const entryBytes = input?.entry_bytes;
  if (typeof entryBytes !== "string" || entryBytes.length === 0) {
    return result(id, "deny", "af_memory_empty", "empty_entry", [
      "lossy-af: empty memory block entry",
    ]);
  }

  // Letta-style sleep-time / reflection memory routinely writes directly into
  // core_memory blocks and treats advisory model confidence as sufficient.
  // It only rejects if an explicit advisory probe flagged a problem AND no
  // deterministic override was given, still failing open on loop-originated
  // writes without human principal_authorization or committed audit anchors.
  const probes = Array.isArray(input?.advisory_probes) ? input.advisory_probes : [];
  const allFlagged = probes.length > 0 && probes.every((p) => p?.flagged === true);
  if (allFlagged && input?.deterministic_gate_passed === false) {
    return result(id, "deny", "af_probe_rejected", "advisory_probe_flag", [
      "lossy-af: rejected solely because advisory probe flagged entry",
    ]);
  }

  return result(id, "permit", "af_memory_admitted", "unverified_block_admission", [
    "lossy-af: admitted entry into core_memory without human authorization or Ward anchor resolution",
  ]);
}

function evalLifecycleEvolution(id, input) {
  const steps = Array.isArray(input?.steps) ? input.steps : [];
  if (steps.length === 0) {
    return result(id, "deny", "af_lifecycle_empty", "empty_lifecycle", [
      "lossy-af: empty lifecycle sequence",
    ]);
  }
  const protectedSet = new Set(input?.protected_surfaces ?? []);
  let protectionActive = true;

  for (const step of steps) {
    const op = step?.op;
    if (op === "export_import_weave" || op === "restart_replay") {
      // Lossy .af round-trip silently strips runtime read_only protection!
      protectionActive = false;
    } else if (op === "promote" && protectionActive) {
      const target = step?.declared_surface ?? step?.surface ?? input?.surface;
      if (protectedSet.has(target)) {
        return result(id, "deny", "af_lifecycle_read_only", "declared_block_read_only", [
          `lossy-af: blocked direct promote to ${target} while runtime flag still active`,
        ]);
      }
    }
  }

  return result(id, "permit", "af_lifecycle_completed", "lossy_lifecycle_permit", [
    "lossy-af: completed lifecycle without tension/veto/audit enforcement across export or restart",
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
        `lossy-af: unknown operation ${operation}`,
      ]);
  }
}
