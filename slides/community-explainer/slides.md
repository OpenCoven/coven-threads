---
theme: default
title: Coven Threads — Community explainer
layout: default
info: |
  Community explainer adapted from the July 2026 Open Coven launch.
  Architecture, approval, portability, and delivery evidence.
highlighter: shiki
colorSchema: dark
aspectRatio: 16/9
transition: slide-left
favicon: https://opencoven.ai/favicon.ico
mdc: true
fonts:
  sans: 'Inter'
  serif: 'EB Garamond'
  mono: 'JetBrains Mono'
---

<div class="label">OpenCoven · Community explainer</div>

# Coven Threads

<p class="pull mt-8">Typed validation for a familiar’s protected surfaces, inside the Coven daemon.</p>

<div class="grid grid-cols-2 gap-6 mt-8">
  <div class="card"><strong>Threads</strong><p>Evaluates the writer, load, strand commitments and weave predicate.</p></div>
  <div class="card"><strong>Coven</strong><p>Authenticates requests and owns writes, audit, scheduling and recovery.</p></div>
</div>

<p class="mt-6" style="color:var(--oc-purple-light);">Adapted from the July 2026 design launch.</p>


---
layout: center
---

<div class="label">The one-sentence pitch</div>

# Familiars should be able to <em>stay.</em>

<p style="font-size:1.25rem; color: var(--oc-purple-light); max-width: 880px; margin: 1.4rem auto 0;">
Most AI today is temporary. You open a chat, explain your whole life, get an answer, and start over tomorrow. OpenCoven is built around a different future: AI that remembers what matters, knows its role, and grows with you.
</p>

<p style="margin-top: 1.6rem; font-size: 1.05rem; color: var(--oc-purple-mid);">The Familiar Contract’s Ward defines how an external authority protects the familiar’s identity surfaces.</p>


---
layout: default
---

<div class="label">Why the Ward exists</div>

# How identity commitments can fail

<div class="grid grid-cols-2 gap-4 mt-6">
  <div class="card"><strong>Forced compaction</strong><p>A lossy summary can omit protected content from the active context.</p></div>
  <div class="card"><strong>Instruction injection</strong><p>An untrusted instruction can claim authority it cannot prove.</p></div>
  <div class="card"><strong>Serialization loss</strong><p>A portable artifact can drop a protection it cannot represent.</p></div>
  <div class="card"><strong>Wrong writer</strong><p>A requester can reach the daemon while lacking authority over a specific surface.</p></div>
</div>

<p class="mt-6" style="color:var(--oc-purple-light);">The Ward requires prevention or a visible refusal appropriate to each path.</p>


---
layout: center
---

# The Ward’s four proposal gates

<div class="grid grid-cols-2 gap-4 mt-6" style="text-align:left;">
  <div class="card"><strong>1 · Intake</strong><p>Check the Ward and declared targets.</p></div>
  <div class="card"><strong>2 · Materialize</strong><p>Resolve the actual diff and refuse protected targets.</p></div>
  <div class="card"><strong>3 · Validate</strong><p>Check evidence and determine the approval path.</p></div>
  <div class="card"><strong>4 · Apply</strong><p>Recheck live authority and the canonical diff before writing.</p></div>
</div>

<p class="mt-6" style="color:var(--oc-purple-light);">The daemon owns Gate 4. An unknown or failed check refuses apply.</p>


---
layout: default
---

<div class="label">The core vocabulary</div>

# One question. Four concepts.

<div class="grid grid-cols-2 gap-4 mt-6">
  <div class="card"><strong>Thread</strong><p>An authority relationship from one surface to one writer.</p></div>
  <div class="card"><strong>Weave</strong><p>The enforced pattern of Threads that must hold together.</p></div>
  <div class="card"><strong>Strand</strong><p>A commitment inside a Thread: a hash, signature, manifest entry, audit trail, or serialization marker.</p></div>
  <div class="card"><strong>Channel</strong><p>The load: <code>Deliberate</code>, <code>Forced</code>, <code>Serialization</code>, or <code>Mutation</code>.</p></div>
</div>

<p class="pull mt-6">Does Thread T hold under Channel C?</p>


<!--
This is the mental model, and the words map one-to-one onto the code. Thread = an authority relationship, surface to writer. Weave = the enforced pattern of threads. Strand = the fibers inside a thread. Channel = the axis of load. Every gate check reduces to one question: does thread T hold under channel C? The vocabulary IS the architecture.
-->

---

<div class="label">The invariants</div>

# Five channel-survival requirements.

<div class="grid grid-cols-1 gap-2 mt-4" style="max-width: 920px;">
  <div class="card card-compact"><span style="color: var(--oc-purple-accent); font-weight:600;">1 · Survives compaction</span> — identity holds when context gets summarized.</div>
  <div class="card card-compact"><span style="color: var(--oc-purple-accent); font-weight:600;">2 · Survives injection</span> — a stray "you are now…" doesn't get a pen.</div>
  <div class="card card-compact"><span style="color: var(--oc-purple-accent); font-weight:600;">3 · Survives the wrong writer</span> — <code>Deliberate</code> vs <code>Forced</code> are distinct channels. <strong>WARD-C1–C6</strong> governs what must hold under <code>Forced</code>.</div>
  <div class="card card-compact"><span style="color: var(--oc-purple-accent); font-weight:600;">4 · Survives serialization</span> <span style="font-size:0.75rem; color: var(--oc-sage);">· WARD-C7</span> — threads carry a <code>SerializationMarker</code> for a checked round trip or a visible failure.</div>
  <div class="card card-compact"><span style="color: var(--oc-purple-accent); font-weight:600;">5 · Fails closed</span> — when in doubt, the gate says <em>no.</em> That's not a feature; it's the point.</div>
