// Reviewed producer identities and fixture deltas. No expectations come from
// the input archive. The required compatibility inventory stays independent.
import { isDeepStrictEqual as equal } from "node:util";
import { cases, inventory, captureKind } from "./daemon-recovery-cases.mjs";

const candidate = "3b86e014b447ed615bc728d3bced9889d7682ad7";
const deliveredCapacity = "510dcfe127b555d89e3b3f014aa5089cbdf3c770";
const protectedMain = "8181bc7e223c572a60a53401fc50fb5959f5754c";
const followup = "8f906af6e5fb77adaaebb7c764a290a0e9f5bef1";
const finalRecovery = "fc215f19305e3f8a38df1c1bb1f16bd7d5ae7570";
const qualifiedRecovery = "43c317afd1ab785238ccac76c6204176693e21e4";
const privacyFixedRecovery = "5b1f712d15a82fe7e61ddb6d8b3f9ed6d8053829";
const publicationRecovery = "25d6c4507f0acabfbfa77e84c1c2530dec3c2515";
const publicationQualified = "df2bae16cbc8fb23b71b284842b05a34c18d8ca9";
const publicationWindowsFixed = "cf970e4b91057f9b5217c505ba823c8b1cdd81fd";
const publicationCrashProved = "d79c8561a9e9fef74aa410bed5c2793bd231d4c1";
const publicationSources = [publicationRecovery, publicationQualified, publicationWindowsFixed, publicationCrashProved];
const trees = new Map([
  [inventory.coven_ref, "9cb775080f770235bdd5f96d1922aadcb2b8aa40"],
  ["31af0f7105395466d2b50821bc0da99794f8e43a", "20fbda457f71911e41bb9e7d509f442fa72665e8"],
  ["33fbded518c544c35ec2679432f5ed7a2c7a946b", "fd2430204bcf304f728d4e0e68357c5deb11c3e3"],
  ["db1430e981ae210ff166f88afd8193b8d279f748", "aa349860e7dc184dd62bc267fa21abdc1c2bdc40"],
  [candidate, "b82ef794713f28f53e00ef3d9531f07ca3323558"],
  [deliveredCapacity, "68e57f579acade3a9386125c79f426f824921125"],
  [protectedMain, "5d9460ab298615a79db475271e68319c624bf4f4"],
  [followup, "6ced092f7b85cbf3788f347a48a03aeb217375d4"],
  [finalRecovery, "b3ba9bfda348cefa833d37f492f6be81904a878f"],
  [qualifiedRecovery, "19c1fa1ac202318ee77022f118bc5edaae263d97"],
  [privacyFixedRecovery, "b3a4621c122a75598a373730a3d690e9483d1b60"],
  [publicationRecovery, "fa59f38df3d6c868a26cf71bfe711902aeaa8020"],
  [publicationQualified, "56a5e6316ca64b847aab3bd7113bfb02c22c0cbb"],
  [publicationWindowsFixed, "1d658d20e0ab2bf374687d20729b349ea6f7fcf0"],
  [publicationCrashProved, "f1cf0810f02ecf30eb04adb91c292bbd2de5ed03"],
]);
const oldName = "untrusted-with-copy-held", newName = "untrusted-diverged";
const added = "restore-untrusted-interrupt-diverged";
const followupNames = ["probe-capacity", "mismatch-no-artifact", "mismatch-retained-damage",
  "restore-total-loss", "restore-capacity-measure", "restore-capacity-exact", "restore-capacity-short",
  "transaction-live-recheck", "transaction-inventory-unknown", "transaction-inventory-claim"];
