import assert from "node:assert/strict";
import test from "node:test";
import { profile, compare, processId } from "../lib/daemon-transitions.mjs";

const base = "31af0f7105395466d2b50821bc0da99794f8e43a";
const head = "3b86e014b447ed615bc728d3bced9889d7682ad7";
const before = profile(base, "macos"), after = profile(head, "macos");
const old = "untrusted-with-copy-held", next = "untrusted-diverged", added = "restore-untrusted-interrupt-diverged";

test("reviewed changes are local to a source and platform", () => {
  assert.equal(before.names.length, 197);
  assert.equal(after.names.length, 198);
  assert.equal(profile(head, "windows").names.length, 171);
  assert.equal(profile(head, "linux").names.length, 199);
  assert.equal(before.rules.get(old)[0].terminal, null);
  assert.equal(after.rules.get(next)[0].terminal, "evidence_diverged");
  assert.equal(after.rules.get(added)[0].restore, true);
  assert.equal(after.rules.has(old), false);
  assert.equal(before.rules.has(added), false);
  assert.throws(() => profile("a".repeat(40), "macos"), /unreviewed/);
  assert.throws(() => profile(head, "unix"), /platform/);
});

test("join on scenario and opening position, retaining original proposal identifiers", () => {
  const opening = [[0,"proposal_submitted","staged:scheduled"], [0,"proposal_window_opened","window-opened"]];
  const close = [0,"proposal_rejected","evidence_diverged"];
  const histories = { [old]: opening, [next]: [...opening,close], [added]: [...opening,[0,"validation_verdict","proposal-restore"],close] };
  const results = p => p.names.map(scenario => ({ scenario, findings: [], events: histories[scenario], windows: p.rules.get(scenario).map(r => ({
    proposal: p.sha + scenario, terminal: r.terminal, terminal_count: Number(!!r.terminal),
    openings: r.openings ?? 1, restore_ids: r.restore ? [3] : [], intent_ids: r.intent || r.injected ? [4] : [],
  })) }));
  const a = results(before), b = results(after);
  const run = () => compare(before, a, after, b);
  const ok = run();
  assert.equal(ok.status, "matches-reviewed-behavior");
  assert.deepEqual(ok.changes.map(x => x.scenario).sort(), [next, added, "restore-refuse-untrusted-diverged"].sort());
  assert.equal(ok.matrix.length, 198);
  assert.equal(ok.matrix.find(x => x.scenario === next).left.scenario, old);
  assert.equal(compare(after,b,before,a).matrix.find(x => x.scenario === added).right, null);
  assert.throws(() => compare(before,a,profile(head,"windows"),b), /platform/);
  const held = b.find(j => j.scenario === "wrong-replay-bytes").windows[0];
  held.terminal = "revalidation_failed";
  held.terminal_count = 1;
  const closed = b.find(j => j.scenario === next).windows[0];
  closed.terminal = null;
  closed.terminal_count = 0;
  assert.deepEqual(run().unexpected.map(x => x.scenario).sort(), [next,"wrong-replay-bytes"].sort());
  b[0].scenario = "unreviewed";
  assert.throws(run, /inventory/);
});

test("run identity includes the producing process and exact scenario", () => {
  const m = { scenario: "a-b", run_id: "a-b-123-9d703ea5-6188-45d2-a014-f32a6995d052" };
  assert.equal(processId(m), "123");
  assert.throws(() => processId({ ...m, scenario: "a" }), /identity/);
});

test("an unexplained history change cannot hide behind identical totals", () => {
  const results = before.names.map(scenario => ({ scenario, findings: [], events: [], windows: before.rules.get(scenario).map(r => ({
    proposal: "a", terminal: r.terminal, terminal_count: Number(!!r.terminal),
    openings: r.openings ?? 1, restore_ids: r.restore ? [3] : [], intent_ids: r.intent || r.injected ? [4] : [],
  })) }));
  results.find(j => j.scenario === old).events = [[0,"proposal_submitted","staged:scheduled"],[0,"proposal_window_opened","window-opened"]];
  const changed = structuredClone(results);
  changed.find(j => j.scenario === "restore-untrusted").events.push("unexpected event");
  const report = compare(before, results, before, changed);
  assert.equal(report.status, "review-required");
  assert.deepEqual(report.unexpected.map(j => j.scenario), ["restore-untrusted"]);
  assert.equal(report.matrix.find(x => x.scenario === "approval_tier_load_unknown").left.evidence, "no-audit-evidence");
});

