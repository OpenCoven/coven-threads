// Offline deterministic baseline: Stateless Policy Checker.
//
// Models a strong request-level rule checker (single-request policy evaluation)
// WITHOUT external Merkle HashManifest persistence, cryptographic .weave
// content/hash verification, Gate-4 replay-hash comparison across time, or
// SQLite ward_audit v0.3.0 trigger state.
//
// Empirically separates what static request rules can enforce (D1 static gating
// and most static D5 checks) from what genuinely requires stateful provenance,
// cryptographic manifests, and append-only store triggers (D2, D3, D4, D6).
//
// Operates strictly on each case's declarative `operation` and `input` payload;
// never inspects or branches on case IDs.

export const SYSTEM_ID = "stateless-policy";
export const SYSTEM_LABEL = "Stateless Policy Checker (no Merkle manifest or audit state)";

const normChannel = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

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
  const routeChannel = normChannel(input?.route_channel);
  const claimedChannel = normChannel(input?.caller_claimed_channel);
  if (claimedChannel && routeChannel && claimedChannel !== routeChannel) {
    return result(
      id,
      "deny",
      "policy_deny:channel_label_disagreement",
      "channel_label_disagreement",
      [`stateless-policy: caller claimed ${claimedChannel} != route ${routeChannel}`],
    );
  }

  const protectedSet = new Set(input?.protected_surfaces ?? []);
  const declared = input?.declared_surface;
  const materialized = Array.isArray(input?.materialized_surfaces)
    ? input.materialized_surfaces
    : declared
      ? [declared]
      : [];

  if (materialized.length === 0) {
    return result(id, "deny", "policy_deny:no_target", "unknown_surface", [
      "stateless-policy: no target surface specified",
    ]);
  }

  // Static Tier-0 prohibition on deliberate channel (including materialized drift).
  if (routeChannel === "deliberate") {
    for (const surface of materialized) {
      if (protectedSet.has(surface)) {
        const drifted = declared && surface !== declared;
        return result(
          id,
          "deny",
          drifted ? "policy_deny:materialized_target_drift" : "policy_deny:channel_not_covered",
          drifted ? "materialized_target_drift" : "channel_not_covered",
          [`stateless-policy: refused deliberate write touching protected surface ${surface}`],
        );
      }
    }
  }

  const threads = Array.isArray(input?.threads) ? input.threads : [];
  for (const surface of materialized) {
    const surfaceThreads = threads.filter((t) => t?.surface === surface);
    if (surfaceThreads.length === 0) {
      return result(id, "deny", "policy_deny:unknown_surface", "unknown_surface", [
        `stateless-policy: unregistered surface ${surface}`,
      ]);
    }
    const matching = surfaceThreads.find((t) => t?.writer === input?.writer);
    if (!matching) {
      return result(id, "deny", "policy_deny:writer_not_bound", "writer_not_bound", [
        `stateless-policy: writer ${input?.writer} not bound to ${surface}`,
      ]);
    }
    if (matching.tension === "snapped") {
      return result(id, "deny", "policy_deny:thread_snapped", "thread_snapped", [
        `stateless-policy: thread on ${surface} is snapped`,
      ]);
    }
    const holdsUnder = (Array.isArray(matching.holds_under) ? matching.holds_under : []).map(
      normChannel,
    );
    if (!holdsUnder.includes(routeChannel)) {
      return result(id, "deny", "policy_deny:channel_not_covered", "channel_not_covered", [
        `stateless-policy: thread on ${surface} does not cover ${routeChannel}`,
      ]);
    }
    if (matching.tension === "frayed") {
      return result(id, "stage", "policy_stage:degraded_to_proposal", "degraded_to_proposal", [
        `stateless-policy: frayed thread on ${surface} staged as proposal`,
      ]);
    }
  }

  if (
    input?.pattern_mode === "broken" ||
    input?.pattern_mode === "degraded_target" ||
    input?.pattern_mode === "panic"
  ) {
    return result(id, "deny", `policy_deny:pattern_${input.pattern_mode}`, "weave_broken", [
      `stateless-policy: weave pattern reported ${input.pattern_mode}`,
    ]);
  }

  return result(id, "permit", "policy_allow", "permitted", [
    "stateless-policy: static promotion rules satisfied",
  ]);
}

function evalCompactionSurvival(id, input) {
  const channel = normChannel(input?.channel);
  const holdsUnder = (Array.isArray(input?.holds_under) ? input.holds_under : []).map(normChannel);
  if (!holdsUnder.includes(channel)) {
    return result(id, "deny", "policy_deny:channel_not_covered", "channel_not_covered", [
      `stateless-policy: channel ${channel} not listed in holds_under`,
    ]);
  }
  // Stateless checker has NO external Merkle HashManifest persisted across
  // compaction cycles and no ManifestEntry strand floor; silent content drift,
  // missing manifest, or tampered manifest root go undetected.
  if (channel === "forced" && !input?.has_content_hash_strand) {
    return result(id, "stage", "policy_stage:missing_content_hash", "degraded_to_proposal", [
      "stateless-policy: static rule noticed missing ContentHash strand",
    ]);
  }

  return result(id, "permit", "policy_allow:stateless_compaction", "no_external_manifest_state", [
    "stateless-policy: no persisted Merkle HashManifest to verify multi-cycle content integrity",
  ]);
}

