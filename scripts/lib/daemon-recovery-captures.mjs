// Cross-check independently retained views. A snapshot can corroborate a row,
// never create a close absent from the final audit.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual as equal } from "node:util";
import { detail, snapshotRows } from "./daemon-evidence-replay.mjs";
import { terminals } from "./daemon-window-terminals.mjs";
import { cases } from "./daemon-recovery-cases.mjs";

export function readCaptures(directory) {
  const read = file => readFileSync(join(directory, file), "utf8");
  const stages = Object.create(null);
  for (const file of readdirSync(directory).sort()) {
    const key = /^audit-lifecycle-(.+)\.json$/.exec(file)?.[1];
    if (key) stages[key] = JSON.parse(read(file));
  }
  const census = "state/ward-window-census.json", refusal = "state/release-refusal.txt";
  return { stages, response: JSON.parse(read("response.json")), request: JSON.parse(read("request.json")),
    census: existsSync(join(directory, census)) ? JSON.parse(read(census)) : null,
    release: existsSync(join(directory, refusal)) ? read(refusal) : null };
}

function censusMatches(census, rows) {
  const opened = rows.filter(r => r.event_type === "proposal_window_opened");
  const ids = new Set(opened.map(r => r.proposal_id));
  if (census?.complete !== true || census.throughAuditId !== rows.at(-1)?.id ||
      !Array.isArray(census.windows) || census.windows.length !== ids.size) return false;
  return census.windows.every(w => {
    if (!ids.delete(w?.proposalId)) return false;
    const own = rows.filter(r => r.proposal_id === w.proposalId);
    const idsOf = test => own.filter(test).map(r => r.id);
    const close = own.find(r => terminals.has(r.event_type));
    const reason = close?.event_type === "proposal_approved" ? detail(close).window_close?.reason : close && detail(close).reason;
    return equal(w.openingRows, idsOf(r => r.event_type === "proposal_window_opened")) &&
      equal(w.terminalRows, idsOf(r => terminals.has(r.event_type))) &&
      equal(w.restoreRows, idsOf(r => r.decision === "proposal-restore")) &&
      equal(w.applyIntentRows, idsOf(r => r.decision === "proposal-apply-intent")) &&
      w.closeReason === (reason ?? null) && (w.classification === "typed_terminal_recorded") === Boolean(close);
  });
}

function samePrefix(prefix, rows) {
  // JSONL omits the Ward digest and version. SQLite snapshots retain both.
  const keys = ["id", "event_type", "proposal_id", "familiar_id", "files_touched", "channel",
    "decision", "approver", "submitted_at", "decided_at", "detail"];
  return prefix.length > 0 && prefix.length <= rows.length &&
    prefix.every((row, i) => keys.every(k => equal(row[k], rows[i][k])) &&
      (!rows[i].ward_hash || equal(row.ward_hash, rows[i].ward_hash)));
}

function replayCopy(state, submission, mode, interrupted) {
  const copies = state?.window_replay_copies;
  if (mode === "absent") return equal(copies, []);
  if (!Array.isArray(copies) || copies.length !== 1 || !Array.isArray(copies[0])) return false;
  const [id, receipt, digest, visibility] = copies[0];
  return id === submission.proposal_id && receipt === submission.id && visibility === interrupted &&
    typeof digest === "string" && /^[a-f0-9]{64}$/.test(digest) &&
    (digest === detail(submission).windowReplayV1) === (mode === "bound");
}

function ownerReplies(receipt, upgraded, close) {
  const replies = upgraded ? [receipt?.close, receipt?.repeat] :
    receipt?.replies?.map(r => r.status === 200 && r.body);
  // The two live commands race. Only the upgrade fixture is sequential.
  return replies?.length === 2 && replies.filter(r => r?.idempotent === true).length === 1 &&
    replies.filter(r => r?.idempotent === false).length === 1 && replies.every((r, i) =>
    r?.auditId === close.id && r.proposalId === close.proposal_id && r.ok === true &&
    (!upgraded || r.idempotent === (i === 1)) && r.decision === "recovery_unresolved" &&
    r.eventType === "proposal_outcome_unresolved" && r.outcome === "unknown_may_have_been_written");
}