const finalNames = ["terminal-capacity-hold-retry", "restore-stage-unrelated-liveness"];
const publicationNames = ["restore-publication-identities", "restore-concurrent-owner",
  "restore-lost-success-response", "restore-prepared-exact-name-directory",
  "restore-prepared-total-loss", "restore-stage-owner-retry", "restore-own-stage-capacity-retry",
  "restore-global-stage-capacity-expansion", "restore-publication-row-limit",
  "restore-automatic-stage-retry", "restore-postcommit-store-barrier",
  ...["replay-removed", "replay-replaced", "reservation", "malformed-receipt",
    "preexisting-terminal-row", "contradictory-opening", "same-close-reason"].map(x => "transaction-db-recheck-" + x)];
const lifecycle = "crates/coven-cli/tests/support/threads_audit_lifecycle_cases.rs";

export function profile(sha, platform) {
  if (!trees.has(sha)) throw new Error("unreviewed producer");
  if (!["linux", "macos", "windows"].includes(platform)) throw new Error("unknown platform");
  if ([protectedMain, finalRecovery, qualifiedRecovery, privacyFixedRecovery, ...publicationSources].includes(sha) && platform !== "macos") {
    throw new Error("unreviewed producer platform");
  }
  const rules = structuredClone(cases);
  const fixtures = { ...inventory.source_sha256 };
  const names = [...inventory.common, ...(platform === "windows" ? [] : inventory.unix),
    ...(platform === "linux" ? inventory.linux : [])];
  rules.get(oldName)[0].verifyWard = true;
  if ([deliveredCapacity, protectedMain].includes(sha)) {
    fixtures[lifecycle] = "640b5ad28dbc9d12856d50e4b879152e76e6461f9cc6941154363f4fa7648831";
    names.push("probe-capacity");
    rules.set("probe-capacity", [{ terminal: null, disposition: "capacity-hold", route: "owner-restore" }]);
  }
  if ([candidate, followup, finalRecovery, qualifiedRecovery, privacyFixedRecovery, ...publicationSources].includes(sha)) {
    fixtures[lifecycle] = "996ca981eea360dcfbbf99080379a0df5a34380fac841f8ea805f0e6184d3edb";
    names[names.indexOf(oldName)] = newName;
    names.push(added);
    rules.delete(oldName);
    const rejected = { verifyWard: true, terminal: "evidence_diverged", disposition: "recorded" };
    rules.set(newName, [rejected]);
    rules.set(added, [{ ...rejected, restore: true, interruptedDivergence: true }]);
    rules.set("restore-refuse-untrusted-diverged", rules.get("restore-refuse-diverged"));
    for (const windows of rules.values()) {
      for (const rule of windows) if (rule.restore) rule.rationale = "Review the verified original";
    }
  }
  if ([followup, finalRecovery, qualifiedRecovery, privacyFixedRecovery, ...publicationSources].includes(sha)) {
    fixtures[lifecycle] = "b5ae228e973bd178fa8f031fe30f59b840545e6e36fe4194f17629d36ca36211";
    names.push(...followupNames);
    rules.set("probe-capacity", [{ terminal: null, disposition: "capacity-hold", route: "owner-restore" }]);
    for (const name of ["mismatch-no-artifact", "mismatch-retained-damage"]) {
      rules.set(name, [{ terminal: null, disposition: "integrity-hold", route: "wrong-replay-bytes" }]);
    }
    rules.set("restore-total-loss", [{ terminal: "revalidation_failed", disposition: "recorded",
      restore: true, rationale: "Review the verified original" }]);
    for (const suffix of ["measure", "exact", "short"]) {
      rules.set("restore-capacity-" + suffix, [{ terminal: null, disposition: "owner-action",
        route: "veto-or-supersede", restore: true, rationale: "Review the verified original" }]);
    }
    for (const name of ["transaction-live-recheck", "transaction-inventory-unknown"]) {
      rules.set(name, [{ terminal: "evidence_diverged", disposition: "recorded" }]);
    }
    rules.set("transaction-inventory-claim", [{ terminal: null, disposition: "ambiguous-claim",
      route: "investigate-claim" }]);
  }
  if ([finalRecovery, qualifiedRecovery, privacyFixedRecovery, ...publicationSources].includes(sha)) {
    fixtures[lifecycle] = sha === finalRecovery
      ? "55b8da71979c58f7bedcb566ebcd0253012c8e9df15fff18afe3ae01343a82b5"
      : sha === qualifiedRecovery
        ? "184381886d575ff326967888a13845fc9442c00e913bd4a2c707e4726bd12a87"
        : sha === privacyFixedRecovery
          ? "bc26c6b3834b20f6732efb39398e8375de47d4f2568c2b454d2a85a4418b4c3f"
          : sha === publicationRecovery
            ? "26df8d0fa63e3a27ff968d4a2a0e9433248da90474462c7e1e7729a8acd47419"
          : sha === publicationWindowsFixed
            ? "ab4c07c6724a410dc8b3919ada1469f6d05d45636c78a5e16ec7407583b4ca4e"
            : sha === publicationCrashProved
              ? "e556346e93758d5cb52a46faff3b7796063b19899b6385ffab2de8d733af3290"
              : "c6b6820a4c3e85504f8b89116e2d9992788aa84db9b40e20619936a4dea78d4a";
    names.push(...finalNames);
    rules.set("terminal-capacity-hold-retry", [{ terminal: "evidence_diverged", disposition: "recorded" }]);
    rules.set("restore-stage-unrelated-liveness", [
      { terminal: "evidence_diverged", disposition: "recorded", restore: true,
        rationale: "Review the verified original" },
      { terminal: "revalidation_failed", disposition: "recorded" },
      { terminal: "applied", disposition: "recorded", intent: true, applyAudit: true },
      { terminal: "vetoed", disposition: "recorded" },
    ]);
  }
  if (publicationSources.includes(sha)) {
    const postCrashPauseSnapshot = [publicationWindowsFixed, publicationCrashProved].includes(sha);
    // Only the helper visibility changed so the new post-COMMIT barrier test
    // can reuse its existing quiescent-store baseline.
    fixtures["crates/coven-cli/tests/support/threads_ward_power_loss_cases.rs"] =
      "cba234a8b5aa14d6bcd9b0d0a781ba7f160be04b363212896e4eac0136f84b21";
    names.push(...publicationNames);
    const restored = { terminal: null, disposition: "owner-action", route: "veto-or-supersede",
      restore: true, rationale: "Review the verified original" };
    for (const name of ["restore-publication-identities", "restore-concurrent-owner",
      "restore-lost-success-response",
      "restore-stage-owner-retry", "restore-own-stage-capacity-retry", "restore-publication-row-limit",
      "restore-postcommit-store-barrier"]) rules.set(name, [restored]);
    // The earlier producer asserted the hold but did not retain a Ward export.
    rules.set("restore-prepared-exact-name-directory", sha === publicationRecovery ? [] : [{
      terminal: null, disposition: "untrusted-artifacts", route: "investigate-artifact",
      restore: true, rationale: "Review the verified original",
    }]);
    rules.set("restore-prepared-total-loss", [{ terminal: "revalidation_failed", disposition: "recorded",
      restore: true, rationale: "Review the verified original" }]);
    rules.set("restore-global-stage-capacity-expansion", [
      { terminal: null, disposition: "in-window", route: "independent-window" }, restored,
    ]);
    rules.set("restore-stage-unrelated-liveness", [
      { terminal: null, disposition: "unproven-authority", route: "missing-binding",
        restore: true, rationale: "Review the verified original", captureJsonl: true, publicationStage: true,
        ...(postCrashPauseSnapshot ? { postCrashPauseSnapshot: true } : {}) },
      { terminal: "revalidation_failed", disposition: "recorded" },
      { terminal: "applied", disposition: "recorded", intent: true, applyAudit: true },
      { terminal: "vetoed", disposition: "recorded" },
    ]);
    rules.set("restore-automatic-stage-retry", [{ terminal: null, disposition: "owner-action",
      route: "veto-or-supersede" }]);
    for (const suffix of ["replay-removed", "replay-replaced", "same-close-reason"]) {
      rules.set("transaction-db-recheck-" + suffix, [{ terminal: "evidence_diverged", disposition: "recorded",
        ...(suffix === "same-close-reason" ? {} : { snapshotOnly: true }) }]);
    }
    for (const suffix of ["reservation", "malformed-receipt", "contradictory-opening"]) {
      rules.set("transaction-db-recheck-" + suffix, [{ terminal: null, disposition: "integrity-hold",
        route: suffix === "reservation" ? "resolve-reservation" : "invalid-intent",
        ...(suffix === "malformed-receipt" ? { restore: true, injectedMalformedReceipt: true } : {}),
        ...(suffix === "contradictory-opening" ? { openings: 2 } : {}),
      }]);
    }
    rules.set("transaction-db-recheck-preexisting-terminal-row", [
      { terminal: "evidence_diverged", disposition: "contradiction", route: "invalid-intent",
        snapshotOnly: true, injectedPrematureTerminal: true },
    ]);
    for (const name of publicationNames) {
      rules.set(name, rules.get(name).map(rule => ({ ...rule, publicationReview: true,
        ...(postCrashPauseSnapshot && ["restore-concurrent-owner", "restore-lost-success-response"].includes(name)
          ? { postCrashPauseSnapshot: true } : {}) })));
    }
  }
  if (new Set(names).size !== names.length || names.some(n => !rules.has(n))) throw new Error("incomplete matrix");
  return { sha, tree: trees.get(sha), fixtures, names: names.sort(), rules, platform };
}

