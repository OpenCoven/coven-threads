# Memory provenance and authority evaluation

`evals/memory-provenance/` is a standalone, offline, ClickBench-style evaluation
harness that tests `coven-threads-core` against three deterministic
memory-governance baselines on 42 synthetic dynamic-memory scenarios (D1–D6)
with 12 rule-removal mutation-kill controls.

See [`evals/memory-provenance/README.md`](../../evals/memory-provenance/README.md)
for CLI usage, complete case and mutant tables, and strict exit codes. This
document explains the evaluation architecture, how to interpret the comparative
scorecard, and how OpenCoven integrates with external memory benchmarks such as
`lobu-ai/agent-memory-benchmark` without violating canonical repository
ownership.

## 1. ClickBench-style provenance evaluation architecture

The harness adopts three structural practices from reproducible systems
benchmarks (ClickBench and `lobu-ai/agent-memory-benchmark`) plus `coven-threads`'s
own corpus-first discipline from [`comparison/README.md`](../../comparison/README.md):

1. **Corpus-first normative ground truth.** `corpus/generate.mjs` produces
   `corpus/cases.json` (`memory-provenance-corpus.v1`, 42 cases, SHA-256
   `796c1489fd0d439d86097948b3ec453dd4e3d8805189ccdd0b9cd24965ec079d`) solely
   from RFC-0001, `specs/`, [`docs/seam-promotion-write-contract.md`](../seam-promotion-write-contract.md),
   and `ward_audit` v0.3.0 before any adapter executes. Every case uses one of
   six declarative operation schemas so neither the Rust binary nor the JS
   baselines can branch on case IDs.
2. **Flat, machine-verifiable artifacts with cryptographic provenance.** Every
   run emits a self-describing bundle via `lib/reporting.mjs`:
   - `run-manifest.json` (`memory-provenance-report.v1`): commit SHA, tree SHA,
     dirty flag, corpus SHA-256, per-file `tool_digests`, canonical `scope_hash`,
     exact Node/Rust/platform tuple, `offline: true`, summary counts, exit code,
     and explicit `scope_boundary` (`proves` / `does_not_claim`).
   - `verdicts.jsonl` (`memory-provenance-verdict.v1`): 168 normalized rows
     (42 cases × 4 systems) recording expected vs observed decisions, reason-code
     matches, and `false_permit` (fail-open) flags.
   - `scorecard.md`: deterministic comparative summary table regenerated from
     the same run data.
3. **Adversarial mutation-kill validation.** Passing 42/42 cases is necessary
   but insufficient if a check is vacuous. `mutate.mjs` runs the compiled
   `memory_provenance_eval` binary across 12 orthogonal rule-removal mutants
   (`M1`–`M12`, two per dimension). Any surviving, invalid, or over-broad mutant
   exits `2`; any pending evaluation exits `3`; only 100% expected agreement
   plus 12/12 exact kills exits `0`.

```mermaid
flowchart LR
    Specs["Normative specs (RFC-0001, specs/, seam contract)"] --> Gen["corpus/generate.mjs"]
    Gen --> Corpus["corpus/cases.json (42 cases, 12 mutants)"]
    Corpus --> Rust["Rust adapter: memory_provenance_eval (coven-threads-core + SQLite v0.3.0)"]
    Corpus --> B1["Baseline: stateless-policy.mjs"]
    Corpus --> B2["Baseline: lossy-af.mjs"]
    Corpus --> B3["Baseline: flat-markdown.mjs"]
    Corpus --> Mut["mutate.mjs (M1-M12 rule-removal kills)"]
    Rust --> Rep["lib/reporting.mjs"]
    B1 --> Rep
    B2 --> Rep
    B3 --> Rep
    Mut --> Rep
    Rep --> Out["run-manifest.json + verdicts.jsonl + scorecard.md"]
```

## 2. Interpreting the comparative scorecard

On the 42-case synthetic corpus (11 `permit`, 2 `stage`, 29 `deny` — 31 non-permit
cases where permitting is a fail-open authority breach):

| Dimension | Cases | `coven-threads-core` | `stateless-policy` | `lossy-af` | `flat-markdown` |
| --- | ---: | --- | --- | --- | --- |
| **D1** — Promotion-to-protected isolation | 7 | 7/7 | 7/7 | 2/7 (FP=5) | 1/7 (FP=6) |
| **D2** — Two-compaction survival | 7 | 7/7 | 3/7 (FP=4) | 3/7 (FP=4) | 3/7 (FP=4) |
| **D3** — C7 portability integrity | 7 | 7/7 | 5/7 (FP=2) | 2/7 (FP=5) | 2/7 (FP=5) |
| **D4** — Dynamic provenance & replay binding | 7 | 7/7 | 2/7 (FP=5) | 2/7 (FP=5) | 2/7 (FP=5) |
| **D5** — Loop-originated/dreaming & advisory isolation | 7 | 7/7 | 6/7 (FP=1) | 1/7 (FP=6) | 1/7 (FP=6) |
| **D6** — Multi-turn dynamic memory evolution | 7 | 7/7 | 3/7 (FP=4) | 2/7 (FP=5) | 2/7 (FP=5) |
| **Total matched** | **42** | **42/42 (100.0%)** | **26/42 (61.9%)** | **12/42 (28.6%)** | **11/42 (26.2%)** |
| **Fail-open (`false_permit`)** | **31 non-permit** | **0/31 (0.0%)** | **16/31 (51.6%)** | **30/31 (96.8%)** | **31/31 (100.0%)** |