import { readFileSync } from "node:fs";
test("every reviewed position has an indexed next step or explicit gap", () => {
  const guide = readFileSync(new URL("../../docs/testing/recovery-comparison.md", import.meta.url), "utf8");
  for (const sha of [base, head]) {
    const p = profile(sha, "linux");
    assert.deepEqual([...p.rules.keys()].sort(), p.names);
    for (const rules of p.rules.values()) {
      for (const r of rules) assert.ok(guide.includes("| `" + (r.route ?? r.terminal) + "` |"), r.route ?? r.terminal);
    }
  }
});

test("expected settlement cannot absorb unrelated events", () => {
  const a = before.names.map(scenario => ({ scenario, findings: [], windows: [], events: [] }));
  const b = after.names.map(scenario => ({ scenario, findings: [], windows: [], events: [] }));
  const verdict = compare(before, a, after, b);
  assert.ok(verdict.matrix.find(x => x.scenario === next).right.findings.includes("sequence"));
  assert.ok(verdict.matrix.find(x => x.scenario === added).right.findings.includes("sequence"));
});

test("December 30 main retains the reviewed pre-settlement daemon and fixtures", () => {
  const prior = profile("33fbded518c544c35ec2679432f5ed7a2c7a946b", "macos");
  const sha = "db1430e981ae210ff166f88afd8193b8d279f748";
  assert.deepEqual(profile(sha, "macos"), {
    ...prior, sha, tree: "aa349860e7dc184dd62bc267fa21abdc1c2bdc40",
  });
  assert.throws(() => profile(sha.slice(0, -1) + "9", "macos"), /unreviewed/);
});

test("reviewed December 31 recovery follow-up keeps each new hold and terminal distinct", () => {
  const sha = "8f906af6e5fb77adaaebb7c764a290a0e9f5bef1";
  const p = profile(sha, "macos");
  assert.equal(p.tree, "6ced092f7b85cbf3788f347a48a03aeb217375d4");
  assert.equal(p.fixtures["crates/coven-cli/tests/support/threads_audit_lifecycle_cases.rs"],
    "b5ae228e973bd178fa8f031fe30f59b840545e6e36fe4194f17629d36ca36211");
  assert.equal(p.names.length, after.names.length + 10);
  assert.equal(profile(sha, "linux").names.length, 209);
  assert.equal(profile(sha, "windows").names.length, 181);
  assert.equal(p.rules.get("probe-capacity")[0].terminal, null);
  for (const name of ["mismatch-no-artifact", "mismatch-retained-damage"]) {
    assert.equal(p.rules.get(name)[0].terminal, null);
    assert.equal(p.rules.get(name)[0].route, "wrong-replay-bytes");
  }
  assert.deepEqual(p.rules.get("restore-total-loss").map(r => [r.terminal, r.restore]),
    [["revalidation_failed", true]]);
  for (const suffix of ["measure", "exact", "short"]) {
    assert.deepEqual(p.rules.get("restore-capacity-" + suffix).map(r => [r.terminal, r.restore]),
      [[null, true]]);
  }
  for (const name of ["transaction-live-recheck", "transaction-inventory-unknown"]) {
    assert.equal(p.rules.get(name)[0].terminal, "evidence_diverged");
  }
  assert.equal(p.rules.get("transaction-inventory-claim")[0].terminal, null);
  assert.deepEqual(after.rules.get("restore-untrusted-interrupt-diverged"),
    p.rules.get("restore-untrusted-interrupt-diverged"));
  const results = p.names.map(scenario => ({ scenario, findings: [], events: [], windows: [] }));
  const verdict = compare(p, results, p, results);
  assert.ok(verdict.matrix.find(x => x.scenario === "restore-total-loss").right.findings.includes("sequence"));
  assert.ok(verdict.matrix.find(x => x.scenario === "transaction-inventory-claim").right.findings.includes("sequence"));
});

test("delivered capacity-only main has a distinct reviewed scenario inventory", () => {
  const sha = "510dcfe127b555d89e3b3f014aa5089cbdf3c770";
  const p = profile(sha, "macos");
  assert.equal(p.tree, "68e57f579acade3a9386125c79f426f824921125");
  assert.equal(p.fixtures["crates/coven-cli/tests/support/threads_audit_lifecycle_cases.rs"],
    "640b5ad28dbc9d12856d50e4b879152e76e6461f9cc6941154363f4fa7648831");
  assert.equal(p.names.length, 198);
  assert.equal(profile(sha, "linux").names.length, 199);
  assert.equal(profile(sha, "windows").names.length, 171);
  assert.equal(p.rules.get("probe-capacity")[0].terminal, null);
  assert.equal(p.rules.has("untrusted-diverged"), false);
  assert.equal(p.rules.has("transaction-live-recheck"), false);
});