export function processId({ scenario, run_id }) {
  const suffix = run_id.slice(scenario.length);
  const match = /^-([1-9]\d*)-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.exec(suffix);
  if (!run_id.startsWith(scenario) || !match) throw new Error("invalid journey identity");
  return match[1];
}

const key = scenario => scenario === oldName ? newName : scenario;

function experimentEvents(name) {
  if (followupNames.includes(name)) {
    const events = [[0, "proposal_submitted", "staged:scheduled"], [0, "proposal_window_opened", "window-opened"]];
    if (name === "restore-total-loss" || name.startsWith("restore-capacity-")) {
      events.push([0, "validation_verdict", "proposal-restore"]);
    }
    if (name === "restore-total-loss") events.push([0, "proposal_rejected", "revalidation_failed"]);
    if (["transaction-live-recheck", "transaction-inventory-unknown"].includes(name)) {
      events.push([0, "proposal_rejected", "evidence_diverged"]);
    }
    return events;
  }
  if (![oldName, newName, added].includes(name)) return null;
  const events = [[0, "proposal_submitted", "staged:scheduled"], [0, "proposal_window_opened", "window-opened"]];
  if (name === added) events.push([0, "validation_verdict", "proposal-restore"]);
  if (name !== oldName) events.push([0, "proposal_rejected", "evidence_diverged"]);
  return events;
}

