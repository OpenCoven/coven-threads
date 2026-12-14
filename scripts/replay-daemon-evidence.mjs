#!/usr/bin/env node
// Replays retained daemon journeys offline and prints what their audit rows
// show. See docs/testing/daemon-evidence-replay.md.
//
//   node scripts/replay-daemon-evidence.mjs JOURNEY_ROOT [--json]
//   node scripts/replay-daemon-evidence.mjs --archive ZIP SHA256 [--json]

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { extractArtifact } from "./lib/daemon-artifact-archive.mjs";
import { replayEvidence } from "./lib/daemon-evidence-replay.mjs";

const USAGE = "usage: node scripts/replay-daemon-evidence.mjs (JOURNEY_ROOT | --archive ZIP SHA256) [--json]";

// Names come from the evidence; never let one start a report line of its own.
const safe = text => /^[\x20-\x7e]*$/.test(text) ? text : JSON.stringify(text);

function report({ summary, limits }) {
  const lines = [];
  const counts = (title, values) => {
    lines.push(`${title}:`);
    for (const [key, count] of Object.entries(values)) lines.push(`  ${safe(key)}: ${count}`);
  };
  const list = (title, items) => {
    lines.push(`${title}: ${items.length}`);
    for (const item of items) {
      lines.push(`  ${typeof item === "string" ? safe(item) : `${safe(item.scenario)} (${safe(String(item.proposal ?? `audit row ${item.audit_id}`))})`}`);
    }
  };
  lines.push(`Journeys: ${summary.journeys}`);
  list("Journeys that did not pass", summary.not_passed);
  counts("Platforms", summary.platforms);
  counts("Coven commits", summary.coven_commits);
  counts("Coven checkout modified", summary.coven_dirty);
  counts("Threads commits", summary.threads_commits);
  counts("Threads checkout modified", summary.threads_dirty);
  lines.push(`Journeys with audit rows: ${summary.journeys_with_audit_rows}`);
  lines.push(`Journeys without audit rows: ${summary.journeys_without_audit_rows.length}`);
  list("Journeys whose store could not be captured", summary.audit_capture_unavailable);
  list("Journeys without audit rows whose captures show an open window", summary.open_window_without_rows);
  list("Unknown audit events", summary.unknown_events);
  lines.push(`Windows opened: ${summary.windows_opened}`);
  counts("Approval paths", summary.approval_paths);
  counts("Terminals per window", summary.terminals_per_window);
  counts("Single closes by reason", summary.closes_by_reason);
  counts("Single closes by event", summary.closes_by_event);
  list("Windows with no terminal", summary.zero_terminal);
  list("Windows with several terminals", summary.multi_terminal);
  list("Windows opened more than once", summary.multi_opening);
  list("Windows without exactly one submission", summary.not_one_submission);
  list("Terminal recorded before the opening", summary.terminal_before_opening);
  list("Submission recorded after the opening", summary.submission_after_opening);
  list("Terminals for a proposal that never opened a window", summary.terminals_without_opening);
  list("Opening or terminal rows without a proposal", summary.unattributed_rows);
  list("Replay hash not bound to the submission", summary.hash_binding_failures);
  list("Close contract not followed", summary.close_contract_failures);
  list("Applied without an earlier apply intent", summary.applied_without_intent);
  lines.push(`Tier-load results: ${summary.tier_load.length}`);
  for (const row of summary.tier_load) lines.push(`  ${safe(row.scenario)}: ${row.status} ${safe(String(row.error_code ?? "-"))}`);
  lines.push("", "Limits:", ...limits.map(limit => `- ${limit}`));
  return lines.join("\n") + "\n";
}

const args = process.argv.slice(2).filter(argument => argument !== "--json");
const asJson = args.length !== process.argv.length - 2;
const archive = args[0] === "--archive";
if (archive ? args.length !== 3 : args.length !== 1 || args[0].startsWith("--")) {
  process.stderr.write(`${USAGE}\n`);
  process.exit(2);
}

let scratch = null;
try {
  let root = args[0];
  if (archive) {
    scratch = mkdtempSync(join(tmpdir(), "threads-evidence-replay-"));
    root = join(scratch, "artifact");
    extractArtifact(args[1], args[2].replace(/^sha256:/, ""), root);
  }
  const result = replayEvidence(root);
  process.stdout.write(asJson ? `${JSON.stringify(result, null, 2)}\n` : report(result));
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
} finally {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
}
