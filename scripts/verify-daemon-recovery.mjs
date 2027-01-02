#!/usr/bin/env node
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { extractArtifact } from "./lib/daemon-artifact-archive.mjs";
import { selectSource, verifyRecovery } from "./lib/daemon-recovery.mjs";

const args = process.argv.slice(2);
const [flag, archive, sha, option, coven, compare, platform, run, threads] = args;
if (flag !== "--archive" || option !== "--coven" || !(args.length === 5 || (args.length === 9 && compare === "--compare"))) {
  console.error("usage: node scripts/verify-daemon-recovery.mjs --archive ZIP SHA256 --coven COVEN_ROOT [--compare PLATFORM RUN_ID THREADS_SHA]");
  process.exit(2);
}
const scratch = mkdtempSync(join(tmpdir(), "threads-recovery-"));
try {
  const digest = sha.replace(/^sha256:/, "");
  const source = selectSource(digest, platform, run, threads);
  const root = join(scratch, "artifact");
  extractArtifact(archive, digest, root);
  const review = verifyRecovery(root, coven, source);
  process.stdout.write(JSON.stringify(review, null, 2) + "\n");
  if (review.status !== "matches-reviewed-behavior") process.exitCode = 1;
} catch (error) {
  // Never echo file contents, including JSON parser excerpts, in diagnostics.
  const message = error.message.startsWith("unreviewed artifact") ? "unreviewed artifact, run or source" :
    "inspect archive integrity, source receipts, inventory and capture format";
  console.error("recovery evidence refused", message);
  process.exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
