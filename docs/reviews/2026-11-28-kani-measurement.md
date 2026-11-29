# One-time Kani measurement of the bounded authority model

On November 28, 2026, Kani verified all four safety harnesses and found the intended assertion failure in the erratum-1 control. We choose **option 1, a one-time measurement**. The result gives us a symbolic check of one lifecycle step from any invariant-satisfying chain within the model bounds. The existing workspace suite already checks complete reachable histories in the explorer's event space and compares the model with the Rust implementation. This measurement provides too little additional coverage to justify maintaining a recurring Kani job. [Decision on #125](https://github.com/OpenCoven/coven-threads/issues/125)

## Five observed verdicts

Each row is one process on Apple Silicon. “Succeeded” and “unreachable” are separate Kani property statuses. The total includes both, plus any failure.

| Harness | Verdict | Exit | Succeeded | Failed | Unreachable | Total | Wall seconds |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `faithful_step_is_safe` | Verified step properties and successor invariant | 0 | 285 | 0 | 2 | 287 | 7.754 |
| `single_use_consumed_at_most_once` | Verified successor count ≤ 1 | 0 | 274 | 0 | 2 | 276 | 1.926 |
| `recurring_use_is_bounded_and_distinct` | Verified count ≤ max uses and consumed-mask population equals count | 0 | 278 | 0 | 2 | 280 | 2.710 |
| `terminal_states_are_absorbing` | Verified every event from a terminal state is refused | 0 | 280 | 0 | 3 | 283 | 1.618 |
| `erratum_1_is_caught` | Expected counterexample on the deliberately broken relation | 1 | 283 | 1 | 2 | 286 | 1.700 |

The control's sole failure was check 6, `kani::erratum_1_is_caught.assertion.1`, at `crates/coven-threads-authority-model/src/kani.rs:93:9`. The assertion was `assert!(step_violation(approval, chain, event, next).is_none())` after an accepted step under `Erratum1ConsumeChecksTargetOnly`. The property list and the failed-check summary agree. The six explicit assertions across the four safety harnesses all have status `SUCCESS`. [Measured harness source](https://github.com/OpenCoven/coven-threads/blob/4955cf8dc97e7fde07adf4e233fd6e060ee584e4/crates/coven-threads-authority-model/src/kani.rs#L28-L95)

Each run marked two overflow checks unreachable. One is in Rust's formatting machinery (`core/src/fmt/mod.rs:820`), and the other is the `max_uses + 1` branch for a different deliberately broken variant (`lifecycle.rs:743`). The terminal harness also marked the accepted successor's `chain.sequence + 1` unreachable (`lifecycle.rs:759`). Its terminal precondition rules out that successor. The tool warned about unsupported `caller_location` and a foreign function. Neither appeared as a failed property.

## Inputs and cost

The measured source was commit `4955cf8dc97e7fde07adf4e233fd6e060ee584e4`, tree `df34f7d2fc545fbd256df8baee1d935fa9c67ef3`. Kani 0.68.0 used CBMC 6.11.0 and `nightly-2026-08-21-aarch64-apple-darwin`, rustc 1.100.0-nightly (`8925ea358`, 2026-08-20). The verifier installation record names rustc 1.100.0 as the installer compiler. The first offline install exited 101 because the cached registry lacked `kani-verifier`. The online install also exited 101 because DNS could not resolve `index.crates.io`. A network-capable bootstrap installed the locked verifier and downloaded its release bundle and matching nightly. Measurement then ran offline.

On November 29, all 404 archived source files matched the retained measurement directory byte for byte, with no extra files. The five original logs matched their recorded SHA-256 hashes. The timer's command, exit and duration records agreed with the qualification index. At review base `7a0a1cf8f74a46209816e55d1ad52bc82d234e1c`, the entire model crate still had tree `5fb3943e98892695a5b68959d028abf6f6b5edaa`. The workspace manifests, lockfile, toolchain pin and other crate sources were identical. The SHA-256 of `Cargo.lock` was `160f4268d18bea7e123aea1ed554eb872c290af3143d1a25a364015c01ffc999` in both. The table reports the original November 28 executions.

The five sequential processes took **15.708 seconds** in total. A monotonic clock measured each invocation from launch to exit, including startup and compilation. The first invocation used an empty target directory and the other four reused it. Setup and downloads are outside that total. Cargo reported 11.86 seconds for the verifier's release build. The retained logs give no end-to-end bootstrap duration or hosted-runner cost.

## What the two checks cover

The explorer starts at the empty chain and tries 1,058,400 event combinations from each reachable chain, including the consistent phase/disposition pair for each kind and one malformed pair. Across single use and recurring limits 1 through 3, the pilot counted 81 reachable chains, 85,730,400 attempted transitions and zero faithful-relation violations. It checks every accepted step, reaches every permitted state and each use bound, and produces reachable witness paths for three deliberately broken variants. For erratum 1 its shortest witness spends a recurring approval on the empty chain. A separate differential uses signed events to compare the model against production Rust. [Explorer, controls and differential](2026-10-29-authority-model-pilot.md)

Kani instead chooses an arbitrary typed event and chain, assumes a valid approval, the chain invariant and `sequence < 255`, then checks one transition. This includes invariant-satisfying predecessors without a reachable witness and phase/disposition combinations outside the explorer's selected pairs. Both methods use the same Rust transition and property definitions. The abstraction has one approval subject, four occurrence bindings, three in the recurring prefix, and recurring limits 1 through 3. The evidence concerns that sequential model. Signatures, clocks, dispatch binding, daemon persistence and concurrency, and human Phase-5 acceptance each require separate evidence.

The additional symbolic coverage and the working negative control justify recording this run. The explorer supplies reachable histories and mutation controls on every workspace test run. A recurring job would also require provisioning a verifier bundle and matching nightly and maintaining a check for the expected failure. One local timing sample establishes neither hosted cost nor reliability. A new property or a larger input domain would be grounds for a fresh decision.

## Reproduction

Use a clean checkout at the measured commit on a rustup-equipped Apple Silicon host. Bootstrap with network access, then measure offline with a fresh target shared across the five commands. In Bash:

```bash
set -eu
git checkout --detach 4955cf8dc97e7fde07adf4e233fd6e060ee584e4
run_dir="$(mktemp -d)"
export KANI_HOME="$run_dir/kani-home"
export CARGO_TARGET_DIR="$run_dir/target"
export PATH="$run_dir/bin:$HOME/.cargo/bin:$PATH"
rustup toolchain install 1.100.0 --profile minimal
cargo +1.100.0 install --locked --version 0.68.0 --root "$run_dir" kani-verifier
cargo kani setup
bash scripts/agent-bootstrap.sh
export CARGO_NET_OFFLINE=true

for h in faithful_step_is_safe single_use_consumed_at_most_once \
         recurring_use_is_bounded_and_distinct terminal_states_are_absorbing \
         erratum_1_is_caught
do
  rc=0
  { time cargo kani -p coven-threads-authority-model --harness "$h"; } >"$run_dir/$h.log" 2>&1 || rc=$?
  printf '%s exit %d\n' "$h" "$rc"
  grep -E 'of [0-9]+ failed|Failed Checks:|VERIFICATION:|^real' "$run_dir/$h.log"
done
```

For each log, check the named harness, its explicit assertion statuses, the failure and unreachable counts, and its process exit against the table. For the control, inspect the sole `Status: FAILURE` record and its source location. A different failed check, an unsupported reachable construct or a setup error invalidates the reproduction. To withdraw the measurement, revert this note.