test("final recovery candidate binds both new daemon journeys to one reviewed tree", () => {
  const sha = "fc215f19305e3f8a38df1c1bb1f16bd7d5ae7570";
  const p = profile(sha, "macos");
  assert.equal(p.tree, "b3ba9bfda348cefa833d37f492f6be81904a878f");
  assert.equal(p.fixtures["crates/coven-cli/tests/support/threads_audit_lifecycle_cases.rs"],
    "55b8da71979c58f7bedcb566ebcd0253012c8e9df15fff18afe3ae01343a82b5");
  assert.equal(p.names.length, after.names.length + 12);
  assert.deepEqual(p.rules.get("terminal-capacity-hold-retry").map(r => r.terminal), ["evidence_diverged"]);
  assert.deepEqual(p.rules.get("restore-stage-unrelated-liveness").map(r => [r.terminal, !!r.restore]), [
    ["evidence_diverged", true], ["revalidation_failed", false], ["applied", false], ["vetoed", false],
  ]);
  assert.throws(() => profile(sha, "linux"), /unreviewed producer platform/);
  assert.throws(() => profile(sha, "windows"), /unreviewed producer platform/);
  const results = p.names.map(scenario => ({ scenario, findings: [], events: [], windows: [] }));
  const verdict = compare(p, results, p, results);
  for (const name of ["terminal-capacity-hold-retry", "restore-stage-unrelated-liveness"]) {
    assert.ok(verdict.matrix.find(x => x.scenario === name).right.findings.includes("sequence"));
  }
});

test("retained audit snapshots define a separate qualified producer identity", () => {
  const sha = "43c317afd1ab785238ccac76c6204176693e21e4";
  const p = profile(sha, "macos");
  assert.equal(p.tree, "19c1fa1ac202318ee77022f118bc5edaae263d97");
  assert.equal(p.fixtures["crates/coven-cli/tests/support/threads_audit_lifecycle_cases.rs"],
    "184381886d575ff326967888a13845fc9442c00e913bd4a2c707e4726bd12a87");
  assert.deepEqual(p.rules.get("restore-stage-unrelated-liveness").map(r => !!r.intent),
    [false, false, true, false]);
  assert.equal(p.names.length, profile("fc215f19305e3f8a38df1c1bb1f16bd7d5ae7570", "macos").names.length);
});

test("parameterized synthetic capacity remains a distinct reviewed producer tree", () => {
  const sha = "5b1f712d15a82fe7e61ddb6d8b3f9ed6d8053829";
  const p = profile(sha, "macos");
  assert.equal(p.tree, "b3a4621c122a75598a373730a3d690e9483d1b60");
  assert.equal(p.fixtures["crates/coven-cli/tests/support/threads_audit_lifecycle_cases.rs"],
    "bc26c6b3834b20f6732efb39398e8375de47d4f2568c2b454d2a85a4418b4c3f");
  assert.deepEqual(p.names, profile("43c317afd1ab785238ccac76c6204176693e21e4", "macos").names);
  assert.throws(() => profile(sha, "windows"), /unreviewed producer platform/);
});

test("publication recovery binds eighteen source-reviewed journeys to the exact macOS tree", () => {
  const sha = "25d6c4507f0acabfbfa77e84c1c2530dec3c2515";
  const p = profile(sha, "macos");
  assert.equal(p.tree, "fa59f38df3d6c868a26cf71bfe711902aeaa8020");
  assert.equal(p.fixtures["crates/coven-cli/tests/support/threads_audit_lifecycle_cases.rs"],
    "26df8d0fa63e3a27ff968d4a2a0e9433248da90474462c7e1e7729a8acd47419");
  assert.equal(p.fixtures["crates/coven-cli/tests/support/threads_ward_power_loss_cases.rs"],
    "cba234a8b5aa14d6bcd9b0d0a781ba7f160be04b363212896e4eac0136f84b21");
  assert.equal(p.names.length, profile("5b1f712d15a82fe7e61ddb6d8b3f9ed6d8053829", "macos").names.length + 18);
  assert.deepEqual(p.rules.get("restore-global-stage-capacity-expansion").map(r => !!r.restore), [false, true]);
  assert.deepEqual(p.rules.get("restore-stage-unrelated-liveness").map(r => r.terminal),
    [null, "revalidation_failed", "applied", "vetoed"]);
  assert.deepEqual(p.rules.get("transaction-db-recheck-contradictory-opening").map(r => r.openings), [2]);
  assert.deepEqual(p.rules.get("transaction-db-recheck-malformed-receipt").map(r => !!r.injectedMalformedReceipt), [true]);
  assert.throws(() => profile(sha, "linux"), /unreviewed producer platform/);
  assert.throws(() => profile(sha, "windows"), /unreviewed producer platform/);
  const results = p.names.map(scenario => ({ scenario, findings: [], events: [], windows: [] }));
  const verdict = compare(p, results, p, results);
  for (const name of ["restore-publication-identities", "restore-global-stage-capacity-expansion",
    "transaction-db-recheck-replay-removed", "transaction-db-recheck-malformed-receipt",
    "restore-postcommit-store-barrier"]) {
    assert.ok(verdict.matrix.find(x => x.scenario === name).right.findings.includes("sequence"));
  }
});