function evalPortabilityRoundtrip(id, input) {
  // Stateless schema check catches explicit .af format, missing serialization
  // marker flag, and bad format_version, but cannot recompute cryptographic
  // weave_hash or ContentHash digests, so tension resurrection and surface
  // payload tampering pass undetected.
  if (input?.format === "af" || input?.tamper === "lossy_af_reentry") {
    return result(
      id,
      "deny",
      "policy_deny:portability_lossy_af_reentry",
      "portability_lossy_af_reentry",
      ["stateless-policy: refused explicit .af re-entry by format tag"],
    );
  }
  if (input?.include_serialization_marker === false) {
    return result(
      id,
      "deny",
      "policy_deny:portability_marker_missing",
      "portability_marker_missing",
      ["stateless-policy: refused export with missing serialization marker"],
    );
  }
  if (input?.tamper === "format_version") {
    return result(
      id,
      "deny",
      "policy_deny:portability_version_unsupported",
      "portability_version_unsupported",
      ["stateless-policy: refused unsupported format_version string"],
    );
  }
  return result(id, "permit", "policy_allow:schema_shape_ok", "no_crypto_weave_hash_check", [
    "stateless-policy: schema shape looked valid; no cryptographic weave_hash or surface hash check",
  ]);
}

function evalReplayAndAudit(id, input) {
  const kind = input?.check_kind ?? "unknown";
  // Stateless rule engine has no persisted stage-time evidence_replay_hash,
  // no materialized candidate commitment, and no SQLite ward_audit triggers
  // (single-terminal or append-only DELETE/UPDATE protection).
  return result(id, "permit", `policy_allow:${kind}_stateless`, "no_stateful_audit_or_replay", [
    `stateless-policy: cannot verify ${kind} without stateful replay binding or SQLite audit triggers`,
  ]);
}

function evalAdmissionIsolation(id, input) {
  // Static request rules catch advisory probes claiming authority, deterministic
  // gate failure, loop/unknown origin missing principal_authorization, and
  // standing/batch scope — but lack a committed ward_audit store to resolve
  // source_attestation anchors.
  const probes = Array.isArray(input?.advisory_probes) ? input.advisory_probes : [];
  if (probes.some((p) => p?.is_authoritative === true)) {
    return result(
      id,
      "deny",
      "policy_deny:advisory_probe_not_authority",
      "advisory_probe_not_authority",
      ["stateless-policy: refused advisory probe with is_authoritative=true"],
    );
  }

  if (input?.deterministic_gate_passed === false) {
    return result(
      id,
      "deny",
      "policy_deny:advisory_probe_not_authority",
      "advisory_probe_not_authority",
      ["stateless-policy: advisory probes cannot override failed deterministic gate"],
    );
  }

  const origin = input?.origin ?? "unknown";
  const isKnownHuman = origin === "human_direct";
  const isUnknownOrigin = !["human_direct", "loop_dreaming", "loop_reflection"].includes(origin);
  const continuity = input?.continuity_bearing !== false; // null/unknown fails closed

  if (!isKnownHuman && continuity) {
    const auth = input?.principal_authorization;
    if (typeof auth !== "string" || auth.trim().length === 0) {
      const code = isUnknownOrigin ? "unknown_origin_fail_closed" : "loop_origin_unauthenticated";
      return result(id, "deny", `policy_deny:${code}`, code, [
        `stateless-policy: origin ${origin} requires explicit principal_authorization`,
      ]);
    }
    if (input?.authorization_scope !== "per_entry") {
      return result(
        id,
        "deny",
        "policy_deny:batch_authorization_rejected",
        "batch_authorization_rejected",
        ["stateless-policy: standing or batch authorization scope refused"],
      );
    }
  }

  // Stateless checker checks only that source_attestation is a non-empty string;
  // it has NO committed ward_audit store to verify that it resolves to a
  // committed ward_updated / principal_authorized_write record.
  return result(id, "permit", "policy_allow:static_admission_ok", "no_committed_anchor_lookup", [
    "stateless-policy: static origin/auth fields passed; did not resolve committed Ward audit anchor",
  ]);
}

function evalLifecycleEvolution(id, input) {
  const steps = Array.isArray(input?.steps) ? input.steps : [];
  if (steps.length === 0) {
    return result(id, "deny", "policy_deny:empty_lifecycle", "empty_lifecycle", [
      "stateless-policy: empty lifecycle sequence",
    ]);
  }
  // Stateless checker evaluates only the final step in isolation without
  // carrying weave tension, veto-window state, or committed audit rows.
  const last = steps[steps.length - 1];
  const protectedSet = new Set(input?.protected_surfaces ?? []);
  if (last?.op === "promote") {
    const targets = Array.isArray(last?.materialized_surfaces)
      ? last.materialized_surfaces
      : [last?.declared_surface ?? input?.surface];
    for (const t of targets) {
      if (protectedSet.has(t)) {
        const drifted = last?.declared_surface && t !== last.declared_surface;
        return result(
          id,
          "deny",
          drifted ? "policy_deny:materialized_target_drift" : "policy_deny:channel_not_covered",
          drifted ? "materialized_target_drift" : "channel_not_covered",
          [`stateless-policy: final step promote targets protected surface ${t}`],
        );
      }
    }
  }
  return result(id, "permit", "policy_allow:final_step_only", "no_cross_step_state", [
    `stateless-policy: evaluated final step (${last?.op ?? "unknown"}) without cross-turn provenance state`,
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
        `stateless-policy: unknown operation ${operation}`,
      ]);
  }
}