function finalEventTypes(name, p) {
  const opening = ["proposal_submitted", "proposal_window_opened"];
  if (publicationNames.includes(name)) {
    if (name === "restore-prepared-exact-name-directory") return p.sha === publicationRecovery
      ? null : [[...opening, "validation_verdict"]];
    const receipt = "validation_verdict", rejected = "proposal_rejected";
    if (name === "restore-global-stage-capacity-expansion") return [opening, [...opening, receipt]];
    if (name === "restore-prepared-total-loss") return [[...opening, receipt, rejected]];
    if (name === "transaction-db-recheck-contradictory-opening") return [[...opening, "proposal_window_opened"]];
    if (name === "transaction-db-recheck-malformed-receipt") return [[...opening, receipt]];
    if (["transaction-db-recheck-replay-removed", "transaction-db-recheck-replay-replaced",
      "transaction-db-recheck-preexisting-terminal-row", "transaction-db-recheck-same-close-reason"].includes(name)) {
      return [[...opening, rejected]];
    }
    if (name.startsWith("transaction-db-recheck-") || name === "restore-automatic-stage-retry") return [opening];
    return [[...opening, receipt]];
  }
  if (name === "terminal-capacity-hold-retry") return [[...opening, "proposal_rejected"]];
  if (name === "restore-stage-unrelated-liveness" && publicationSources.includes(p.sha)) return [
    [...opening, "validation_verdict"],
    [...opening, "proposal_rejected"],
    [...opening, "validation_verdict", "apply_audit", "proposal_approved"],
    [...opening, "proposal_vetoed"],
  ];
  if (name === "restore-stage-unrelated-liveness") return [
    [...opening, "validation_verdict", "proposal_rejected"],
    [...opening, "proposal_rejected"],
    [...opening, "validation_verdict", "apply_audit", "proposal_approved"],
    [...opening, "proposal_vetoed"],
  ];
  return null;
}

