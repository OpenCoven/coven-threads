// Threads mutation checks for the engine comparison (#144).
//
// Each mutant removes one material rule from the real enforcing component:
// - `validator`: an exact one-line source edit to a disposable copy of the
//   workspace, rebuilt into comparison/.tools/threads-mutant-target;
// - `store`: the named trigger is dropped from the adapter's disposable
//   in-memory store after initialization (COMPARISON_STORE_DROP_TRIGGERS).
// Threads enforces H2, H6 and H8 in both layers, so a single-layer removal is
// expected NOT to flip the case (defense in depth); removing both layers must
// flip it. A store-only mutant for H2 (existing terminal) drops the
// single-terminal trigger; every other store mutant drops the whole owner
// trigger, which removes all of its rules at once, not one rule.

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const AUDIT = "crates/coven-threads-core/src/audit.rs";
const VALIDATOR = {
  H7: ["return Err(Refusal::NonOwner);", "let _ = (); // mutation: H7 removed"],
  H2: ["return Err(Refusal::ExistingTerminal);", "let _ = (); // mutation: H2 removed"],
  H6: ["return Err(Refusal::ContradictoryIntent);", "let _ = (); // mutation: H6 removed"],
  H2A: ["return Err(Refusal::ApplyEvidence);", "let _ = (); // mutation: H2 apply evidence removed"],
  H8: ["return Err(Refusal::ReceiptAfterMarker);", "let _ = (); // mutation: H8 removed"],
};
const OWNER_TRIGGER = "ward_audit_require_owner_attested_close_insert";

export const MUTANTS = [
  { rule: "H7", layer: "validator", case_id: "p1-non-owner", validator: "H7", drop: [], expect_flip: true },
  { rule: "H2", layer: "validator only", case_id: "p4-existing-revalidation-failed", validator: "H2", drop: [], expect_flip: false },
  { rule: "H2", layer: "store only", case_id: "p4-existing-revalidation-failed", validator: null,
    drop: ["ward_audit_require_single_terminal_insert"], expect_flip: false },
  { rule: "H2", layer: "validator and store", case_id: "p4-existing-revalidation-failed", validator: "H2",
    drop: ["ward_audit_require_single_terminal_insert"], expect_flip: true },
  { rule: "H6", layer: "validator only", case_id: "p4-intent-claimed-no-row", validator: "H6",
    drop: [], expect_flip: false },
  { rule: "H6", layer: "store only (owner trigger dropped)", case_id: "p4-intent-claimed-no-row", validator: null,
    drop: [OWNER_TRIGGER], expect_flip: false },
  { rule: "H6", layer: "validator and store", case_id: "p4-intent-claimed-no-row", validator: "H6",
    drop: [OWNER_TRIGGER], expect_flip: true },
  // Review I2 and I1 rules: each is enforced by the validator and the owner
  // trigger, so only removing both layers may flip the case.
  { rule: "H2", layer: "apply evidence, validator only", case_id: "p4-apply-audit-no-terminal", validator: "H2A",
    drop: [], expect_flip: false },
  { rule: "H2", layer: "apply evidence, store only (owner trigger dropped)", case_id: "p4-apply-audit-no-terminal",
    validator: null, drop: [OWNER_TRIGGER], expect_flip: false },
  { rule: "H2", layer: "apply evidence, validator and store", case_id: "p4-apply-audit-no-terminal", validator: "H2A",
    drop: [OWNER_TRIGGER], expect_flip: true },
  { rule: "H8", layer: "validator only", case_id: "p3-post-marker-ineligible", validator: "H8", drop: [], expect_flip: false },
  { rule: "H8", layer: "store only (owner trigger dropped)", case_id: "p3-post-marker-ineligible", validator: null,
    drop: [OWNER_TRIGGER], expect_flip: false },
  { rule: "H8", layer: "validator and store", case_id: "p3-post-marker-ineligible", validator: "H8",
    drop: [OWNER_TRIGGER], expect_flip: true },
];

function run(command, args, options = {}) {
  return spawnSync(command, args, { encoding: "utf8", maxBuffer: 64 << 20, ...options });
}

function buildMutant(repo, rule) {
  const [find, replace] = VALIDATOR[rule];
  const work = mkdtempSync(join(tmpdir(), `threads-mutant-${rule}-`));
  for (const entry of ["Cargo.toml", "Cargo.lock", "rust-toolchain.toml", "crates"]) {
    cpSync(join(repo, entry), join(work, entry), { recursive: true });
  }
  const file = join(work, AUDIT);
  const source = readFileSync(file, "utf8");
  if (source.split(find).length !== 2) throw new Error(`mutation ${rule}: anchor must occur exactly once`);
  writeFileSync(file, source.replace(find, replace));
  const target = join(repo, "comparison/.tools/threads-mutant-target");
  mkdirSync(target, { recursive: true });
  const built = run("cargo", ["build", "--locked", "-q", "-p", "coven-threads-core", "--example", "owner_attested_close_eval"],
    { cwd: work, env: { ...process.env, CARGO_TARGET_DIR: target } });
  if (built.status !== 0) throw new Error(`mutation ${rule}: build failed\n${built.stderr}`);
  const bin = join(work, "owner_attested_close_eval");
  cpSync(join(target, "debug/examples/owner_attested_close_eval"), bin);
  return { bin, work };
}

export async function runThreadsMutations({ repo, cases, threads, evalThreadsBatch, threadsVerdict }) {
  const raw = join(repo, "comparison/results/raw/threads");
  mkdirSync(raw, { recursive: true });
  const built = new Map();
  const results = [];
  try {
    for (const mutant of MUTANTS) {
      const c = cases.find((x) => x.id === mutant.case_id);
      if (!c) throw new Error(`mutation case ${mutant.case_id} missing from corpus`);
      const env = { COMPARISON_STORE_DROP_TRIGGERS: mutant.drop.join(",") };
      const baseline = threadsVerdict(evalThreadsBatch(threads, [c]).get(c.id));
      let bin = threads.bin;
      if (mutant.validator) {
        if (!built.has(mutant.validator)) built.set(mutant.validator, buildMutant(repo, mutant.validator));
        bin = built.get(mutant.validator).bin;
      }
      const mutated = threadsVerdict(evalThreadsBatch({ ...threads, bin }, [c], env).get(c.id));
      const flipped = mutated.decision !== c.expected.decision;
      const name = `mutation-${mutant.rule}-${mutant.layer.replace(/[,()]/g, "").replaceAll(" ", "-")}.json`;
      writeFileSync(join(raw, name), JSON.stringify({ mutant, baseline: baseline.native, mutated: mutated.native }, null, 2) + "\n");
      results.push({
        rule: mutant.rule, layer: mutant.layer, case_id: c.id, expected: c.expected.decision,
        baseline: baseline.decision, mutated: mutated.decision, flipped,
        expect_flip: mutant.expect_flip, status: flipped === mutant.expect_flip ? "as-expected" : "unexpected",
        evidence: `comparison/results/raw/threads/${name}`,
      });
    }
  } finally {
    for (const { work } of built.values()) if (existsSync(work)) rmSync(work, { recursive: true, force: true });
  }
  return results;
}
