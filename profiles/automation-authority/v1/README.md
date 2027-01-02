# Automation Authority Profile v1.0.0

Portable artifacts for `OpenCoven/coven-threads#29`.

- `schemas/` — closed JSON Schema 2020-12 wire contracts.
- `validator.mjs` — Node-core strict parser, canonical digest/signature
  verifier, reference policy, lifecycle, replay, proposal, dispatch, and
  evidence-read validator.
- `manifest.json` — exact positive/negative vector inventory and expectations.
- `vectors/` — 146 signed conformance vectors across all 18 issue categories.
- `keyring.json` — synthetic principal, protected-owner, auditor, and Threads
  authority public keys used only by the vectors.
- `schemas/keyring.schema.json` — closed role/identity contract for the
  portable public keyring.
- `run-vectors.mjs` — read-only dependency-free runner.
- `tools/generate-vectors.mjs` — maintainer tool that replaces the synthetic
  vector keys/signatures; it is not invoked by conformance runs.

Run:

```sh
node --test profiles/automation-authority/v1/tests/*.test.mjs
node profiles/automation-authority/v1/run-vectors.mjs
```

## Errata

The wire version stays `1.0.0`. Errata 1 and 2 bring `validator.mjs` in
line with the specification, which ranks above it (§1).

1. **A consume is valid only from `approved`** (2026-10-20, §7).
   `applyLifecycleEvent` checked only a consume's target state, so a consume
   from `required` (an empty chain), `revoked`, `expired`, `rejected` or `requested` was accepted, and a
   recurring approval returned to `approved`. It is now
   `lifecycle_transition_invalid`. Vectors: `16-consume-on-empty-chain-is-refused` and `16-revoked-approval-cannot-be-consumed`.
2. **An evidence sensitivity is one of the names** (2026-10-20, §10).
   `authorizeEvidenceRead` looked the sensitivity up with `Object.hasOwn`,
   which converts its argument to a property name, so `["internal"]` was read
   as `internal`. Anything but one of the four strings is now
   `evidence_sensitivity_unknown`. Vector:
   `18-evidence-sensitivity-must-be-a-string`.

Errata 3 to 5 (2027-01-01, #174) settle points the specification left open. The
specification and both validators changed together.

3. **A decision that cannot lead to a launch grants nothing** (§8).
   `evaluateAuthorization` listed a capability as granted in a
   `degrade_to_proposal` or `reject` decision when a recurring grant covered it.
   It is now listed as denied. `requires_approval` is unchanged. Vector:
   `02-recurring-grant-scope-mismatch-grants-nothing`.
4. **A revocation has one disposition in the phases `completed` and
   `not_applicable`** (§7): `external_effects_not_rolled_back` and
   `not_applicable`. Any disposition was accepted there; the others are now
   `revocation_disposition_invalid`. Vectors: `16-revocation-completed`,
   `16-revocation-without-a-run`,
   `16-completed-revocation-cannot-claim-cancellation` and
   `16-revocation-without-a-run-cannot-claim-a-launch`.
5. **A rejection or expiry before approval names its request's run** (§7).
   `applyLifecycleEvent` and `verifyLifecycleChain` take the `request`, and
   `verifyDispatch` supplies it. Such an event without it is
   `lifecycle_request_missing`, even when an approval is supplied, and one that
   names another run is `lifecycle_occurrence_mismatch`. Any event given a
   request it does not bind is `lifecycle_request_mismatch`. Vectors:
   `11-rejection-before-approval-names-its-run`,
   `11-expiry-before-approval-names-its-run`,
   `11-rejection-cannot-name-another-run`,
   `11-expiry-cannot-name-another-occurrence`,
   `11-rejection-before-approval-requires-the-request`,
   `11-single-use-approval-cannot-replace-the-request`,
   `11-expiry-cannot-end-another-request` and
   `11-revocation-cannot-end-another-request`.

   Not verified: the run that an expiry names after a recurring approval, and,
   outside `verifyDispatch`, whether a single-use approval names its request's
   run.

Two validators that both implement `1.0.0` can therefore differ on these points
until both have the errata.

The consume vectors and those of errata 3 to 5 carry their own Threads
authority key in `keyring_mutation`, because the committed vectors' private
keys are not kept. `11-requested-rejected` and `11-requested-expired` gained the
unsigned `request` member that erratum 5 needs; their signed artifacts are the
same. No other vector changed.

## Rust port

`coven_threads_core::automation_authority` ports all of `validator.mjs` for
the trusted daemon to call in process:
- the strict parser and canonical digests;
- request validation and adoption;
- `evaluateAuthorization`;
- decision validation, bundle verification and consumption;
- consumption-snapshot and approval validation;
- the approval lifecycle: `applyLifecycleEvent` and `verifyLifecycleChain`. The
  Rust functions that take the request end in `_for_request`;
- `verifyDispatch`;
- proposal validation and `authorizeEvidenceRead`.

For the same inputs it reaches the same result and the same first error code.
Signatures go through a caller-supplied `SignatureVerifier`, so the core keeps
no crypto backend.

- `cargo test -p coven-threads-core --test automation_authority_vectors` runs
  all 146 vectors, every operation the manifest names, as `run-vectors.mjs`
  runs them.
- `scripts/automation-authority-differential.mjs` runs both validators on
  about 126,000 mutants of those vectors and requires the same first code, or
  the same result: the canonical decision, outcome, final replay state,
  lifecycle state or dispatch result. Every body member is mutated (a member
  deleted, replaced or added), and each signed artifact is also re-signed with
  fresh keys under its own domain, so a mutant reaches the checks past its
  signature; signature tampering and key substitution are included. A
  dispatch mutant of the request or policy also gets a recomputed decision
  and adoption, so the checks after decision verification are compared too.
  Negative dispatch vectors that need an approval contribute a fixed sample
  of their mutants. The negative permit ones, the launch path no positive
  vector covers, are mutated in full, and so is the first mutant of each that
  both validators accept. Where the reference throws a non-profile error,
  such as a `TypeError`, the port must refuse with a profile code. It needs
  the batch example:

  ```sh
  cargo build -p coven-threads-core --example automation_authority_batch
  node scripts/automation-authority-differential.mjs \
    target/debug/examples/automation_authority_batch
  ```

`validator.mjs` stays the reference. The port deliberately differs in two
places:
- it refuses a `__proto__` object key, which JavaScript drops silently;
- it refuses nesting beyond 2,048 levels as `json_invalid`, where the
  reference's recursive parser throws a non-profile `RangeError` near 1,750.

Normative semantics, preimages, ownership, and integration obligations are in
[`specs/AUTOMATION-AUTHORITY-PROFILE-v1.md`](../../../specs/AUTOMATION-AUTHORITY-PROFILE-v1.md).