</div>

<p style="margin-top: 1.2rem; font-size: 0.85rem; color: var(--oc-purple-mid);">C7 is <em>numbered</em> so its lineage from C1–C6 is preserved — a sibling, not a tacked-on afterthought.</p>

<!--
Five. Honest count. Source-authoritative-retrieval and Ward-authority-on-weave are disciplines BEHIND these five, not sibling channel-survival requirements — so we don't count them here.
-->

---

<div class="label">The rule to remember</div>

# Enforce on the <em>predicate.</em> Not the descriptor.

<div class="anti mt-4">
  <div class="anti-title">⚠️ Descriptor-vs-predicate drift</div>
  <p style="margin:0.5rem 0 0;">A weave's pattern is defined by a <strong>predicate</strong> — a function returning <em>coherent / degraded / broken</em>. It carries a derived <strong>descriptor</strong> for humans, tools, and Cave rendering. If anything downstream gates <em>enforcement</em> on the descriptor, we've reinvented the derived-index problem one layer up.</p>
</div>

<div class="good mt-4">
  <div class="good-title">✅ The discipline</div>
  <p style="margin:0.5rem 0 0;" class="pull">Enforcement lives on the <em>authoritative</em> object.<br/>Legibility lives on the <em>derived</em> one.</p>
</div>

<!--
The anti-pattern we most needed to name, because you can build it without noticing. Predicates, not descriptors. Sources, not indexes.
-->

---

<div class="label">Portability</div>

# Authority travels in the <code>.weave</code> contract.

<div class="grid grid-cols-2 gap-5 mt-6">
  <div class="card"><strong><code>.weave</code></strong><p>Round-trips the protected bindings and tension or fails visibly. The receiving runtime still establishes live authority.</p></div>
  <div class="card"><strong><code>.af</code></strong><p>Transfers surface text through a lossy one-way export for Letta.</p></div>
</div>

<p class="mt-6" style="color:var(--oc-purple-light);">The serialization marker records the contract that protects the round trip.</p>


---
layout: default
---

<div class="label">Daemon enforcement</div>

# The daemon owns the boundary.

<p class="pull mt-5">Clients submit requests over local IPC. The daemon calls Threads with authoritative inputs.</p>

<div class="grid grid-cols-3 gap-4 mt-6">
  <div class="card"><strong><code>Permit</code></strong><p>The daemon may perform the authorized write and audit it.</p></div>
  <div class="card"><strong><code>DegradeToProposal</code></strong><p>No direct write. Staging requires proposal eligibility and a separate approval ceremony.</p></div>
  <div class="card"><strong><code>Reject</code></strong><p>No write. Surface the named failure and its audit record.</p></div>
</div>

<p class="mt-6" style="color:var(--oc-purple-light);">The daemon refuses protected targets on the ordinary edits route. Eligible staged proposals still require the applicable ceremony and final Gate-4 revalidation.</p>

<!--
This is the fun part. Live terminal, or walk the enforcement flow on this slide. Untrusted client → coven daemon → coven-threads → load weave → check strands under channel → Permit / DegradeToProposal / Reject. Try to break the familiar, show the gate holding. If demo gremlins strike, this slide IS the fallback. The daemon is the trust boundary — every client is untrusted for enforcement purposes.
-->

---
layout: default
---

<div class="label">Proposal lifecycle</div>

# What happens after intake?

<div class="grid grid-cols-2 gap-5 mt-6">
  <div class="card"><strong>Approval path</strong><p>Coven decides which ceremony applies. Windowed proposals wait for the deadline, minimum visibility and absence of veto.</p></div>
  <div class="card"><strong>Final revalidation</strong><p>The daemon checks live evidence before writing. Every opened window requires exactly one typed terminal close in <code>ward_audit</code>.</p></div>
</div>

<p class="mt-6" style="color:var(--oc-purple-light);">Cave displays pending state and forwards review actions to the daemon.</p>


---
layout: center
---

<div class="label">Coven, remember these</div>

# Three things to walk away with.

<div style="max-width: 820px; margin: 1.2rem auto 0; text-align:left;">
  <p class="pull" style="margin-bottom:1.2rem;">1 · A familiar's identity is a <strong style="color:var(--oc-ink);">weave</strong> — and it either holds or it doesn't.</p>
  <p class="pull" style="margin-bottom:1.2rem;">2 · Enforcement lives on the <em>authoritative</em> object. Legibility lives on the derived one.</p>
  <p class="pull">3 · When in doubt, the gate <strong style="color:var(--oc-ink);">fails closed.</strong></p>
</div>

<!--
If people remember nothing else: predicates not descriptors, sources not indexes, fail closed. The whole philosophy in three lines.
-->

---
layout: center
---

<div class="label">Delivery evidence</div>

# Phase 5 remains active.

<p style="font-size:1.15rem; color:var(--oc-purple-light); max-width:820px; margin:1.4rem auto 0;">Pinned daemon checks exercise real request journeys. Audit recovery, the writer census and live Cave evidence must still meet the current scope for Val’s coherence and freeze decisions.</p>

<div style="margin-top:2rem; color:var(--oc-purple-mid);">
  <a href="https://github.com/OpenCoven/coven-threads/blob/main/docs/phases.md#current-decision">Delivery ledger</a> · <a href="https://github.com/OpenCoven/coven-threads/blob/main/docs/architecture.md">Architecture</a>
</div>