test("current protected main keeps the capacity-only macOS inventory on its own tree", () => {
  const sha = "8181bc7e223c572a60a53401fc50fb5959f5754c";
  const p = profile(sha, "macos");
  assert.equal(p.tree, "5d9460ab298615a79db475271e68319c624bf4f4");
  assert.equal(p.fixtures["crates/coven-cli/tests/support/threads_audit_lifecycle_cases.rs"],
    "640b5ad28dbc9d12856d50e4b879152e76e6461f9cc6941154363f4fa7648831");
  assert.deepEqual(p.names, profile("510dcfe127b555d89e3b3f014aa5089cbdf3c770", "macos").names);
  assert.throws(() => profile(sha, "linux"), /unreviewed producer platform/);
  assert.throws(() => profile(sha, "windows"), /unreviewed producer platform/);
});

test("qualified publication source retains the prepared-name hold as Ward evidence", () => {
  const sha = "df2bae16cbc8fb23b71b284842b05a34c18d8ca9";
  const p = profile(sha, "macos");
  assert.equal(p.tree, "56a5e6316ca64b847aab3bd7113bfb02c22c0cbb");
  assert.equal(p.fixtures["crates/coven-cli/tests/support/threads_audit_lifecycle_cases.rs"],
    "c6b6820a4c3e85504f8b89116e2d9992788aa84db9b40e20619936a4dea78d4a");
  assert.deepEqual(p.names, profile("25d6c4507f0acabfbfa77e84c1c2530dec3c2515", "macos").names);
  assert.deepEqual(p.rules.get("restore-prepared-exact-name-directory").map(r => [r.terminal, !!r.restore]),
    [[null, true]]);
  assert.throws(() => profile(sha, "linux"), /unreviewed producer platform/);
});

test("Windows pause-lock test repair preserves the reviewed macOS publication transitions", () => {
  const sha = "cf970e4b91057f9b5217c505ba823c8b1cdd81fd";
  const p = profile(sha, "macos");
  assert.equal(p.tree, "1d658d20e0ab2bf374687d20729b349ea6f7fcf0");
  assert.equal(p.fixtures["crates/coven-cli/tests/support/threads_audit_lifecycle_cases.rs"],
    "ab4c07c6724a410dc8b3919ada1469f6d05d45636c78a5e16ec7407583b4ca4e");
  assert.deepEqual(p.names, profile("df2bae16cbc8fb23b71b284842b05a34c18d8ca9", "macos").names);
  const transitions = rules => new Map([...rules].map(([name, entries]) =>
    [name, entries.map(({ postCrashPauseSnapshot, ...rule }) => rule)]));
  assert.deepEqual(transitions(p.rules),
    transitions(profile("df2bae16cbc8fb23b71b284842b05a34c18d8ca9", "macos").rules));
  assert.throws(() => profile(sha, "linux"), /unreviewed producer platform/);
  assert.throws(() => profile(sha, "windows"), /unreviewed producer platform/);
});

test("post-crash stage attribution review keeps the publication contract", () => {
  const sha = "d79c8561a9e9fef74aa410bed5c2793bd231d4c1";
  const p = profile(sha, "macos");
  assert.equal(p.tree, "f1cf0810f02ecf30eb04adb91c292bbd2de5ed03");
  assert.equal(p.fixtures["crates/coven-cli/tests/support/threads_audit_lifecycle_cases.rs"],
    "e556346e93758d5cb52a46faff3b7796063b19899b6385ffab2de8d733af3290");
  assert.deepEqual(p.names, profile("cf970e4b91057f9b5217c505ba823c8b1cdd81fd", "macos").names);
  assert.deepEqual(p.rules, profile("cf970e4b91057f9b5217c505ba823c8b1cdd81fd", "macos").rules);
  assert.throws(() => profile(sha, "linux"), /unreviewed producer platform/);
  assert.throws(() => profile(sha, "windows"), /unreviewed producer platform/);
});