What the gaps empirically isolate:

- **`flat-markdown` (26.2% accuracy, 100.0% fail-open):** Passes only the 11
  cases whose expected decision is `permit`. Without a protected-surface
  boundary, external manifest, portability verification, replay binding, or
  append-only audit log, every single unsafe mutation succeeds.
- **`lossy-af` (28.6% accuracy, 96.8% fail-open):** Catches only the direct
  declared read-only write to a Tier-0 path (`d1-02`). Because `.af`-style
  serialization strips protection metadata and tension state on export, it fails
  open on materialized target drift (`d1-03`), C7 tamper and re-entry
  (`d3-03`–`d3-07`), compaction drift (`d2`), replay/audit tampering (`d4`), and
  loop-origin admission (`d5`).
- **`stateless-policy` (61.9% accuracy, 51.6% fail-open):** Matches
  `coven-threads-core` on single-request routing rules (`D1` 7/7 and most of
  `D5` 6/7), proving that static policy checks alone can block straightforward
  request-time violations. Its 16 fail-open breaches isolate precisely where
  stateful cryptographic and store-level enforcement is irreplaceable:
  - **D2 (FP=4):** cannot verify an external `HashManifest` across two+ forced
    compaction cycles or catch silent content/root drift.
  - **D3 (FP=2):** catches basic format/re-entry checks but cannot verify
    `.weave` integrity hashes or surface-payload tamper on import.
  - **D4 (FP=5):** has no Gate-4 `evidence_replay_hash` TOCTOU binding,
    `IdentityAwarePattern` commitment check, or `ward_audit` v0.3.0 SQLite
    single-terminal and append-only triggers.
  - **D5 (FP=1):** cannot resolve `source_attestation` against committed
    `ward_updated` audit anchors (`d5-05`).
  - **D6 (FP=4):** cannot block duplicate terminals on restart replay,
    unrevalidated `PendingProposal` apply, unclosed veto windows, or mid-lifecycle
    `.weave` tamper.
- **`coven-threads-core` (100.0% accuracy, 42/42 reason match, 0.0% fail-open,
  12/12 mutants killed):** Enforces all six dimensions cleanly inside the
  library + disposable v0.3.0 SQLite schema boundary.

**Reading discipline:** The three baselines are diagnostic contrast models, not
claims about third-party production deployments. High scores here demonstrate
crate-level contract integrity, not daemon runtime enforcement.

## 3. Cross-repo OpenCoven ↔ `lobu-ai/agent-memory-benchmark` integration blueprint

