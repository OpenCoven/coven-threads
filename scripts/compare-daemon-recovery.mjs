import { reviewSource } from "./lib/daemon-comparison-source.mjs";
import { compare } from "./lib/daemon-transitions.mjs";

try {
  const [platform, ...args] = process.argv.slice(2);
  if (args.length !== 6) throw new Error("usage: PLATFORM LEFT_COVEN LEFT_EVIDENCE LEFT_SHA256 RIGHT_COVEN RIGHT_EVIDENCE RIGHT_SHA256");
  const a = reviewSource(platform, ...args.slice(0, 3));
  const b = reviewSource(platform, ...args.slice(3));
  const report = compare(a.p, a.results, b.p, b.results);
  console.log(JSON.stringify({ schema_version: "opencoven.threads-recovery-comparison/v1", platform,
    limits: "Fixture comparison only. Holds remain open. Missing evidence proves no outcome. Null receipts mean journey-only evidence.",
    left: a.evidence, right: b.evidence, ...report }, null, 2));
  if (report.unexpected.length) process.exitCode = 1;
} catch (error) {
  console.error(JSON.stringify({ status: "unclassified", error: error.message }));
  process.exitCode = 2;
}