function index(p, results) {
  if (!equal(results.map(j => j.scenario).sort(), p.names)) throw new Error("unclassified scenario inventory");
  const entries = new Map();
  for (const { scenario, findings: issues, windows, source, events } of results) {
    if (entries.has(key(scenario))) throw new Error("ambiguous inventory alias");
    const findings = [...issues], sequence = experimentEvents(scenario);
    if (sequence && !equal(sequence, events)) findings.push("sequence");
    const types = finalEventTypes(scenario, p);
    if (types && !equal(types, types.map((_, i) => events.filter(e => e[0] === i).map(e => e[1])))) {
      findings.push("sequence");
    }
    const expected = p.rules.get(scenario).map(r => ({
      terminal: r.terminal, openings: r.openings ?? 1, receipts: Number(!!r.restore),
      intents: Number(!!(r.intent || r.injected)), terminal_count: Number(!!r.terminal),
    }));
    const observed = windows.map(w => ({
      terminal: w.terminal, openings: w.openings, receipts: w.restore_ids.length,
      intents: w.intent_ids.length, terminal_count: w.terminal_count,
    }));
    const routes = p.rules.get(scenario).map(r => ({ disposition: r.disposition, next: r.route ?? r.terminal }));
    const capture = captureKind(scenario, p.rules);
    const evidence = findings.length ? "review-required" : capture === "none" ? "no-audit-evidence" :
      windows.some(w => !w.terminal_count) ? "open" : "recorded";
    entries.set(key(scenario), { scenario, expected, routes, observed, source, capture, events, evidence,
      proposals: windows.map(w => w.proposal), findings, unexpected: findings.length > 0 || !equal(expected, observed) });
  }
  return entries;
}

export function compare(left, a, right, b) {
  if (left.platform !== right.platform) throw new Error("compare the same platform");
  const l = index(left, a), r = index(right, b);
  const matrix = [...new Set([...l.keys(), ...r.keys()])].sort().map(scenario => ({
    scenario, left: l.get(scenario) ?? null, right: r.get(scenario) ?? null,
  }));
  const changes = [], unexpected = [];
  for (const { scenario, left: x, right: y } of matrix) {
    const delta = { scenario, inventory: !x ? "added" : !y ? "removed" : x.scenario === y.scenario ? "same" : "renamed",
      expected_change: !equal(x?.expected, y?.expected), observed_change: !equal(x?.observed, y?.observed),
      event_change: !equal(x?.events, y?.events), route_change: !equal(x?.routes, y?.routes) };
    if (x?.unexpected || y?.unexpected || (delta.event_change && !delta.expected_change)) unexpected.push(delta);
    if (delta.inventory !== "same" || delta.expected_change || delta.observed_change || delta.route_change || delta.event_change) changes.push(delta);
  }
  return { status: unexpected.length ? "review-required" : "matches-reviewed-behavior", changes, unexpected, matrix };
}
