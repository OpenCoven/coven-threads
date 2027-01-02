// Shared fixtures for the refusal tests. Each test starts from a checked-in
// vector, re-signs it with keys generated here, and changes one thing, so the
// refusal it asserts can only come from that change. The vectors' own private
// keys were not kept, and no key here is used outside a test run.

import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  AuthorityError,
  applyLifecycleEvent,
  canonicalDigest,
  evaluateAuthorization,
  signArtifact,
  strictParseJson,
} from "../../validator.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const DOMAIN = {
  request: "opencoven:automation-request:v1",
  decision: "opencoven:automation-decision:v1",
  approval: "opencoven:automation-approval:v1",
  event: "opencoven:automation-approval-event:v1",
  consumption: "opencoven:automation-consumption-snapshot:v1",
  proposal: "opencoven:automation-proposal:v1",
  read: "opencoven:automation-evidence-read:v1",
};

export const ALICE = "key:principal:alice";
export const BOB = "key:principal:bob";
export const AUDITOR = "key:auditor:alice";
export const THREADS = "key:threads:test-authority";

const DEFAULT_SIGNER = {
  request: ALICE,
  decision: THREADS,
  approval: ALICE,
  event: THREADS,
  consumption: THREADS,
  proposal: THREADS,
  read: ALICE,
};

function record(role, principalId) {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const key = { role, public_key: publicKey, private_key: privateKey };
  return principalId ? { ...key, principal_id: principalId } : key;
}

export const keyring = new Map([
  [ALICE, record("principal", "principal:alice")],
  [BOB, record("principal", "principal:bob")],
  [AUDITOR, record("auditor", "principal:alice")],
  [THREADS, record("threads_authority")],
]);

export const OTHER_DIGEST = `sha256:${"e".repeat(64)}`;

export function vector(name) {
  return strictParseJson(readFileSync(resolve(ROOT, "vectors", `${name}.json`), "utf8"));
}

/** A copy of `value` after `change` has mutated it. */
export function edit(value, change) {
  const copy = structuredClone(value);
  change?.(copy);
  return copy;
}

/** `value` signed as an artifact of `kind`, replacing any signature it had. */
export function sign(kind, value, keyId = DEFAULT_SIGNER[kind]) {
  const body = { ...value };
  delete body.integrity;
  return signArtifact(body, DOMAIN[kind], {
    key_id: keyId,
    private_key: keyring.get(keyId).private_key,
  });
}

export function digest(kind, value) {
  return `sha256:${canonicalDigest(value, DOMAIN[kind])}`;
}

/** Asserts that `action` is refused with exactly `code`. */
export function refuses(code, action, label = code) {
  assert.throws(
    action,
    (error) => {
      assert.ok(error instanceof AuthorityError, `${label}: ${error}`);
      assert.equal(error.code, code, label);
      return true;
    },
    label,
  );
}

/** Re-signs `events` as one chain over `approval`; `changeLast` edits the last. */
export function chain(events, approval, changeLast) {
  let previous = null;
  return events.map((event, index) => {
    const next = {
      ...structuredClone(event),
      request_digest: approval.request_digest,
      decision_digest: approval.decision_digest,
      approval_digest: event.approval_digest === null ? null : digest("approval", approval),
      previous_event_digest: previous,
    };
    if (next.consumption) {
      next.consumption.request_digest = approval.request_digest;
      next.consumption.decision_digest = approval.decision_digest;
    }
    if (index === events.length - 1) changeLast?.(next);
    const signed = sign("event", next);
    previous = digest("event", signed);
    return signed;
  });
}

/**
 * Replays the lifecycle in vector `name` (its first `length` events), with
 * `changeLast` applied to the last event before it is signed. The approval is
 * supplied unless `withApproval` is false. The request the approval answers, if
 * the vector has it, is supplied unless `request` replaces it; null supplies none.
 */
export function replay(name, changeLast, { length, withApproval = true, request } = {}) {
  const base = vector(name);
  const approval = sign("approval", base.approval);
  const answered = base.approval_authorization_request ?? base.request;
  let state = null;
  for (const event of chain(base.events.slice(0, length), approval, changeLast)) {
    state = applyLifecycleEvent(state, event, {
      approval: withApproval ? approval : undefined,
      request: request === undefined ? answered : request,
      keyring,
    });
  }
  return state;
}

/**
 * A complete dispatch bundle derived from vector `name`. Each `change` entry
 * edits one input before the artifacts that bind it are derived and signed, so
 * an unchanged bundle is accepted and a changed one stays consistent elsewhere.
 */
export function dispatchBundle(name, change = {}) {
  const base = vector(name);
  const policy = edit(base.snapshot?.policy_snapshot ?? base.policy, change.policy);
  const request = sign("request", edit(base.request, change.request));
  const decision = evaluateAuthorization(request, policy, { keyring });

  let grantRequest = null;
  let grantDecision = null;
  let grantPolicy = null;
  if (base.approval_authorization_request) {
    grantPolicy = edit(
      base.snapshot.approval_authorization_policy_snapshot,
      change.grantPolicy,
    );
    grantRequest = sign("request", edit(base.approval_authorization_request, change.grantRequest));
    grantDecision = evaluateAuthorization(grantRequest, grantPolicy, { keyring });
  }

  let approval = null;
  let events = [];
  if (base.approval) {
    const bound = {
      ...base.approval,
      request_digest: digest("request", grantRequest ?? request),
      decision_digest: digest("decision", grantDecision ?? decision),
    };
    approval = sign("approval", edit(bound, change.approval));
    events = chain(base.events, approval);
  }

  const snapshot = edit(
    {
      now: "2026-09-03T13:06:00Z",
      principal_id: request.principal.id,
      familiar_id: request.familiar.id,
      familiar_embodiment_digest: request.familiar.embodiment_digest,
      automation_id: request.automation.id,
      definition_revision: request.automation.definition_revision,
      definition_digest: request.automation.definition_digest,
      occurrence_id: request.execution.occurrence_id,
      run_id: request.execution.run_id,
      attempt: request.execution.attempt,
      fence_generation: request.execution.fence_generation,
      action_digest: request.action.digest,
      runtime_id: request.context.runtime.id,
      runtime_descriptor_digest: request.context.runtime.descriptor_digest,
      runtime_capabilities: request.context.runtime.capabilities,
      project_id: request.context.project_id,
      workspace_id: request.context.workspace_id,
      policy: request.versions.policy,
      policy_digest: request.versions.policy_digest,
      manifest: request.versions.manifest,
      manifest_digest: request.versions.manifest_digest,
      consumption_revision: 7,
      policy_snapshot: policy,
      approval_authorization_policy_snapshot: grantPolicy,
    },
    change.snapshot,
  );
  const consumption = sign("consumption", {
    schema_version: "opencoven.automation-consumption-snapshot/v1",
    snapshot_id: "consumption:refusal-test",
    recorded_at: "2026-09-03T13:05:30Z",
    store_revision: 7,
    request_adoptions: [
      {
        request_digest: digest("request", request),
        nonce: request.replay.nonce,
        adoption_key: request.replay.adoption_key,
      },
    ],
    decision_consumptions: [],
    approval_heads: approval
      ? [
          {
            approval_id: approval.approval_id,
            head_event_digest: digest("event", events.at(-1)),
            usage_count: events.filter((event) => event.event === "consume").length,
          },
        ]
      : [],
  });
  return {
    request,
    decision,
    approval,
    approval_authorization_request: grantRequest,
    approval_authorization_decision: grantDecision,
    lifecycle_events: events,
    consumption_snapshot: consumption,
    snapshot,
  };
}