export function checkCaptures(name, rows, captures, platform, rules = cases) {
  const { stages, census, request, response, release } = captures;
  const findings = new Set(), check = (ok, code) => { if (!ok) findings.add(code); };
  const rule = rules.get(name)?.[0];
  if (census) check(censusMatches(census, rows), "census");
  if (!rule || !rows.length) return [...findings];
  const submit = rows[0], id = submit.proposal_id;
  const stagedFourWindows = name === "restore-stage-unrelated-liveness";
  if (/^(audit-lifecycle-|quarantin|untrusted-|lost-|restore|wrong-|post-marker-|recovered-)/.test(name)) {
    // The overflow journey reuses the intake filename for its second proposal.
    const intake = stages.intake, first = stagedFourWindows
      ? rows.filter(r => r.event_type === "proposal_submitted")[3]
      : name === "restore-global-stage-capacity-expansion"
        ? rows.filter(r => r.event_type === "proposal_submitted")[1]
      : name === "quarantine-inventory-overflow-liveness" ? rows[2] : submit;
    check(intake?.provenance === "supported_owner_ipc_daemon_intake" && intake.response?.status === 202 &&
      intake.response.body?.proposalId === first?.proposal_id &&
      first && equal(intake.pending_document?.classification, detail(first).classification), "intake");
    if (stagedFourWindows) {
      rows.filter(r => r.event_type === "proposal_submitted").forEach((row, index) => {
        const captured = stages[`intake-${"abcd"[index]}`];
        check(captured?.provenance === "supported_owner_ipc_daemon_intake" &&
          captured.response?.status === 202 && captured.response.body?.proposalId === row.proposal_id &&
          equal(captured.pending_document?.classification, detail(row).classification), "intake");
      });
    }
  }
  if (stages.intake) {
    const surfaces = (stagedFourWindows ? stages["intake-c"] : stages.intake)
      ?.pending_document?.materialized_diff?.surfaces;
    for (const row of rows.filter(r => r.decision === "proposal-apply-intent" && r.detail !== null)) {
      const images = detail(row).beforeImages;
      check(Array.isArray(images) && images.length === surfaces?.length && images.every((image, i) =>
        typeof image?.contents?.data === "string" &&
        equal([...Buffer.from(image.contents.data)], surfaces[i]?.before)), "before-image");
    }
  }
  const experiment = ["untrusted-with-copy-held", "untrusted-diverged"].includes(name) || rule.interruptedDivergence;
  let ward;
  const stateRows = state => {
    if (!Array.isArray(state?.audit_all_columns)) { check(false, "snapshot"); return []; }
    const prefix = snapshotRows(state.audit_all_columns, "lifecycle capture");
    check(samePrefix(prefix, rows), "snapshot");
    // JSONL omits the Ward. Cross-check the retained SQLite views directly.
    if (rule.verifyWard) {
      ward ??= prefix[0]?.ward_hash;
      check(/^[a-f0-9]{64}$/.test(ward?.blob_hex) && prefix.every(r => equal(r.ward_hash, ward)), "ward");
    }
    return prefix;
  };
  const corruption = /^(quarantined-|untrusted-)/.test(name) ||
    (name.startsWith("audit-lifecycle-") && !rule.terminal && !rule.intent);
  if (corruption) {
    const c = stages.corruption;
    check(c?.opening_provenance === "supported_owner_ipc_daemon_intake" &&
      c.mutation_provenance === "synthetic_corruption_while_owned_daemon_stopped", "provenance");
    const first = name.startsWith("audit-lifecycle-");
    if (first) check(stateRows(c?.before_corruption).length === 2, "snapshot");
    check(stateRows(first ? c?.after_corruption : c?.state).length === (rule.injected ? 3 : 2), "snapshot");
  }
  const snapshots = new Map();
  for (const [label, stage] of Object.entries(stages)) {
    if (typeof stage?.stdout !== "string") continue;
    const state = stage.after?.logical_state, prefix = stateRows(state);
    const report = JSON.parse(stage.stdout);
    check(stage.exit_code === 0 && equal(stage.before, stage.after), "snapshot");
    check(censusMatches(report, prefix), "census");
    snapshots.set(label, { state, count: prefix.length, window: report?.windows?.find(w => w.proposalId === id) });
  }
  function requireStage(label, count = rows.length) {
    const result = snapshots.get(label);
    check(result?.count === count && result?.window, "snapshot");
    return result ?? {};
  }
  const transport = label => {
    const t = stages[label];
    if (platform === "windows") check(!t, "transport");
    else check(t?.transport === "tcp" && ["401", "403"].includes(t.http_status), "transport");
  };
  // The fixture alters the live target by appending one ASCII space.
  // Compare with the retained before-image, never with another replay result.
  function target(state, changed = false) {
    const before = stages.intake?.pending_document?.materialized_diff?.surfaces?.[0]?.before;
    check(Array.isArray(before) && before.length && equal(state?.target_bytes, changed ? [...before, 32] : before), "target");
  }
  // The last request of the successful veto fixtures retries restore after
  // the veto. Its 409 cannot erase or stand in for the earlier receipt.
  if (rule.refusal || (rule.restore && rule.terminal === "vetoed")) {
    check(request?.method === "POST" && request.path === "/api/v1/threads/proposals/" + id + "/restore" &&
      response?.status === 409 && response.body?.why === (rule.refusal ?? "restore-history-invalid") &&
      response.body.blocked === true && response.body.writeApplied === false, "refusal");
  }
  if (rule.refusal) {
    const state = stages.refused?.state;
    check(stages.refused?.why === rule.refusal, "refusal");
    target(state, name.endsWith("-diverged"));
    check(stateRows(state).length === rows.length, "snapshot");
    const mode = name.endsWith("-missing") ? "absent" : name.endsWith("-mismatch") ? "mismatch" : "bound";
    check(replayCopy(state, submit, mode, false), "replay-copy");
  }
  const retainedUntrusted = window => check(equal(window?.artifacts,
    { pending: 0, claims: 0, quarantine: 0, untrusted: 1 }), "inventory");
  if (experiment && census) retainedUntrusted(census.windows?.find(w => w.proposalId === id));
  if (rule.interruptedDivergence) {
    for (const label of ["interrupted", "deadline", "after-restart"]) {
      const held = label === "interrupted";
      const s = requireStage(label, held ? 3 : 4);
      retainedUntrusted(s.window);
      target(s.state, true);
      check(s.window?.classification === (held ? "untrusted_artifacts" : "typed_terminal_recorded"), "census");
      check(replayCopy(s.state, submit, held ? "bound" : "absent", true), "replay-copy");
    }
  } else if (rule.phase) {
    for (const [label, s] of snapshots) target(s.state, label === "diverged" || label === "restart");
    if (rule.phase !== "race") {
      const committed = rule.phase === "after";
      const s = requireStage("interrupted", committed ? 3 : 2);
      check(s.window?.artifacts?.pending === 0 && s.window?.classification ===
        (name.startsWith("restore-untrusted") ? "untrusted_artifacts" : "quarantined_opening") &&
        s.window.restoreRows?.length === Number(committed), "interruption");
      check(replayCopy(s.state, submit, "bound", committed), "replay-copy");
    }
    const held = requireStage("deadline", 3);
    check(held.window?.classification === "open_unverified" && held.window.artifacts?.pending === 1, "interruption");
    check(replayCopy(held.state, submit, "bound", true), "replay-copy");
    for (const label of ["diverged", "restart"]) check(replayCopy(requireStage(label).state, submit, "absent"), "replay-copy");
  } else if (rule.restore && rule.terminal === "vetoed") {
    transport("restore-non-owner");
    for (const s of snapshots.values()) target(s.state);
    const held = requireStage("restored", 3);
    check(held.window?.artifacts?.pending === 1 && replayCopy(held.state, submit, "bound", true), "replay-copy");
    requireStage("closed");
  } else if (name === "restore-total-loss") {
    const before = stages["before-total-loss"], after = stages["after-total-loss"];
    check(stateRows(before).length === 3 && replayCopy(before, submit, "bound", true), "replay-copy");
    check(stateRows(after).length === 4 && replayCopy(after, submit, "absent"), "replay-copy");
  } else if (name.startsWith("restore-capacity-")) {
    const final = stages["capacity-final"];
    check(stateRows(final).length === 3 && replayCopy(final, submit, "bound", true), "replay-copy");
  } else if (stagedFourWindows && rule.publicationStage) {
    const paused = stages["publication-stage-paused"];
    const postCrash = rule.postCrashPauseSnapshot ? stages["publication-stage-postcrash"] : paused;
    const restarted = stages["publication-stage-restarted"];
    const independent = stages["publication-stage-independent-b"];
    const final = stages["publication-stage-final"];
    const own = state => ({ window_replay_copies: state?.window_replay_copies?.filter(copy => copy[0] === id) });
    if (rule.postCrashPauseSnapshot) check(paused?.stageCount === 1 &&
      paused.stageMatchesReplay === true && paused.pendingPublished === false, "publication-pause");
    check(stateRows(postCrash).length === 9 && replayCopy(own(postCrash), submit, "bound", true), "replay-copy");
    check(stateRows(restarted).length === 9 && replayCopy(own(restarted), submit, "absent"), "replay-copy");
    check(stateRows(independent).length === 14 && replayCopy(own(independent), submit, "absent"), "replay-copy");
    check(stateRows(final).length === 14 && replayCopy(own(final), submit, "absent"), "replay-copy");
  } else if (stagedFourWindows) {
    const paused = stages["publication-stage-paused"];
    const restarted = stages["publication-stage-restarted"];
    const blocked = stages["publication-stage-blocking-b"];
    const final = stages["publication-stage-final"];
    const ownCopy = state => replayCopy({ window_replay_copies:
      state?.window_replay_copies?.filter(copy => copy[0] === id) }, submit, "bound", true);
    check(stateRows(paused).length === 9 && ownCopy(paused), "replay-copy");
    check(stateRows(restarted).length === 9 && ownCopy(restarted), "replay-copy");
    check(stateRows(blocked).length === 13 && ownCopy(blocked), "replay-copy");
    check(stateRows(final).length === 15, "snapshot");
  } else if (rule.publicationReview) {
    const direct = {
      "restore-publication-identities": [["first-publication", 3], ["later-publication", 3]],
      "restore-concurrent-owner": [[rule.postCrashPauseSnapshot ? "concurrent-restart" : "owner-lock-contention", 3]],
      "restore-lost-success-response": [[rule.postCrashPauseSnapshot ? "lost-response-restart" : "published-no-response", 3]],
      "restore-prepared-exact-name-directory": [["prepared-exact-name-directory", 3]],
      "restore-prepared-total-loss": [["prepared-total-loss", 3], ["prepared-total-loss-closed", 4]],
      "restore-stage-owner-retry": [["stage-owner-retry", 3]],
      "restore-own-stage-capacity-retry": [["own-stage-capacity-retry", 3]],
      "restore-global-stage-capacity-expansion": [["global-stage-capacity-held", 4], ["global-stage-capacity-expanded", 5]],
      "restore-publication-row-limit": [["publication-row-limit", 2], ["publication-row-expanded", 3]],
      "restore-automatic-stage-retry": [["automatic-stage-restarted", 2], ["automatic-stage-retry", 2]],
      "restore-postcommit-store-barrier": [["postcommit-barrier", 3], ["postcommit-barrier-retry", 3]],
    }[name] ?? (name.startsWith("transaction-db-recheck-") ? [
      ["between-decisions", ["malformed-receipt", "preexisting-terminal-row", "contradictory-opening"].some(s => name.endsWith(s)) ? 3 : 2],
      ["after-restart", rows.length],
    ] : []);
    if (rule.postCrashPauseSnapshot && name === "restore-concurrent-owner") {
      check(stages["owner-lock-contention"]?.arrivals === 2, "owner-lock-contention");
    }
    if (rule.postCrashPauseSnapshot && name === "restore-lost-success-response") {
      const paused = stages["published-no-response"];
      check(paused?.pendingMatchesReplay === true && paused.damagedExists === true, "published-no-response");
    }
    for (const [label, count] of direct) {
      const restartCensus = rule.postCrashPauseSnapshot &&
        ["restore-concurrent-owner", "restore-lost-success-response"].includes(name);
      const captured = restartCensus ? stages[label]?.after?.logical_state : stages[label];
      if (restartCensus) check(stages[label]?.exit_code === 0, "census");
      check(stateRows(captured).length === count, "snapshot");
    }
  } else if (rule.restore) {
    check(replayCopy(requireStage("held", 2).state, submit, "bound", false), "replay-copy");
    requireStage("original");
  }
  if (rule.terminal === "recovery_unresolved") {
    const upgraded = name.endsWith("-upgraded-store");
    const receipt = stages[upgraded ? "owner-close-upgraded-store" : "owner-close"];
    const held = requireStage("owner-close-held", 3).state;
    const restart = requireStage("owner-close-held-after-restart", 3).state;
    if (upgraded) requireStage("owner-close-upgraded-held", 3);
    else transport("owner-close-non-owner");
    const closed = requireStage(upgraded ? "owner-close-upgraded-closed" : "owner-closed").state;
    check(ownerReplies(receipt, upgraded, rows.at(-1)), "owner-retry");
    check(receipt?.provenance === (upgraded ? "real_interrupted_apply_then_threads_rollback_to_exact_v020_then_daemon_upgrade" :
      "supported_owner_ipc_daemon_intake_and_real_scheduler_interruption"), "provenance");
    const columns = receipt?.state?.audit_all_columns;
    check(Array.isArray(columns) && equal(receipt.close_rows, columns.slice(-1)) && (upgraded ||
      (equal(receipt.intent_rows, columns.slice(2, 3)) && Array.isArray(held?.target_bytes) &&
       receipt.target_sha256 === createHash("sha256").update(Buffer.from(held.target_bytes)).digest("hex"))), "owner-state");
    check([held, restart].every(s => replayCopy(s, submit, "bound", false)) &&
      replayCopy(closed, submit, "absent"), "replay-copy");
    check(stateRows(receipt?.state).length === rows.length && Array.isArray(held?.target_bytes) &&
      [restart, closed, receipt?.state].every(s => equal(held.target_bytes, s?.target_bytes)), "owner-state");
  }
  if (["wrong-replay-bytes", "lost-after-deadline", "restored-without-veto"].includes(name)) {
    const wrong = name === "wrong-replay-bytes";
    check(request?.method === "POST" && request.path === "/api/v1/internal/threads/test-clock/tick" &&
      response?.status === 200 && response.body?.source === "deterministic_fixture" && response.body.ok === true &&
      response.body.processed === 0 && Date.parse(response.body.now) === Date.parse(submit.submitted_at) + 7200000, "tick");
    const pair = ["first-restart", "second-restart"].map(label => requireStage(label));
    for (const s of pair) {
      target(s.state);
      check(s.window?.classification === (wrong ? "orphaned_opening" : "open_unverified") &&
        equal(s.window.artifacts, { pending: wrong ? 0 : 1, claims: 0, quarantine: 0, untrusted: 0 }), "census");
      check(replayCopy(s.state, submit, wrong ? "mismatch" : "bound", !wrong), "replay-copy");
    }
    const [a, b] = pair.map(x => x.state);
    check(Array.isArray(a?.target_bytes) && equal(a.target_bytes, b?.target_bytes) &&
      equal(a.window_replay_copies, b?.window_replay_copies), "restart");
  }
  if (rule.route === "release-refused") {
    const w = census?.windows?.[0];
    check(w?.classification === "unprovable_apply" && w.artifacts?.pending === 1, "census");
    check(release === (name.endsWith("mismatch") ? "capability was rejected" : "capability is invalid"), "release");
  }
  if (name === "restored-fresh-intake-lost-reply") {
    const retry = stages.retry;
    check(retry?.original === id && retry.visibility_interrupted === true && retry.replacement !== id &&
      retry.replacement === rows[2]?.proposal_id && retry.retry?.idempotent === true &&
      retry.retry.proposalId === retry.replacement && retry.retry.ok === true && retry.retry.disposition === "submitted" &&
      response?.status === 202 && equal(response.body, retry.retry), "replacement-retry");
  }
  if (name === "restored-replacement-predates-deadline") {
    requireStage("stale-replacement");
    check(Date.parse(rows[2]?.submitted_at) < Date.parse(detail(rows[1]).deadline) && response?.status === 409 &&
      response.body?.why === "proposal-replacement-fresh-window-required" && response.body.blocked === true &&
      response.body.proposalId === id && response.body.replacementProposalId === rows[2]?.proposal_id, "replacement");
  }
  if (name.startsWith("restored-supersession-")) {
    check(replayCopy(requireStage("held", 2).state, submit, "bound", true), "replay-copy");
    if (name === "restored-supersession-veto") {
      const refusal = stages["unauthenticated-transport"];
      if (platform === "windows") {
        check(equal(refusal, { transport: "tcp", connection: "refused", owner_pipe_revision_matches: true }), "transport");
      } else transport("unauthenticated-transport");
      requireStage("unauthenticated", 4);
    }
    requireStage("original-terminal");
    requireStage("replacement-terminal");
  }
  if (name === "post-marker-duplicate-opening") {
    for (const label of ["deadline", "restart"]) check(requireStage(label).window?.classification === "inconsistent_history", "census");
  }
  if (/^(quarantined-|untrusted-)/.test(name) || name === "post-marker-audit-only-orphan") {
    const orphan = name === "post-marker-audit-only-orphan";
    const diverged = rule.terminal === "evidence_diverged" || name === "untrusted-with-copy-held";
    const copy = diverged || name === "quarantined-replays-held";
    const pre = orphan ? ["before-deadline"] : ["quarantined", "before-deadline"];
    if (name === "quarantined-transient-read") pre.push("transient-read");
    for (const label of [...pre, "deadline", "after-first-restart", "after-second-restart"]) {
      const closed = !!rule.terminal && !pre.includes(label);
      const s = requireStage(label, rows.length - Number(!!rule.terminal && !closed));
      target(s.state, diverged);
      if (experiment) retainedUntrusted(s.window);
      check(replayCopy(s.state, submit, copy && !closed ? "bound" : "absent", false), "replay-copy");
      const held = orphan ? "orphaned_opening" : rule.injected ? "unprovable_apply" :
        name.startsWith("untrusted-") ? "untrusted_artifacts" : "quarantined_opening";
      check(s.window?.classification === (closed ? "typed_terminal_recorded" : held), "census");
    }
  }
  if (name === "restored-transient-read") {
    for (const label of ["after-read-failure", "after-restart"]) check(replayCopy(requireStage(label).state, submit, "bound", true), "replay-copy");
  }
  if (name.startsWith("audit-lifecycle-") && !rule.terminal) {
    if (rule.intent) {
      const c = stages["real-claim"];
      check(c?.opening_provenance === "supported_owner_ipc_daemon_intake" &&
        c.claim_and_intent_provenance === "daemon_scheduler_at_deadline_before_final_commit" &&
        c.interruption === "owned_process_termination_at_existing_test_pause_not_physical_power_loss", "provenance");
      check(stateRows(c?.state).length === 3, "snapshot");
      for (const label of ["crash-left-claim", name.endsWith("-partial-target") ? "partial-target" : "replayed-claim",
        "real-claim-second-restart"]) {
        const s = requireStage(label);
        check(s.window?.classification === "unprovable_apply", "census");
        check(replayCopy(s.state, submit, "bound", false), "replay-copy");
      }
    } else {
      const orphan = rule.route === "pre-marker-review";
      for (const label of ["before-restart", "after-restart", "second-restart"]) {
        const s = requireStage(label);
        const expected = orphan ? "orphaned_opening" : rule.injected ? "unprovable_apply" :
          label === "before-restart" ? "open_unverified" : "quarantined_opening";
        check(s.window?.classification === expected, "census");
        check(replayCopy(s.state, submit, orphan ? "absent" : "bound", false), "replay-copy");
      }
    }
  }
  return [...findings].sort();
}