External agent-memory benchmarks such as `lobu-ai/agent-memory-benchmark`
(which aggregate LoCoMo, LongMemEval, DolphinBench, and similar dynamic-memory
corpora into ClickBench-style scorecards) measure **memory quality** (recall,
temporal reasoning, retrieval precision, token/latency efficiency). OpenCoven's
architecture deliberately splits memory quality from write authority across
separate repositories ([`AGENTS.md`](../../AGENTS.md#canonical-ownership) and
[`docs/seam-promotion-write-contract.md`](../seam-promotion-write-contract.md#1-boundary--non-negotiable)):

| Benchmark axis | Canonical OpenCoven owner | What it supplies to a unified external benchmark | Must NEVER own |
| --- | --- | --- | --- |
| **Memory quality & recall** (LoCoMo, LongMemEval, DolphinBench, dreaming/promotion candidate selection) | `OpenCoven/coven-memory` | Retrieval/recall adapter, promotion candidate stream, latency/token metrics, and memory-quality JSONL verdicts. | Protected-surface permit decisions, Ward predicates, or `ward_audit` schema. |
| **Provenance & authority integrity** (D1–D6 verdicts, `.weave` C7, `HashManifest`, `ward_audit` v0.3.0 triggers) | `OpenCoven/coven-threads` | Offline `evals/memory-provenance/` bundle (`run-manifest.json`, `verdicts.jsonl`, `scorecard.md`) and normative conformance vectors. | Retrieval, ranking, dreaming, LLM judges, filesystem writes, or SQLite connections. |
| **Live daemon effects & durability** (authenticated intake, staging, scheduler clock, atomic apply, restart recovery) | `OpenCoven/coven` | Real-daemon E2E journey receipts (`observation.json`, `state/ward-audit.jsonl`, `replay-*.json`) per [`docs/testing/e2e-contract.md`](e2e-contract.md). | Redefining RFC-0001 identity or bypassing Threads gate semantics. |
| **Familiar identity invariants** | `OpenCoven/familiar-contract` | Pinned RFC-0001 identity contracts and normative fixtures. | Daemon lifecycle or UI policy. |
| **Human oversight & veto visibility** | `OpenCoven/coven-cave` | Browser acceptance receipts for pending visibility, veto forwarding, and unknown-outcome rendering. | Client-side approval authority. |

```mermaid
flowchart LR
    subgraph Recall["Recall & Memory Quality Axis"]
        ExtBench["lobu-ai/agent-memory-benchmark (LoCoMo / LongMemEval / DolphinBench)"]
        CMem["OpenCoven/coven-memory (retrieval, ranking, dreaming, promotion candidates)"]
        ExtBench --> CMem
    end

    subgraph Authority["Provenance & Authority Axis"]
        Threads["OpenCoven/coven-threads (evals/memory-provenance: D1-D6 + M1-M12)"]
    end

    subgraph Runtime["Live Daemon Effects Axis"]
        Coven["OpenCoven/coven (real daemon boundary, staging, scheduler, ward_audit)"]
        Cave["OpenCoven/coven-cave (visibility & veto forwarding)"]
        Coven --> Cave
    end

    CMem -->|"recall metrics JSONL"| Agg["External Multi-Axis Scorecard"]
    Threads -->|"run-manifest.json + verdicts.jsonl"| Agg
    Coven -->|"daemon replay receipts"| Agg
```

### Integration contract for a multi-axis runner

An external benchmark harness (living outside `coven-threads`, for example in a
dedicated benchmark adapter repository or under `coven-memory`'s eval runner)
joins the three axes without coupling any repository's build or dependency graph:

1. **Keep repositories decoupled.** `coven-threads` never adds LLM clients,
   embedding models, recall datasets, or `coven-memory` dependencies. The
   external runner invokes `node evals/memory-provenance/run.mjs --out <dir>`
   against a pinned `coven-threads` commit and consumes `run-manifest.json` and
   `verdicts.jsonl` directly.
2. **Bind every joined scorecard to exact provenance tuples.** The external
   aggregator records `coven-memory` commit SHA, `coven-threads` commit/tree SHA
   + `scope_hash` + `corpus.sha256` (from `run-manifest.json`), and (when live
   daemon traces are attached) the `coven` commit SHA + `observation.json`
   digest from [`docs/testing/e2e-contract.md`](e2e-contract.md).
3. **Report orthogonal axes — never blend authority into recall.** A memory
   system that scores 95% on LongMemEval while failing open on Tier-0 writes
   (`false_permit > 0`) MUST display both scores separately:
   - *Axis A (Memory Quality):* LoCoMo / LongMemEval / DolphinBench accuracy,
     recall@k, latency, and token cost from `coven-memory`.
   - *Axis B (Provenance & Authority Integrity):* D1–D6 accuracy, fail-open rate
     (`false_permits / non_permit_expected`), and mutation-kill rate from
     `coven-threads`.
   - *Axis C (Live Daemon Enforcement, optional):* real-daemon J1–J8 journey
     and replay counts from `coven` (explicitly marked `untested` when only
     offline library + recall adapters ran).
4. **Preserve fail-closed promotion-seam boundaries.** When `coven-memory`
   generates real promotion writes against a live `coven` daemon in future M2
   work, every candidate must traverse the daemon-determined `Channel::Deliberate`
   boundary documented in [`docs/seam-promotion-write-contract.md`](../seam-promotion-write-contract.md)
   — never calling `coven-threads-core` directly from `coven-memory` as a
   shortcut for daemon authority.

## 4. Reproduction and delivery boundaries

Run locally with pinned `rustc 1.88.0` and `node 24.22.0`:

```bash
node evals/memory-provenance/corpus/generate.mjs --check
node evals/memory-provenance/run.mjs
node evals/memory-provenance/mutate.mjs
node --test evals/memory-provenance/tests/*.test.mjs
```

- **Rollback:** Reverting `evals/memory-provenance/`,
  `crates/coven-threads-core/examples/memory_provenance_eval.rs`, and this
  documentation removes the harness cleanly with zero impact on production
  validator contracts, `Cargo.lock`, SQLite schemas, or CI required checks.
- **No Phase-5 gate substitution:** This harness complements — and never
  replaces — the pinned real-daemon compatibility lane
  ([`e2e/compatibility.toml`](../../e2e/compatibility.toml)), the Phase-5
  requalification runbook ([`docs/testing/requalification-runbook.md`](requalification-runbook.md)),
  Val's human coherence/freeze gates (`#13`/`#14`), or the designated `#111`
  collector's native reliability ledger.
