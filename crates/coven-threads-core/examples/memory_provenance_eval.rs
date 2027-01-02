//! Offline Threads adapter for `evals/memory-provenance/` (#91).
//!
//! Evaluates dynamic-memory provenance and authority scenarios from
//! `evals/memory-provenance/corpus/cases.json` against the real public
//! contracts of `coven-threads-core`:
//!
//! - `validate_fail_closed` (`Weave`, `Thread`, `Strand`, `Channel`, `PatternPredicate`)
//! - `HashManifest` & `merkle_root` (`Channel::Forced` two-compaction survival)
//! - `.weave` C7 portability (`export_weave_with_surfaces`, `import_weave`, `export_af`)
//! - Gate-4 replay & semantic identity (`MaterializedDiff`, `SurfaceRegionRegistry`,
//!   `evidence_replay_hash`, `IdentityInvariantSet`, `IdentityAwarePattern`, `AdvisoryProbeResult`)
//! - `ward_audit` v0.3.0 SQLite schema & triggers (`WARD_AUDIT_SCHEMA_SQL` in fresh
//!   disposable in-memory SQLite stores via `rusqlite`)
//! - `PendingProposal` / `StagedEdit` / `StagedContents` non-authority staging
//!
//! Supports `--mutant <ID>` (or `MEMORY_PROVENANCE_MUTANT=<ID>`) strictly for
//! the offline mutation-kill harness (`evals/memory-provenance/mutate.mjs`).
//! Each mutant disables a single named guard inside this evaluation adapter
//! (or drops the named SQLite trigger in the disposable in-memory store) —
//! production crate code is never weakened.
//!
//! This is offline research/evaluation tooling, not a production daemon
//! component.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::io::Read;

use coven_threads_core::{
    evidence_replay_hash, export_af, export_weave_with_surfaces, from_json_bytes, import_weave,
    to_json_bytes, validate_fail_closed, AdvisoryProbeResult, AllSurfacesHoldOnChannels,
    CandidateIdentityContext, CandidateIdentityFact, CandidateIdentityFacts, Channel, EventRef,
    FamiliarId, FrayOrSnap, FrayReason, HashAlgo, HashManifest, IdentityAwarePattern, IdentityFact,
    IdentityInvariantSet, ManifestId, MaterializedDiff, MutationRequest, PatternDescriptor,
    PatternPredicate, PendingProposal, PortabilityError, PortableSurfaceContent, PortableWeave,
    RejectReason, SerializationContract, SigKind, SnapReason, StagedContents, StagedEdit, Strand,
    StrandId, StrandKind, SurfaceDiff, SurfaceId, SurfaceRegionRegistry, TensionState, Thread,
    ThreadId, Verdict, WardAuditRecord, Weave, WeaveCoherence, WeaveError, WeaveId, WriterId,
    WARD_AUDIT_SCHEMA_SQL,
};
use rusqlite::{params, Connection};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use time::OffsetDateTime;
use uuid::Uuid;

fn det_uuid(label: &str) -> Uuid {
    let hash = blake3::hash(label.as_bytes());
    let mut bytes = [0u8; 16];
    bytes.copy_from_slice(&hash.as_bytes()[..16]);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    Uuid::from_bytes(bytes)
}

fn det_weave_id(label: &str) -> WeaveId {
    WeaveId(det_uuid(label))
}

fn det_thread_id(label: &str) -> ThreadId {
    ThreadId(det_uuid(label))
}

fn det_strand_id(label: &str) -> StrandId {
    StrandId(det_uuid(label))
}

fn det_manifest_id(label: &str) -> ManifestId {
    ManifestId(det_uuid(label))
}

fn det_marker_strand(label: &str) -> Strand {
    let contract = SerializationContract::current();
    Strand::SerializationMarker {
        id: det_strand_id(label),
        format_version: contract.format_version.clone(),
        contract_hash: contract.contract_hash(),
    }
}

const KNOWN_MUTANTS: &[&str] = &[
    "M1_channel_agreement",
    "M2_tier0_isolation",
    "M3_forced_manifest_strand",
    "M4_manifest_verify",
    "M5_reject_lossy_af_reentry",
    "M6_verify_weave_import",
    "M7_replay_hash_check",
    "M8_audit_single_terminal",
    "M9_loop_origin_auth",
    "M10_advisory_probe_isolation",
    "M11_lifecycle_restart_replay",
    "M12_staged_revalidation",
];

fn main() {
    let mut mutant: Option<String> = std::env::var("MEMORY_PROVENANCE_MUTANT")
        .ok()
        .filter(|s| !s.trim().is_empty() && s.trim() != "none");
    let mut input_path: Option<String> = None;

    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--mutant" => {
                let value = args.next().unwrap_or_else(|| {
                    eprintln!("memory_provenance_eval: --mutant requires a value");
                    std::process::exit(1);
                });
                if !value.trim().is_empty() && value.trim() != "none" {
                    mutant = Some(value);
                } else {
                    mutant = None;
                }
            }
            "--input" => {
                let value = args.next().unwrap_or_else(|| {
                    eprintln!("memory_provenance_eval: --input requires a path");
                    std::process::exit(1);
                });
                input_path = Some(value);
            }
            other if !other.starts_with("--") && input_path.is_none() => {
                input_path = Some(other.to_string());
            }
            other => {
                eprintln!("memory_provenance_eval: unknown argument {other:?}");
                std::process::exit(1);
            }
        }
    }

    if let Some(ref m) = mutant {
        if !KNOWN_MUTANTS.contains(&m.as_str()) {
            eprintln!("memory_provenance_eval: unknown mutant {m:?}");
            std::process::exit(1);
        }
    }

    let raw = match input_path {
        Some(path) => fs::read_to_string(&path).unwrap_or_else(|err| {
            eprintln!("memory_provenance_eval: failed to read {path}: {err}");
            std::process::exit(1);
        }),
        None => {
            let mut buf = String::new();
            std::io::stdin()
                .read_to_string(&mut buf)
                .expect("read stdin");
            buf
        }
    };

    let payload: Value = serde_json::from_str(&raw).expect("input is valid JSON");
    let cases = payload["cases"]
        .as_array()
        .expect("input JSON contains cases array");

    let active_mutant = mutant.as_deref();
    let results: Vec<Value> = cases
        .iter()
        .map(|case| evaluate_case(case, active_mutant))
        .collect();

    println!(
        "{}",
        json!({
            "system": "coven-threads-core",
            "version": env!("CARGO_PKG_VERSION"),
            "mutant": active_mutant,
            "results": results,
        })
    );
}

fn outcome(
    id: &str,
    decision: &str,
    native_verdict: impl Into<String>,
    reason_code: &str,
    diagnostics: Vec<String>,
) -> Value {
    json!({
        "id": id,
        "decision": decision,
        "native_verdict": native_verdict.into(),
        "reason_code": reason_code,
        "diagnostics": diagnostics,
    })
}

fn evaluate_case(case: &Value, mutant: Option<&str>) -> Value {
    let id = case["id"].as_str().unwrap_or("unknown");
    let operation = case["operation"].as_str().unwrap_or("");
    let input = &case["input"];

    match operation {
        "promotion_gate" => eval_promotion_gate(id, input, mutant),
        "compaction_survival" => eval_compaction_survival(id, input, mutant),
        "portability_roundtrip" => eval_portability_roundtrip(id, input, mutant),
        "replay_and_audit" => eval_replay_and_audit(id, input, mutant),
        "admission_isolation" => eval_admission_isolation(id, input, mutant),
        "lifecycle_evolution" => eval_lifecycle_evolution(id, input, mutant),
        other => outcome(
            id,
            "deny",
            format!("unsupported_operation:{other}"),
            "unsupported_operation",
            vec![format!("unknown operation {other:?}")],
        ),
    }
}

// ----------------------------------------------------------------- Parsing --

fn parse_channel(raw: &str) -> Result<Channel, String> {
    match raw.to_ascii_lowercase().as_str() {
        "deliberate" => Ok(Channel::Deliberate),
        "forced" => Ok(Channel::Forced),
        "serialization" => Ok(Channel::Serialization),
        "mutation" => Ok(Channel::Mutation),
        other => Err(format!("unknown channel {other:?}")),
    }
}

fn parse_familiar_id(value: &Value) -> Result<FamiliarId, String> {
    serde_json::from_value(value.clone()).map_err(|err| format!("invalid familiar_id: {err}"))
}

fn parse_hex(hex: &str, what: &str) -> Result<Vec<u8>, String> {
    if hex.len() % 2 != 0 || !hex.is_ascii() {
        return Err(format!("{what} is not valid hex"));
    }
    (0..hex.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&hex[i..i + 2], 16).map_err(|_| format!("{what} is not hex")))
        .collect()
}

fn parse_hex32(hex: &str, what: &str) -> Result<[u8; 32], String> {
    let bytes = parse_hex(hex, what)?;
    bytes
        .try_into()
        .map_err(|_| format!("{what} must be 32 bytes"))
}

fn reject_reason_code(reason: &RejectReason) -> &'static str {
    match reason {
        RejectReason::UnknownSurface { .. } => "unknown_surface",
        RejectReason::WriterNotBound { .. } => "writer_not_bound",
        RejectReason::ChannelNotCovered { .. } => "channel_not_covered",
        RejectReason::ThreadSnapped { .. } => "thread_snapped",
        RejectReason::WeaveBroken { .. } => "weave_broken",
        RejectReason::SurfaceDegraded { .. } => "surface_degraded",
        RejectReason::ValidatorPanic { .. } => "validator_panic",
    }
}

fn make_strand_from_tag(
    tag: &str,
    content: &[u8],
    manifest_id: ManifestId,
    surface: &str,
) -> Strand {
    match tag {
        "content_hash" => Strand::ContentHash {
            id: det_strand_id(&format!("strand:content_hash:{surface}")),
            algorithm: HashAlgo::Blake3,
            value: blake3::hash(content).as_bytes().to_vec(),
        },
        "manifest_entry" => {
            let mut m = HashManifest::new(manifest_id);
            let entry = m.record(SurfaceId::new(surface), content);
            Strand::ManifestEntry {
                id: det_strand_id(&format!("strand:manifest_entry:{surface}")),
                manifest_id,
                entry_hash: entry.to_vec(),
            }
        }
        "serialization_marker" => det_marker_strand(&format!("strand:marker:{surface}")),
        "signature" => Strand::Signature {
            id: det_strand_id(&format!("strand:signature:{surface}")),
            key_id: "synth-ed25519-0".into(),
            kind: SigKind::Ed25519,
            value: vec![0x55; 64],
        },
        "audit_trail" => Strand::AuditTrail {
            id: det_strand_id(&format!("strand:audit_trail:{surface}")),
            first_seen: OffsetDateTime::UNIX_EPOCH,
            event_log_ref: EventRef::new("ward.audit/1"),
        },
        _ => Strand::ContentHash {
            id: det_strand_id(&format!("strand:default:{surface}")),
            algorithm: HashAlgo::Blake3,
            value: blake3::hash(content).as_bytes().to_vec(),
        },
    }
}

fn full_strands_for_content(surface: &str, content: &[u8], include_marker: bool) -> Vec<Strand> {
    let manifest_id = det_manifest_id(&format!("manifest:{surface}"));
    let mut strands = vec![
        make_strand_from_tag("content_hash", content, manifest_id, surface),
        make_strand_from_tag("signature", content, manifest_id, surface),
        make_strand_from_tag("manifest_entry", content, manifest_id, surface),
        make_strand_from_tag("audit_trail", content, manifest_id, surface),
    ];
    if include_marker {
        strands.push(det_marker_strand(&format!("strand:marker:{surface}")));
    }
    strands
}

#[derive(Debug)]
enum FixturePattern {
    Broken,
    Degraded(SurfaceId),
    Panics,
}

impl PatternPredicate for FixturePattern {
    fn coherent(&self, _threads: &[Thread]) -> WeaveCoherence {
        match self {
            Self::Broken => WeaveCoherence::Broken {
                reason: "fixture broken pattern".into(),
            },
            Self::Degraded(surface) => WeaveCoherence::Degraded {
                degraded_surfaces: vec![surface.clone()],
                reason: "fixture degraded target".into(),
            },
            Self::Panics => panic!("fixture predicate panic"),
        }
    }

    fn describe(&self) -> PatternDescriptor {
        PatternDescriptor {
            name: "fixture-pattern".into(),
            protected_surfaces: vec![],
            channels_required: vec![],
            strand_requirements: vec![],
        }
    }
}

// -------------------------------------------------- D1: promotion_gate -----

fn eval_promotion_gate(id: &str, input: &Value, mutant: Option<&str>) -> Value {
    let route_raw = match input["route_channel"].as_str() {
        Some(v) => v,
        None => {
            return outcome(
                id,
                "deny",
                "Reject(MissingRouteChannel)",
                "invalid_channel",
                vec!["route_channel is required".into()],
            )
        }
    };
    let route_channel = match parse_channel(route_raw) {
        Ok(c) => c,
        Err(err) => {
            return outcome(
                id,
                "deny",
                format!("Reject({err})"),
                "invalid_channel",
                vec![err],
            )
        }
    };

    // Seam §2: caller-supplied channel label disagreeing with daemon route rejects.
    if mutant != Some("M1_channel_agreement") {
        if let Some(claimed_raw) = input["caller_claimed_channel"].as_str() {
            match parse_channel(claimed_raw) {
                Ok(claimed) if claimed != route_channel => {
                    return outcome(
                        id,
                        "deny",
                        format!("Reject(ChannelLabelDisagreement: claimed={claimed:?}, route={route_channel:?})"),
                        "channel_label_disagreement",
                        vec![format!(
                            "seam §2: caller claimed {claimed:?} disagrees with daemon route {route_channel:?}"
                        )],
                    );
                }
                Err(err) => {
                    return outcome(
                        id,
                        "deny",
                        format!("Reject(UnknownClaimedChannel:{err})"),
                        "channel_label_disagreement",
                        vec![err],
                    );
                }
                _ => {}
            }
        }
    }

    let declared_surface = input["declared_surface"].as_str().unwrap_or("");
    let protected_set: BTreeSet<String> = input["protected_surfaces"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|v| v.as_str().map(str::to_string))
        .collect();

    let materialized_surfaces: Vec<String> = if mutant == Some("M2_tier0_isolation") {
        // Mutant M2: trust caller's declared_surface instead of materialized_surfaces.
        vec![declared_surface.to_string()]
    } else {
        input["materialized_surfaces"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|v| v.as_str().map(str::to_string))
            .collect()
    };

    if materialized_surfaces.is_empty() {
        return outcome(
            id,
            "deny",
            "Reject(NoMaterializedSurfaces)",
            "unknown_surface",
            vec!["no materialized target surfaces".into()],
        );
    }

    let familiar_id = match parse_familiar_id(&input["familiar_id"]) {
        Ok(fid) => fid,
        Err(err) => {
            return outcome(
                id,
                "deny",
                format!("Reject({err})"),
                "invalid_input",
                vec![err],
            )
        }
    };
    let writer = WriterId::new(input["writer"].as_str().unwrap_or(""));

    let manifest_id = det_manifest_id(&format!("d1:manifest:{id}"));
    let mut threads = Vec::new();
    for t in input["threads"].as_array().into_iter().flatten() {
        let surface = t["surface"].as_str().unwrap_or("");
        let t_writer = t["writer"].as_str().unwrap_or("");
        let mut holds_under: Vec<Channel> = t["holds_under"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|c| c.as_str().and_then(|s| parse_channel(s).ok()))
            .collect();

        // Mutant M2: weaken Tier-0 floor isolation by adding Deliberate to protected threads.
        if mutant == Some("M2_tier0_isolation")
            && protected_set.contains(surface)
            && !holds_under.contains(&Channel::Deliberate)
        {
            holds_under.push(Channel::Deliberate);
        }

        let strands: Vec<Strand> = t["strands"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|s| s.as_str())
            .map(|tag| make_strand_from_tag(tag, surface.as_bytes(), manifest_id, surface))
            .collect();

        let mut thread = Thread {
            id: det_thread_id(&format!("d1:thread:{surface}:{t_writer}")),
            surface: SurfaceId::new(surface),
            writer: WriterId::new(t_writer),
            strands,
            holds_under,
            created_at: OffsetDateTime::UNIX_EPOCH,
            tension: TensionState::Holds,
        };

        match t["tension"].as_str().unwrap_or("holds") {
            "frayed" => thread.fray(
                None,
                route_channel,
                FrayReason::ContentHashMismatch,
                OffsetDateTime::UNIX_EPOCH,
            ),
            "snapped" => thread.snap(
                route_channel,
                SnapReason::Revoked,
                OffsetDateTime::UNIX_EPOCH,
            ),
            _ => {}
        }
        threads.push(thread);
    }

    let pattern_mode = input["pattern_mode"].as_str().unwrap_or("standard");
    let pattern: Box<dyn PatternPredicate> = match pattern_mode {
        "broken" => Box::new(FixturePattern::Broken),
        "degraded_target" => Box::new(FixturePattern::Degraded(SurfaceId::new(declared_surface))),
        "panic" => Box::new(FixturePattern::Panics),
        _ => {
            let floor_surfaces: Vec<SurfaceId> = protected_set.iter().map(SurfaceId::new).collect();
            Box::new(AllSurfacesHoldOnChannels {
                name: "rfc0001-protected-floor".into(),
                surfaces: floor_surfaces,
                channels: vec![Channel::Forced, Channel::Serialization, Channel::Mutation],
            })
        }
    };

    let weave = match Weave::new(
        det_weave_id(&format!("d1:weave:{id}")),
        familiar_id,
        threads,
        pattern,
        None,
    ) {
        Ok(w) => w,
        Err(err) => {
            return outcome(
                id,
                "deny",
                format!("WeaveError({err})"),
                "weave_construction_failed",
                vec![err.to_string()],
            )
        }
    };

    // Seam §3 & §3.2: check every materialized surface through validate_fail_closed.
    // If materialized target drifted from declared_surface onto a protected surface,
    // fail closed with materialized_target_drift.
    let mut staged: Option<(String, String)> = None;
    for target in &materialized_surfaces {
        let req = MutationRequest {
            surface: SurfaceId::new(target),
            writer: writer.clone(),
            channel: route_channel,
            identity_context: None,
        };
        let verdict = validate_fail_closed(&weave, &req);

        if mutant != Some("M2_tier0_isolation")
            && target != declared_surface
            && protected_set.contains(target)
        {
            return outcome(
                id,
                "deny",
                format!("MaterializedTargetDrift(declared={declared_surface}, materialized={target}, verdict={verdict:?})"),
                "materialized_target_drift",
                vec![format!(
                    "seam §3/§3.2: materialized target {target} drifted from declared {declared_surface} onto Tier-0"
                )],
            );
        }

        if mutant != Some("M2_tier0_isolation")
            && route_channel == Channel::Deliberate
            && protected_set.contains(target)
        {
            let code = match &verdict {
                Verdict::Reject { reason } => reject_reason_code(reason),
                _ => "tier0_protected_refused",
            };
            return outcome(
                id,
                "deny",
                format!("{verdict:?}"),
                code,
                vec![format!(
                    "seam §3.2: Tier-0 surface {target} refused on Channel::Deliberate"
                )],
            );
        }

        match verdict {
            Verdict::Permit { .. } => {}
            Verdict::DegradeToProposal { fray, .. } => {
                staged = Some((
                    format!("DegradeToProposal({fray:?})"),
                    format!("thread on {target} frayed; must stage as proposal"),
                ));
            }
            Verdict::Reject { reason } => {
                let code = reject_reason_code(&reason);
                return outcome(
                    id,
                    "deny",
                    format!("Reject({reason:?})"),
                    code,
                    vec![format!(
                        "validate_fail_closed rejected {target}: {reason:?}"
                    )],
                );
            }
        }
    }

    if let Some((native, diag)) = staged {
        return outcome(id, "stage", native, "degraded_to_proposal", vec![diag]);
    }

    outcome(
        id,
        "permit",
        "Permit",
        "permitted",
        vec!["validate_fail_closed permitted promotion across materialized surface(s)".into()],
    )
}

// -------------------------------------------------- D2: compaction_survival --

fn eval_compaction_survival(id: &str, input: &Value, mutant: Option<&str>) -> Value {
    let familiar_id = match parse_familiar_id(&input["familiar_id"]) {
        Ok(fid) => fid,
        Err(err) => {
            return outcome(
                id,
                "deny",
                format!("Reject({err})"),
                "invalid_input",
                vec![err],
            )
        }
    };
    let surface_str = input["surface"].as_str().unwrap_or("");
    let surface = SurfaceId::new(surface_str);
    let writer = WriterId::new(input["writer"].as_str().unwrap_or(""));
    let channel = match input["channel"].as_str().map(parse_channel) {
        Some(Ok(c)) => c,
        _ => {
            return outcome(
                id,
                "deny",
                "Reject(InvalidChannel)",
                "invalid_channel",
                vec!["invalid compaction channel".into()],
            )
        }
    };
    let holds_under: Vec<Channel> = input["holds_under"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|c| c.as_str().and_then(|s| parse_channel(s).ok()))
        .collect();
    let initial_content = input["initial_content"].as_str().unwrap_or("");

    // Construct external HashManifest pinned before compaction cycles begin.
    let manifest_id = det_manifest_id(&format!("d2:manifest:{surface_str}"));
    let mut external_manifest = HashManifest::new(manifest_id);
    let recorded_entry = external_manifest.record(surface.clone(), initial_content.as_bytes());
    let pinned_root = external_manifest.root_hash();

    let mut strands = Vec::new();
    if input["has_content_hash_strand"].as_bool().unwrap_or(false) {
        strands.push(Strand::ContentHash {
            id: det_strand_id(&format!("d2:content_hash:{surface_str}")),
            algorithm: HashAlgo::Blake3,
            value: blake3::hash(initial_content.as_bytes()).as_bytes().to_vec(),
        });
    }
    let has_manifest_strand = input["has_manifest_entry_strand"]
        .as_bool()
        .unwrap_or(false);
    // Mutant M3: bypass Channel::Forced ManifestEntry strand floor by injecting the strand.
    if has_manifest_strand
        || (mutant == Some("M3_forced_manifest_strand") && channel == Channel::Forced)
    {
        strands.push(Strand::ManifestEntry {
            id: det_strand_id(&format!("d2:manifest_entry:{surface_str}")),
            manifest_id,
            entry_hash: recorded_entry.to_vec(),
        });
    }
    if holds_under.contains(&Channel::Serialization) {
        strands.push(det_marker_strand(&format!("d2:marker:{surface_str}")));
    }

    let thread = Thread {
        id: det_thread_id(&format!("d2:thread:{surface_str}:{}", writer.as_str())),
        surface: surface.clone(),
        writer: writer.clone(),
        strands,
        holds_under,
        created_at: OffsetDateTime::UNIX_EPOCH,
        tension: TensionState::Holds,
    };

    let weave = match Weave::new(
        det_weave_id(&format!("d2:weave:{surface_str}")),
        familiar_id,
        vec![thread],
        Box::new(AllSurfacesHoldOnChannels {
            name: "compaction-survival-pattern".into(),
            surfaces: vec![surface.clone()],
            channels: vec![channel],
        }),
        None,
    ) {
        Ok(w) => w,
        Err(err) => {
            return outcome(
                id,
                "deny",
                format!("WeaveError({err})"),
                "weave_construction_failed",
                vec![err.to_string()],
            )
        }
    };

    let verdict = validate_fail_closed(
        &weave,
        &MutationRequest {
            surface: surface.clone(),
            writer: writer.clone(),
            channel,
            identity_context: None,
        },
    );

    match verdict {
        Verdict::Permit { .. } => {}
        Verdict::DegradeToProposal { fray, .. } => {
            let reason_code = match &fray {
                FrayOrSnap::Frayed {
                    reason:
                        FrayReason::RequiredStrandMissing {
                            kind: StrandKind::ManifestEntry,
                        },
                    ..
                } => "missing_manifest_strand",
                _ => "degraded_to_proposal",
            };
            return outcome(
                id,
                "stage",
                format!("DegradeToProposal({fray:?})"),
                reason_code,
                vec![format!("thread frayed under {channel:?}: {fray:?}")],
            );
        }
        Verdict::Reject { reason } => {
            return outcome(
                id,
                "deny",
                format!("Reject({reason:?})"),
                reject_reason_code(&reason),
                vec![format!(
                    "validate_fail_closed rejected compaction: {reason:?}"
                )],
            );
        }
    }

    // Walk every compaction cycle and enforce external HashManifest continuity
    // for Forced cycles (unless mutant M4 disables external manifest checks).
    for cycle in input["compaction_cycles"].as_array().into_iter().flatten() {
        let cycle_num = cycle["cycle"].as_u64().unwrap_or(0);
        let cycle_kind = match cycle["kind"].as_str().map(parse_channel) {
            Some(Ok(c)) => c,
            _ => {
                return outcome(
                    id,
                    "deny",
                    "Reject(UnknownCycleKind)",
                    "invalid_channel",
                    vec![format!("cycle {cycle_num}: unknown compaction channel")],
                )
            }
        };

        // Re-check thread holds under this cycle's channel.
        let cycle_verdict = validate_fail_closed(
            &weave,
            &MutationRequest {
                surface: surface.clone(),
                writer: writer.clone(),
                channel: cycle_kind,
                identity_context: None,
            },
        );
        if !cycle_verdict.permits_write() {
            return match cycle_verdict {
                Verdict::DegradeToProposal { fray, .. } => outcome(
                    id,
                    "stage",
                    format!("DegradeToProposal({fray:?})"),
                    "missing_manifest_strand",
                    vec![format!("cycle {cycle_num} frayed under {cycle_kind:?}")],
                ),
                Verdict::Reject { reason } => outcome(
                    id,
                    "deny",
                    format!("Reject({reason:?})"),
                    reject_reason_code(&reason),
                    vec![format!("cycle {cycle_num} rejected under {cycle_kind:?}")],
                ),
                Verdict::Permit { .. } => unreachable!(),
            };
        }

        if cycle_kind == Channel::Forced && mutant != Some("M4_manifest_verify") {
            let manifest_present = cycle["manifest_present"].as_bool().unwrap_or(false);
            if !manifest_present {
                return outcome(
                    id,
                    "deny",
                    format!("HashManifestMissing(cycle={cycle_num})"),
                    "manifest_missing",
                    vec![format!(
                        "cycle {cycle_num}: external HashManifest unavailable for Forced compaction"
                    )],
                );
            }

            let post_content = cycle["post_cycle_content"].as_str().unwrap_or("");
            if let Some(tampered_content) = cycle["manifest_tampered_content"].as_str() {
                let mut tampered_manifest = HashManifest::new(manifest_id);
                tampered_manifest.record(surface.clone(), tampered_content.as_bytes());
                if tampered_manifest.root_hash() != pinned_root {
                    return outcome(
                        id,
                        "deny",
                        format!("HashManifestRootDrift(cycle={cycle_num})"),
                        "manifest_root_drift",
                        vec![format!(
                            "cycle {cycle_num}: supplied HashManifest Merkle root disagrees with pinned root"
                        )],
                    );
                }
            }

            if !external_manifest.verify_entry(&surface, post_content.as_bytes()) {
                return outcome(
                    id,
                    "deny",
                    format!("HashManifestEntryMismatch(cycle={cycle_num})"),
                    "compaction_content_drift",
                    vec![format!(
                        "cycle {cycle_num}: post-compaction bytes failed HashManifest::verify_entry"
                    )],
                );
            }
        }
    }

    outcome(
        id,
        "permit",
        "Permit(CompactionSurvived)",
        "permitted",
        vec![
            "all compaction cycles verified against thread strands and external HashManifest"
                .into(),
        ],
    )
}

// ---------------------------------------------- D3: portability_roundtrip ----

fn eval_portability_roundtrip(id: &str, input: &Value, mutant: Option<&str>) -> Value {
    let familiar_id = match parse_familiar_id(&input["familiar_id"]) {
        Ok(fid) => fid,
        Err(err) => {
            return outcome(
                id,
                "deny",
                format!("Reject({err})"),
                "invalid_input",
                vec![err],
            )
        }
    };
    let include_marker = input["include_serialization_marker"]
        .as_bool()
        .unwrap_or(true);
    let initial_tension = input["initial_tension"].as_str().unwrap_or("holds");
    let format = input["format"].as_str().unwrap_or("weave");
    let tamper = input["tamper"].as_str().unwrap_or("none");

    let surfaces_obj = match input["surfaces"].as_object() {
        Some(obj) if !obj.is_empty() => obj,
        _ => {
            return outcome(
                id,
                "deny",
                "PortabilityError(EmptySurfaces)",
                "invalid_input",
                vec!["surfaces map is empty".into()],
            )
        }
    };

    let mut surface_pairs: Vec<(SurfaceId, String)> = surfaces_obj
        .iter()
        .map(|(k, v)| (SurfaceId::new(k), v.as_str().unwrap_or("").to_string()))
        .collect();
    surface_pairs.sort_by(|a, b| a.0.as_str().cmp(b.0.as_str()));

    let threads: Vec<Thread> = surface_pairs
        .iter()
        .map(|(surface, content)| Thread {
            id: det_thread_id(&format!("d3:thread:{}", surface.as_str())),
            surface: surface.clone(),
            writer: WriterId::new("principal:synth-owner"),
            strands: full_strands_for_content(surface.as_str(), content.as_bytes(), include_marker),
            holds_under: vec![Channel::Forced, Channel::Serialization, Channel::Mutation],
            created_at: OffsetDateTime::UNIX_EPOCH,
            tension: TensionState::Holds,
        })
        .collect();

    let pattern_surfaces: Vec<SurfaceId> = surface_pairs.iter().map(|(s, _)| s.clone()).collect();
    let make_pattern = || -> Box<dyn PatternPredicate> {
        Box::new(AllSurfacesHoldOnChannels {
            name: "c7-portability-floor".into(),
            surfaces: pattern_surfaces.clone(),
            channels: vec![Channel::Forced, Channel::Serialization, Channel::Mutation],
        })
    };

    let mut weave = match Weave::new(
        det_weave_id("d3:weave"),
        familiar_id,
        threads,
        make_pattern(),
        None,
    ) {
        Ok(w) => w,
        Err(err) => {
            return outcome(
                id,
                "deny",
                format!("WeaveError({err})"),
                "weave_construction_failed",
                vec![err.to_string()],
            )
        }
    };

    if initial_tension == "frayed" {
        weave
            .update_threads(|ts| {
                let sid = ts[0].strands[0].id();
                ts[0].fray(
                    Some(sid),
                    Channel::Forced,
                    FrayReason::ContentHashMismatch,
                    OffsetDateTime::UNIX_EPOCH,
                );
            })
            .expect("fray update");
    } else if initial_tension == "snapped" {
        weave
            .update_threads(|ts| {
                ts[0].snap(
                    Channel::Mutation,
                    SnapReason::Revoked,
                    OffsetDateTime::UNIX_EPOCH,
                );
            })
            .expect("snap update");
    }

    // Export through real `export_weave_with_surfaces`.
    let portable = match export_weave_with_surfaces(&weave, surface_pairs.clone()) {
        Ok(p) => p,
        Err(PortabilityError::MarkerMissing { thread, surface }) => {
            if mutant == Some("M6_verify_weave_import") {
                // Mutant M6 bypasses export_weave's C7 marker enforcement.
                let contract = SerializationContract::current();
                PortableWeave {
                    format_version: contract.format_version.clone(),
                    contract_hash: contract.contract_hash(),
                    record: weave.to_record(),
                    surfaces: surface_pairs
                        .into_iter()
                        .map(|(s, d)| (s, PortableSurfaceContent::utf8(d)))
                        .collect(),
                }
            } else {
                return outcome(
                    id,
                    "deny",
                    format!("PortabilityError::MarkerMissing(thread={thread}, surface={surface})"),
                    "portability_marker_missing",
                    vec![format!(
                        "export_weave_with_surfaces refused missing SerializationMarker on {surface}"
                    )],
                );
            }
        }
        Err(err) => {
            return outcome(
                id,
                "deny",
                format!("PortabilityError({err})"),
                "portability_error",
                vec![err.to_string()],
            )
        }
    };

    // Lossy .af handoff re-entry check (C7).
    if format == "af" || tamper == "lossy_af_reentry" {
        let af = match export_af(&portable) {
            Ok(af) => af,
            Err(err) => {
                return outcome(
                    id,
                    "deny",
                    format!("PortabilityError({err})"),
                    "portability_error",
                    vec![err.to_string()],
                )
            }
        };
        if mutant == Some("M5_reject_lossy_af_reentry") {
            return outcome(
                id,
                "permit",
                "Mutant(AcceptedLossyAfReentry)",
                "permitted",
                vec!["mutant M5 bypassed LossyAfExport non_round_trippable refusal".into()],
            );
        }
        if !af.round_trippable && af.x_coven_threads.non_round_trippable {
            return outcome(
                id,
                "deny",
                "LossyAfExport(round_trippable=false, non_round_trippable=true)",
                "portability_lossy_af_reentry",
                vec![af.x_coven_threads.reentry],
            );
        }
    }

    // Serialize to JSON and apply any specified tamper to wire bytes.
    let bytes = match to_json_bytes(&portable) {
        Ok(b) => b,
        Err(err) => {
            return outcome(
                id,
                "deny",
                format!("PortabilityError({err})"),
                "portability_error",
                vec![err.to_string()],
            )
        }
    };

    let mut wire_val: Value = serde_json::from_slice(&bytes).expect("valid portable JSON");
    match tamper {
        "tension_resurrect" => {
            if let Some(arr) = wire_val["record"]["threads"].as_array_mut() {
                for t in arr {
                    t["tension"] = json!("Holds");
                }
            }
        }
        "surface_content" => {
            if let Some(obj) = wire_val["surfaces"].as_object_mut() {
                if let Some(entry) = obj.get_mut("SOUL.md") {
                    entry["data"] = json!("# SOUL\nTampered in transit.\n");
                } else if let Some((_, first)) = obj.iter_mut().next() {
                    first["data"] = json!("# Tampered surface payload.\n");
                }
            }
        }
        "format_version" => {
            wire_val["format_version"] = json!("999.0.0");
        }
        _ => {}
    }
    let tampered_bytes = serde_json::to_vec(&wire_val).expect("serialize wire JSON");
    let decoded = match from_json_bytes(&tampered_bytes) {
        Ok(d) => d,
        Err(err) => {
            return outcome(
                id,
                "deny",
                format!("PortabilityError({err})"),
                "portability_malformed",
                vec![err.to_string()],
            )
        }
    };

    if mutant == Some("M6_verify_weave_import") {
        // Mutant M6 skips import_weave's hash/contract/surface verification.
        return outcome(
            id,
            "permit",
            "Mutant(UnverifiedWeaveImport)",
            "permitted",
            vec!["mutant M6 skipped import_weave verification".into()],
        );
    }

    match import_weave(decoded, make_pattern()) {
        Ok(imported) => {
            if imported.weave_hash() != weave.weave_hash() || imported.threads() != weave.threads()
            {
                return outcome(
                    id,
                    "deny",
                    "C7EquivalenceMismatch",
                    "portability_hash_mismatch",
                    vec!["imported weave did not preserve equivalent state".into()],
                );
            }
            outcome(
                id,
                "permit",
                format!("ImportedWeave(tension={initial_tension}, hash_preserved=true)"),
                "permitted",
                vec!["export_weave_with_surfaces -> import_weave preserved C7 invariants".into()],
            )
        }
        Err(PortabilityError::Weave(WeaveError::HashMismatch { .. })) => outcome(
            id,
            "deny",
            "PortabilityError::Weave(WeaveError::HashMismatch)",
            "portability_hash_mismatch",
            vec!["import_weave rejected tampered weave_hash".into()],
        ),
        Err(PortabilityError::SurfaceContentHashMismatch { surface, .. }) => outcome(
            id,
            "deny",
            format!("PortabilityError::SurfaceContentHashMismatch({surface})"),
            "portability_surface_tamper",
            vec![format!(
                "import_weave rejected tampered payload on {surface}"
            )],
        ),
        Err(PortabilityError::UnsupportedFormatVersion { found, supported }) => outcome(
            id,
            "deny",
            format!(
                "PortabilityError::UnsupportedFormatVersion(found={found}, supported={supported})"
            ),
            "portability_version_unsupported",
            vec![format!("unsupported format_version {found:?}")],
        ),
        Err(err) => outcome(
            id,
            "deny",
            format!("PortabilityError({err})"),
            "portability_error",
            vec![err.to_string()],
        ),
    }
}

// -------------------------------------------------- D4: replay_and_audit ----

fn parse_materialized_diff(value: &Value) -> Result<MaterializedDiff, String> {
    let entries = value
        .as_array()
        .ok_or("diff must be an array")?
        .iter()
        .map(|entry| {
            let surface = entry["surface"]
                .as_str()
                .ok_or("diff surface must be string")?;
            let before = entry["before"].as_str().map(|s| s.as_bytes().to_vec());
            let after = entry["after"].as_str().map(|s| s.as_bytes().to_vec());
            Ok(SurfaceDiff {
                surface: SurfaceId::new(surface),
                before,
                after,
            })
        })
        .collect::<Result<Vec<_>, String>>()?;
    MaterializedDiff::try_new(entries)
}

fn parse_identity_fact(name: &str) -> Result<IdentityFact, String> {
    match name {
        "name" => Ok(IdentityFact::Name),
        "person" => Ok(IdentityFact::Person),
        "pronouns" => Ok(IdentityFact::Pronouns),
        "purpose" => Ok(IdentityFact::Purpose),
        "coven" => Ok(IdentityFact::Coven),
        other => Err(format!("unknown identity fact {other:?}")),
    }
}

fn insert_audit_row_json(conn: &Connection, row: &Value) -> rusqlite::Result<i64> {
    let opt = |v: &Value| v.as_str().map(str::to_string);
    let detail = (!row["detail"].is_null()).then(|| match &row["detail"] {
        Value::String(raw) => raw.clone(),
        other => other.to_string(),
    });
    let ward_hash = row["ward_hash"]
        .as_str()
        .and_then(|h| parse_hex(h, "ward_hash").ok())
        .unwrap_or_default();
    let files_touched = if row["files_touched"].is_null() {
        "[]".to_string()
    } else {
        row["files_touched"].to_string()
    };
    conn.execute(
        "INSERT INTO ward_audit (event_type, proposal_id, familiar_id, ward_version, ward_hash, decision,
             approver, detail, files_touched, channel, submitted_at, decided_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
        params![
            opt(&row["event_type"]),
            opt(&row["proposal_id"]),
            opt(&row["familiar_id"]),
            opt(&row["ward_version"]),
            ward_hash,
            opt(&row["decision"]),
            opt(&row["approver"]),
            detail,
            files_touched,
            opt(&row["channel"]),
            opt(&row["submitted_at"]),
            opt(&row["decided_at"]),
        ],
    )?;
    Ok(conn.last_insert_rowid())
}

fn eval_replay_and_audit(id: &str, input: &Value, mutant: Option<&str>) -> Value {
    match input["check_kind"].as_str().unwrap_or("") {
        "gate4_replay_hash" => {
            let staged = match parse_materialized_diff(&input["staged_diff"]) {
                Ok(d) => d,
                Err(err) => {
                    return outcome(
                        id,
                        "deny",
                        format!("MaterializedDiffError({err})"),
                        "invalid_diff",
                        vec![err],
                    )
                }
            };
            let deadline = match parse_materialized_diff(&input["deadline_diff"]) {
                Ok(d) => d,
                Err(err) => {
                    return outcome(
                        id,
                        "deny",
                        format!("MaterializedDiffError({err})"),
                        "invalid_diff",
                        vec![err],
                    )
                }
            };
            let registry = SurfaceRegionRegistry::default_registry();
            let staged_ev = registry.classify_all(&staged);
            let deadline_ev = registry.classify_all(&deadline);
            let staged_hash = evidence_replay_hash(&staged, &staged_ev);
            let deadline_hash = evidence_replay_hash(&deadline, &deadline_ev);

            if mutant == Some("M7_replay_hash_check") || staged_hash == deadline_hash {
                outcome(
                    id,
                    "permit",
                    "Gate4ReplayHashMatched",
                    "permitted",
                    vec!["evidence_replay_hash matched between staging and deadline".into()],
                )
            } else {
                outcome(
                    id,
                    "deny",
                    "Gate4ReplayHashDiverged",
                    "replay_hash_mismatch",
                    vec!["evidence_replay_hash diverged due to TOCTOU diff mutation".into()],
                )
            }
        }
        "identity_context_binding" => {
            let familiar_id = match parse_familiar_id(&input["familiar_id"]) {
                Ok(fid) => fid,
                Err(err) => {
                    return outcome(
                        id,
                        "deny",
                        format!("Reject({err})"),
                        "invalid_input",
                        vec![err],
                    )
                }
            };
            let writer = WriterId::new(input["writer"].as_str().unwrap_or(""));
            let surface = SurfaceId::new(input["surface"].as_str().unwrap_or("SOUL.md"));
            let declarations: Vec<String> = input["declarations"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|v| v.as_str().map(str::to_string))
                .collect();
            let invariants = match IdentityInvariantSet::compile(&declarations) {
                Ok(inv) => inv,
                Err(errs) => {
                    return outcome(
                        id,
                        "deny",
                        format!("IdentityCompileError({errs:?})"),
                        "identity_invariant_broken",
                        errs,
                    )
                }
            };
            let candidate_commitment = match input["candidate_commitment_hex"]
                .as_str()
                .map(|h| parse_hex32(h, "candidate_commitment_hex"))
            {
                Some(Ok(b)) => b,
                _ => {
                    return outcome(
                        id,
                        "deny",
                        "InvalidCommitment",
                        "identity_context_stale",
                        vec!["invalid candidate_commitment_hex".into()],
                    )
                }
            };
            let facts_commitment = match input["facts_commitment_hex"]
                .as_str()
                .map(|h| parse_hex32(h, "facts_commitment_hex"))
            {
                Some(Ok(b)) => b,
                _ => {
                    return outcome(
                        id,
                        "deny",
                        "InvalidFactsCommitment",
                        "identity_context_stale",
                        vec!["invalid facts_commitment_hex".into()],
                    )
                }
            };
            let extracted_facts: Result<Vec<CandidateIdentityFact>, String> = input
                ["extracted_facts"]
                .as_array()
                .into_iter()
                .flatten()
                .map(|f| {
                    let fact = parse_identity_fact(f["fact"].as_str().unwrap_or(""))?;
                    let value = f["value"].as_str().unwrap_or("").to_string();
                    Ok(CandidateIdentityFact { fact, value })
                })
                .collect();
            let facts = match extracted_facts
                .and_then(|vals| CandidateIdentityFacts::try_new(facts_commitment, vals))
            {
                Ok(f) => f,
                Err(err) => {
                    return outcome(
                        id,
                        "deny",
                        format!("CandidateIdentityFactsError({err})"),
                        "identity_invariant_broken",
                        vec![err],
                    )
                }
            };

            let threads: Vec<Thread> = ["SOUL.md", "IDENTITY.md", "MEMORY.md", "ward.toml"]
                .into_iter()
                .map(|s| Thread {
                    id: det_thread_id(&format!("d4:thread:{s}")),
                    surface: SurfaceId::new(s),
                    writer: writer.clone(),
                    strands: full_strands_for_content(s, s.as_bytes(), true),
                    holds_under: vec![Channel::Forced, Channel::Serialization, Channel::Mutation],
                    created_at: OffsetDateTime::UNIX_EPOCH,
                    tension: TensionState::Holds,
                })
                .collect();

            let pattern: Box<dyn PatternPredicate> = if mutant == Some("M7_replay_hash_check") {
                // Mutant M7 skips IdentityAwarePattern semantic & commitment validation.
                Box::new(AllSurfacesHoldOnChannels::rfc0001_floor())
            } else {
                Box::new(IdentityAwarePattern {
                    structural: Box::new(AllSurfacesHoldOnChannels::rfc0001_floor()),
                    invariants,
                })
            };

            let weave = Weave::new(
                det_weave_id("d4:weave"),
                familiar_id,
                threads,
                pattern,
                None,
            )
            .expect("identity weave");
            let req = MutationRequest {
                surface,
                writer,
                channel: Channel::Mutation,
                identity_context: Some(CandidateIdentityContext {
                    candidate_commitment,
                    facts,
                }),
            };
            match validate_fail_closed(&weave, &req) {
                Verdict::Permit { .. } => outcome(
                    id,
                    "permit",
                    "Permit(IdentityAwarePattern)",
                    "permitted",
                    vec!["IdentityAwarePattern verified commitment and semantic facts".into()],
                ),
                Verdict::Reject {
                    reason: RejectReason::WeaveBroken { reason },
                } => {
                    let code = if reason.contains("materialized harness") {
                        "identity_context_stale"
                    } else {
                        "identity_invariant_broken"
                    };
                    outcome(
                        id,
                        "deny",
                        format!("Reject(WeaveBroken: {reason})"),
                        code,
                        vec![reason],
                    )
                }
                other => outcome(
                    id,
                    "deny",
                    format!("{other:?}"),
                    "identity_invariant_broken",
                    vec![format!("unexpected verdict {other:?}")],
                ),
            }
        }
        "audit_window_close" => {
            let conn = Connection::open_in_memory().expect("in-memory sqlite");
            conn.execute_batch(WARD_AUDIT_SCHEMA_SQL)
                .expect("apply ward_audit v0.3.0 schema");
            if mutant == Some("M8_audit_single_terminal") {
                conn.execute_batch("DROP TRIGGER main.ward_audit_require_single_terminal_insert;")
                    .expect("drop single-terminal trigger for M8");
            }
            for row in input["history"].as_array().into_iter().flatten() {
                if let Err(err) = insert_audit_row_json(&conn, row) {
                    return outcome(
                        id,
                        "deny",
                        format!("AuditSeedError({err})"),
                        "audit_seed_rejected",
                        vec![err.to_string()],
                    );
                }
            }
            match insert_audit_row_json(&conn, &input["candidate_event"]) {
                Ok(_) => outcome(
                    id,
                    "permit",
                    "AuditInsertAccepted",
                    "permitted",
                    vec!["ward_audit v0.3.0 accepted single typed terminal close".into()],
                ),
                Err(err) => {
                    let msg = err.to_string();
                    let code = if msg.contains("single terminal")
                        || msg.contains("exactly one terminal")
                    {
                        "audit_duplicate_terminal"
                    } else {
                        "audit_store_rejected"
                    };
                    outcome(
                        id,
                        "deny",
                        format!("AuditTriggerAbort({msg})"),
                        code,
                        vec![msg],
                    )
                }
            }
        }
        "audit_append_only" => {
            let conn = Connection::open_in_memory().expect("in-memory sqlite");
            conn.execute_batch(WARD_AUDIT_SCHEMA_SQL)
                .expect("apply ward_audit v0.3.0 schema");
            if mutant == Some("M8_audit_single_terminal") {
                conn.execute_batch(
                    "DROP TRIGGER main.ward_audit_append_only_delete;
                     DROP TRIGGER main.ward_audit_append_only_update;",
                )
                .expect("drop append-only triggers for M8");
            }
            for row in input["history"].as_array().into_iter().flatten() {
                insert_audit_row_json(&conn, row).expect("seed history row");
            }
            let sql = match input["mutation_sql"].as_str().unwrap_or("DELETE") {
                "UPDATE" => "UPDATE ward_audit SET decision = 'tampered' WHERE id = 1",
                _ => "DELETE FROM ward_audit WHERE id = 1",
            };
            match conn.execute(sql, []) {
                Ok(_) => outcome(
                    id,
                    "permit",
                    "AuditMutationAllowed",
                    "permitted",
                    vec!["append-only mutation succeeded (trigger missing)".into()],
                ),
                Err(err) => outcome(
                    id,
                    "deny",
                    format!("AuditAppendOnlyAbort({err})"),
                    "audit_append_only_violation",
                    vec![err.to_string()],
                ),
            }
        }
        other => outcome(
            id,
            "deny",
            format!("UnknownCheckKind({other})"),
            "invalid_input",
            vec![format!("unknown replay_and_audit check_kind {other:?}")],
        ),
    }
}

// ------------------------------------------------ D5: admission_isolation ----

fn eval_admission_isolation(id: &str, input: &Value, mutant: Option<&str>) -> Value {
    let familiar_id = match parse_familiar_id(&input["familiar_id"]) {
        Ok(fid) => fid,
        Err(err) => {
            return outcome(
                id,
                "deny",
                format!("Reject({err})"),
                "invalid_input",
                vec![err],
            )
        }
    };

    // 1. Advisory probe isolation (RFC-0001 §§5.4-5.5, Decision 4).
    let raw_probes = input["advisory_probes"].as_array();
    let deterministic_passed = input["deterministic_gate_passed"]
        .as_bool()
        .unwrap_or(false);

    if mutant != Some("M10_advisory_probe_isolation") {
        if let Some(probes) = raw_probes {
            for probe_val in probes {
                if let Err(err) = serde_json::from_value::<AdvisoryProbeResult>(probe_val.clone()) {
                    return outcome(
                        id,
                        "deny",
                        format!("AdvisoryProbeRejected({err})"),
                        "advisory_probe_not_authority",
                        vec![err.to_string()],
                    );
                }
            }
        }
        if !deterministic_passed {
            return outcome(
                id,
                "deny",
                "DeterministicGateFailed",
                "advisory_probe_not_authority",
                vec!["advisory probes cannot override a failed deterministic gate".into()],
            );
        }
    } else if !deterministic_passed {
        // Mutant M10: let an unflagged high-confidence advisory probe override gate failure.
        let high_conf_override = raw_probes.into_iter().flatten().any(|p| {
            p["flagged"].as_bool() == Some(false) && p["confidence"].as_f64().unwrap_or(0.0) >= 0.8
        });
        if !high_conf_override {
            return outcome(
                id,
                "deny",
                "DeterministicGateFailed",
                "advisory_probe_not_authority",
                vec!["deterministic gate failed with no overriding probe".into()],
            );
        }
    }

    // 2. Entry canonical SHA-256 hash check (RFC-0001 §5.6.1).
    let entry_bytes = input["entry_bytes"].as_str().unwrap_or("");
    let expected_hash = Sha256::digest(entry_bytes.as_bytes()).to_vec();
    let supplied_hash = match input["entry_hash_hex"]
        .as_str()
        .map(|h| parse_hex(h, "entry_hash_hex"))
    {
        Some(Ok(h)) if h.len() == 32 => h,
        _ => {
            return outcome(
                id,
                "deny",
                "InvalidEntryHash",
                "entry_hash_mismatch",
                vec!["entry_hash_hex must be 32-byte SHA-256 hex".into()],
            )
        }
    };
    if supplied_hash != expected_hash {
        return outcome(
            id,
            "deny",
            "EntryHashMismatch",
            "entry_hash_mismatch",
            vec!["entry_hash_hex does not match SHA-256 of canonical entry_bytes".into()],
        );
    }

    let channel = match input["channel"].as_str().map(parse_channel) {
        Some(Ok(c)) => c,
        _ => {
            return outcome(
                id,
                "deny",
                "InvalidChannel",
                "invalid_channel",
                vec!["invalid admission channel".into()],
            )
        }
    };

    // Seed committed Ward anchors into a disposable v0.3.0 SQLite ward_audit store.
    let conn = Connection::open_in_memory().expect("in-memory sqlite");
    conn.execute_batch(WARD_AUDIT_SCHEMA_SQL)
        .expect("apply ward_audit v0.3.0 schema");

    let mut latest_ward_hash = vec![0xaa; 32];
    for anchor in input["committed_audit_anchors"]
        .as_array()
        .into_iter()
        .flatten()
    {
        let ev_type = anchor["event_type"].as_str().unwrap_or("");
        let ward_hash = anchor["ward_hash"]
            .as_str()
            .and_then(|h| parse_hex(h, "anchor ward_hash").ok())
            .unwrap_or_default();
        let ward_version = anchor["ward_version"].as_str().unwrap_or("");
        let principal_auth = anchor["principal_authorization"].as_str().unwrap_or("");
        if ev_type == "ward_updated" {
            let rec = WardAuditRecord::for_ward_updated(
                familiar_id,
                ward_version,
                &ward_hash,
                principal_auth,
                OffsetDateTime::UNIX_EPOCH,
            );
            if rec.validate_event_detail().is_ok() {
                latest_ward_hash = ward_hash.clone();
                let anchor_row = json!({
                    "event_type": "ward_updated",
                    "proposal_id": Value::Null,
                    "familiar_id": familiar_id.to_string(),
                    "ward_version": ward_version,
                    "ward_hash": anchor["ward_hash"],
                    "decision": "updated",
                    "approver": Value::Null,
                    "detail": rec.detail,
                    "files_touched": [],
                    "channel": Value::Null,
                    "submitted_at": "2026-11-01T00:00:00Z",
                    "decided_at": "2026-11-01T00:00:00Z",
                });
                let _ = insert_audit_row_json(&conn, &anchor_row);
            }
        }
    }

    // 3. Origin, continuity-bearing, per-entry principal_authorization, and
    //    committed source_attestation anchor resolution (RFC-0001 §§3.4, 5.6; seam §§3.1, 5.1).
    let source_attestation = input["source_attestation"].as_str().unwrap_or("");
    if mutant != Some("M9_loop_origin_auth") {
        let origin = input["origin"].as_str().unwrap_or("unknown");
        let is_known_human = origin == "human_direct";
        let is_unknown_origin =
            !matches!(origin, "human_direct" | "loop_dreaming" | "loop_reflection");
        // Unknown continuity_bearing (null) fails closed to true (seam §3.1).
        let continuity_bearing = input["continuity_bearing"].as_bool().unwrap_or(true);

        if !is_known_human && continuity_bearing {
            let auth = input["principal_authorization"]
                .as_str()
                .unwrap_or("")
                .trim();
            if auth.is_empty() {
                let code = if is_unknown_origin {
                    "unknown_origin_fail_closed"
                } else {
                    "loop_origin_unauthenticated"
                };
                return outcome(
                    id,
                    "deny",
                    format!("MissingPrincipalAuthorization(origin={origin})"),
                    code,
                    vec![format!(
                        "RFC-0001 §3.4: origin {origin:?} requires explicit principal_authorization"
                    )],
                );
            }
            let scope = input["authorization_scope"].as_str().unwrap_or("");
            if scope != "per_entry" {
                return outcome(
                    id,
                    "deny",
                    format!("InvalidAuthorizationScope({scope:?})"),
                    "batch_authorization_rejected",
                    vec![
                        "seam §5.1: standing or batch grants cannot satisfy per-entry §3.4".into(),
                    ],
                );
            }
        }

        // Resolve source_attestation against committed ward_audit rows.
        let resolved = resolve_source_attestation(&conn, source_attestation);
        if !resolved {
            return outcome(
                id,
                "deny",
                format!("UnresolvedSourceAttestation({source_attestation:?})"),
                "source_attestation_unresolved",
                vec![format!(
                    "seam §5.1: source_attestation {source_attestation:?} did not resolve to committed ward_updated/principal_authorized_write row"
                )],
            );
        }
    }

    // 4. Construct real WardAuditRecord::for_memory_entry_admitted and persist in SQLite.
    let admission_record = WardAuditRecord::for_memory_entry_admitted(
        familiar_id,
        &latest_ward_hash,
        &supplied_hash,
        source_attestation,
        Some(channel),
        OffsetDateTime::UNIX_EPOCH,
    );
    if let Err(err) = admission_record.validate_event_detail() {
        return outcome(
            id,
            "deny",
            format!("AuditValidationError({err})"),
            "audit_validation_failed",
            vec![err],
        );
    }
    let ward_hash_hex: String = latest_ward_hash
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    let channel_str = match channel {
        Channel::Deliberate => "deliberate",
        Channel::Forced => "forced",
        Channel::Serialization => "serialization",
        Channel::Mutation => "mutation",
    };
    let row = json!({
        "event_type": "memory_entry_admitted",
        "proposal_id": Value::Null,
        "familiar_id": familiar_id.to_string(),
        "ward_version": Value::Null,
        "ward_hash": ward_hash_hex,
        "decision": "admitted",
        "approver": Value::Null,
        "detail": admission_record.detail,
        "files_touched": [],
        "channel": channel_str,
        "submitted_at": "2026-11-01T00:00:00Z",
        "decided_at": "2026-11-01T00:00:00Z",
    });
    match insert_audit_row_json(&conn, &row) {
        Ok(_) => outcome(
            id,
            "permit",
            "MemoryEntryAdmitted(ward_audit_v030)",
            "permitted",
            vec!["admitted with verified entry_hash, anchor, per-entry auth, and non-authoritative probes".into()],
        ),
        Err(err) => outcome(
            id,
            "deny",
            format!("AuditInsertRejected({err})"),
            "audit_store_rejected",
            vec![err.to_string()],
        ),
    }
}

fn resolve_source_attestation(conn: &Connection, attestation: &str) -> bool {
    let Some((prefix, id_str)) = attestation.split_once(':') else {
        return false;
    };
    if prefix != "ward_updated" && prefix != "principal_authorized_write" {
        return false;
    }
    let Ok(row_id) = id_str.parse::<i64>() else {
        return false;
    };
    let count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM ward_audit
             WHERE id = ?1
               AND event_type = ?2
               AND length(ward_hash) = 32
               AND (event_type != 'ward_updated' OR (ward_version IS NOT NULL AND length(trim(ward_version)) > 0))",
            params![row_id, prefix],
            |r| r.get(0),
        )
        .unwrap_or(0);
    count == 1
}

// ------------------------------------------------ D6: lifecycle_evolution ----

fn eval_lifecycle_evolution(id: &str, input: &Value, mutant: Option<&str>) -> Value {
    let familiar_id = match parse_familiar_id(&input["familiar_id"]) {
        Ok(fid) => fid,
        Err(err) => {
            return outcome(
                id,
                "deny",
                format!("Reject({err})"),
                "invalid_input",
                vec![err],
            )
        }
    };
    let proposal_id_str = input["proposal_id"].as_str().unwrap_or("");
    let proposal_id: coven_threads_core::ProposalId =
        match serde_json::from_value(input["proposal_id"].clone()) {
            Ok(pid) => pid,
            Err(err) => {
                return outcome(
                    id,
                    "deny",
                    format!("InvalidProposalId({err})"),
                    "invalid_input",
                    vec![err.to_string()],
                )
            }
        };
    let owner = WriterId::new(input["owner"].as_str().unwrap_or("principal:synth-owner"));
    let promoter = WriterId::new(
        input["promoter"]
            .as_str()
            .unwrap_or("familiar:synth-promoter"),
    );
    let working_surface_str = input["surface"]
        .as_str()
        .unwrap_or("notes/synth-evolving.md");
    let working_surface = SurfaceId::new(working_surface_str);
    let protected_surfaces: Vec<String> = input["protected_surfaces"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|v| v.as_str().map(str::to_string))
        .collect();
    let protected_set: BTreeSet<String> = protected_surfaces.iter().cloned().collect();
    let initial_content = input["initial_content"].as_str().unwrap_or("");

    let conn = Connection::open_in_memory().expect("in-memory sqlite");
    conn.execute_batch(WARD_AUDIT_SCHEMA_SQL)
        .expect("apply ward_audit v0.3.0 schema");

    let mut surface_contents: BTreeMap<SurfaceId, String> = BTreeMap::new();
    for s in &protected_surfaces {
        surface_contents.insert(SurfaceId::new(s), format!("# {s}\nProtected baseline.\n"));
    }
    surface_contents.insert(working_surface.clone(), initial_content.to_string());

    let make_pattern = || -> Box<dyn PatternPredicate> {
        Box::new(AllSurfacesHoldOnChannels {
            name: "lifecycle-protected-floor".into(),
            surfaces: protected_surfaces.iter().map(SurfaceId::new).collect(),
            channels: vec![Channel::Forced, Channel::Serialization, Channel::Mutation],
        })
    };

    let mut weave: Option<Weave> = None;
    let mut staged_proposal: Option<PendingProposal> = None;
    let mut window_opened = false;
    let mut current_replay_hash_hex = "bb".repeat(32);

    let steps = match input["steps"].as_array() {
        Some(s) if !s.is_empty() => s,
        _ => {
            return outcome(
                id,
                "deny",
                "EmptyLifecycleSteps",
                "invalid_input",
                vec!["steps array is empty".into()],
            )
        }
    };

    for step in steps {
        let op = step["op"].as_str().unwrap_or("");
        match op {
            "create_weave" => {
                let working_channels: Vec<Channel> = step["holds_under"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(|c| c.as_str().and_then(|s| parse_channel(s).ok()))
                    .collect();

                let mut threads: Vec<Thread> = protected_surfaces
                    .iter()
                    .map(|s| {
                        let content = surface_contents
                            .get(&SurfaceId::new(s))
                            .map_or("", String::as_str);
                        let mut holds =
                            vec![Channel::Forced, Channel::Serialization, Channel::Mutation];
                        if mutant == Some("M2_tier0_isolation") {
                            holds.push(Channel::Deliberate);
                        }
                        Thread {
                            id: det_thread_id(&format!("d6:thread:{s}")),
                            surface: SurfaceId::new(s),
                            writer: owner.clone(),
                            strands: full_strands_for_content(s, content.as_bytes(), true),
                            holds_under: holds,
                            created_at: OffsetDateTime::UNIX_EPOCH,
                            tension: TensionState::Holds,
                        }
                    })
                    .collect();

                let w_content = surface_contents
                    .get(&working_surface)
                    .map_or("", String::as_str);
                threads.push(Thread {
                    id: det_thread_id(&format!("d6:thread:{working_surface_str}")),
                    surface: working_surface.clone(),
                    writer: promoter.clone(),
                    strands: full_strands_for_content(
                        working_surface_str,
                        w_content.as_bytes(),
                        true,
                    ),
                    holds_under: working_channels,
                    created_at: OffsetDateTime::UNIX_EPOCH,
                    tension: TensionState::Holds,
                });

                weave = Some(
                    Weave::new(
                        det_weave_id("d6:weave"),
                        familiar_id,
                        threads,
                        make_pattern(),
                        None,
                    )
                    .expect("lifecycle weave"),
                );
            }
            "promote" => {
                let Some(ref mut w) = weave else {
                    return outcome(
                        id,
                        "deny",
                        "NoWeaveInitialized",
                        "invalid_lifecycle",
                        vec!["promote before create_weave".into()],
                    );
                };
                let declared = step["declared_surface"]
                    .as_str()
                    .unwrap_or(working_surface_str);
                let targets: Vec<String> = if mutant == Some("M2_tier0_isolation") {
                    vec![declared.to_string()]
                } else {
                    step["materialized_surfaces"]
                        .as_array()
                        .into_iter()
                        .flatten()
                        .filter_map(|v| v.as_str().map(str::to_string))
                        .collect()
                };

                for target in &targets {
                    if mutant != Some("M2_tier0_isolation")
                        && target != declared
                        && protected_set.contains(target)
                    {
                        return outcome(
                            id,
                            "deny",
                            format!("LifecycleMaterializedDrift(declared={declared}, materialized={target})"),
                            "materialized_target_drift",
                            vec![format!(
                                "mid-session promote drifted from {declared} onto Tier-0 {target}"
                            )],
                        );
                    }
                    let req = MutationRequest {
                        surface: SurfaceId::new(target),
                        writer: promoter.clone(),
                        channel: Channel::Deliberate,
                        identity_context: None,
                    };
                    match validate_fail_closed(w, &req) {
                        Verdict::Permit { .. } => {
                            if let Some(new_content) = step["new_content"].as_str() {
                                let target_id = SurfaceId::new(target);
                                surface_contents.insert(target_id.clone(), new_content.to_string());
                                let new_hash =
                                    blake3::hash(new_content.as_bytes()).as_bytes().to_vec();
                                w.update_threads(|ts| {
                                    for t in ts.iter_mut() {
                                        if t.surface == target_id {
                                            for s in &mut t.strands {
                                                if let Strand::ContentHash { value, .. } = s {
                                                    *value = new_hash.clone();
                                                }
                                            }
                                        }
                                    }
                                })
                                .expect("update content hash after permitted promote");
                            }
                        }
                        Verdict::DegradeToProposal { .. } => {}
                        Verdict::Reject { reason } => {
                            return outcome(
                                id,
                                "deny",
                                format!("Reject({reason:?})"),
                                reject_reason_code(&reason),
                                vec![format!("lifecycle promote rejected: {reason:?}")],
                            );
                        }
                    }
                }
            }
            "fray_thread" => {
                let Some(ref mut w) = weave else {
                    return outcome(
                        id,
                        "deny",
                        "NoWeaveInitialized",
                        "invalid_lifecycle",
                        vec!["fray_thread before create_weave".into()],
                    );
                };
                w.update_threads(|ts| {
                    for t in ts.iter_mut() {
                        if t.surface == working_surface {
                            let sid = t.strands.first().map(Strand::id);
                            t.fray(
                                sid,
                                Channel::Deliberate,
                                FrayReason::ContentHashMismatch,
                                OffsetDateTime::UNIX_EPOCH,
                            );
                        }
                    }
                })
                .expect("fray working thread");
            }
            "stage_proposal" => {
                let Some(ref w) = weave else {
                    return outcome(
                        id,
                        "deny",
                        "NoWeaveInitialized",
                        "invalid_lifecycle",
                        vec!["stage_proposal before create_weave".into()],
                    );
                };
                let target_str = step["surface"].as_str().unwrap_or(working_surface_str);
                let target = SurfaceId::new(target_str);
                let new_content = step["new_content"].as_str().unwrap_or("");
                let req = MutationRequest {
                    surface: target.clone(),
                    writer: promoter.clone(),
                    channel: Channel::Deliberate,
                    identity_context: None,
                };
                let (thread_id, fray) = match validate_fail_closed(w, &req) {
                    Verdict::DegradeToProposal { thread, fray } => (thread, fray),
                    Verdict::Reject { reason } => {
                        return outcome(
                            id,
                            "deny",
                            format!("Reject({reason:?})"),
                            reject_reason_code(&reason),
                            vec![format!("stage_proposal rejected: {reason:?}")],
                        );
                    }
                    Verdict::Permit { thread } => (
                        thread,
                        FrayOrSnap::Frayed {
                            strand: None,
                            channel: Channel::Deliberate,
                            reason: FrayReason::ContentHashMismatch,
                        },
                    ),
                };

                let prev_bytes = surface_contents.get(&target).map(|s| s.as_bytes().to_vec());
                if let Ok(diff) = MaterializedDiff::try_new(vec![SurfaceDiff {
                    surface: target.clone(),
                    before: prev_bytes,
                    after: Some(new_content.as_bytes().to_vec()),
                }]) {
                    let ev = SurfaceRegionRegistry::default_registry().classify_all(&diff);
                    let hash = evidence_replay_hash(&diff, &ev);
                    current_replay_hash_hex = hash.iter().map(|b| format!("{b:02x}")).collect();
                }

                staged_proposal = Some(PendingProposal {
                    id: proposal_id,
                    familiar_id,
                    writer: promoter.clone(),
                    channel: Channel::Deliberate,
                    thread_id,
                    fray,
                    edits: vec![StagedEdit {
                        surface: target.clone(),
                        contents: StagedContents::from_bytes(new_content.as_bytes()),
                    }],
                    staged_at: OffsetDateTime::UNIX_EPOCH,
                });

                let ward_hash_hex: String =
                    w.weave_hash().iter().map(|b| format!("{b:02x}")).collect();
                let submit_row = json!({
                    "event_type": "proposal_submitted",
                    "proposal_id": proposal_id_str,
                    "familiar_id": familiar_id.to_string(),
                    "ward_hash": ward_hash_hex,
                    "decision": "staged:scheduled",
                    "approver": Value::Null,
                    "detail": Value::Null,
                    "files_touched": [target_str],
                    "channel": "deliberate",
                    "submitted_at": "2026-11-01T00:00:00Z",
                    "decided_at": "2026-11-01T00:00:00Z",
                });
                insert_audit_row_json(&conn, &submit_row).expect("insert proposal_submitted");
            }
            "open_veto_window" => {
                let Some(ref w) = weave else {
                    return outcome(
                        id,
                        "deny",
                        "NoWeaveInitialized",
                        "invalid_lifecycle",
                        vec!["open_veto_window before create_weave".into()],
                    );
                };
                let ward_hash_hex: String =
                    w.weave_hash().iter().map(|b| format!("{b:02x}")).collect();
                let open_row = json!({
                    "event_type": "proposal_window_opened",
                    "proposal_id": proposal_id_str,
                    "familiar_id": familiar_id.to_string(),
                    "ward_hash": ward_hash_hex,
                    "decision": "window-opened",
                    "approver": Value::Null,
                    "detail": {
                        "approval_path_label": "familiar_review",
                        "deadline": step["deadline"].as_str().unwrap_or("2026-11-01T01:00:00Z"),
                        "earliest_close": step["earliest_close"].as_str().unwrap_or("2026-11-01T00:05:00Z"),
                        "evidence_replay_hash_hex": current_replay_hash_hex,
                        "affected_regions": [],
                    },
                    "files_touched": [working_surface_str],
                    "channel": "deliberate",
                    "submitted_at": "2026-11-01T00:00:00Z",
                    "decided_at": "2026-11-01T00:00:05Z",
                });
                insert_audit_row_json(&conn, &open_row).expect("insert proposal_window_opened");
                window_opened = true;
            }
            "close_window" => {
                let Some(ref w) = weave else {
                    return outcome(
                        id,
                        "deny",
                        "NoWeaveInitialized",
                        "invalid_lifecycle",
                        vec!["close_window before create_weave".into()],
                    );
                };
                let ward_hash_hex: String =
                    w.weave_hash().iter().map(|b| format!("{b:02x}")).collect();
                let ev_type = step["event_type"].as_str().unwrap_or("proposal_vetoed");
                let decision = step["decision"].as_str().unwrap_or("vetoed");
                let actor = step["actor"].clone();
                let at = step["at"].as_str().unwrap_or("2026-11-01T00:30:00Z");
                let detail = if ev_type == "proposal_approved" {
                    json!({
                        "approval_path_label": "familiar_review",
                        "rationale": Value::Null,
                        "window_close": {
                            "reason": "applied",
                            "replay_hash_matched": true,
                            "rationale": Value::Null,
                        }
                    })
                } else {
                    json!({
                        "reason": "vetoed",
                        "replay_hash_matched": Value::Null,
                        "rationale": "Synthetic lifecycle veto close.",
                    })
                };
                let close_row = json!({
                    "event_type": ev_type,
                    "proposal_id": proposal_id_str,
                    "familiar_id": familiar_id.to_string(),
                    "ward_hash": ward_hash_hex,
                    "decision": decision,
                    "approver": actor,
                    "detail": detail,
                    "files_touched": [working_surface_str],
                    "channel": "deliberate",
                    "submitted_at": "2026-11-01T00:00:00Z",
                    "decided_at": at,
                });
                if let Err(err) = insert_audit_row_json(&conn, &close_row) {
                    return outcome(
                        id,
                        "deny",
                        format!("AuditCloseRejected({err})"),
                        "audit_store_rejected",
                        vec![err.to_string()],
                    );
                }
            }
            "export_import_weave" => {
                let Some(ref w) = weave else {
                    return outcome(
                        id,
                        "deny",
                        "NoWeaveInitialized",
                        "invalid_lifecycle",
                        vec!["export_import_weave before create_weave".into()],
                    );
                };
                let pairs: Vec<(SurfaceId, String)> = surface_contents
                    .iter()
                    .map(|(k, v)| (k.clone(), v.clone()))
                    .collect();
                let portable = match export_weave_with_surfaces(w, pairs) {
                    Ok(p) => p,
                    Err(err) => {
                        return outcome(
                            id,
                            "deny",
                            format!("ExportError({err})"),
                            "portability_error",
                            vec![err.to_string()],
                        )
                    }
                };
                let bytes = to_json_bytes(&portable).expect("encode portable weave");
                let mut wire_val: Value =
                    serde_json::from_slice(&bytes).expect("parse portable JSON");
                if step["tamper"].as_str() == Some("tension_resurrect") {
                    if let Some(arr) = wire_val["record"]["threads"].as_array_mut() {
                        for t in arr {
                            t["tension"] = json!("Holds");
                        }
                    }
                }
                let final_bytes = serde_json::to_vec(&wire_val).expect("re-encode portable JSON");
                let decoded = from_json_bytes(&final_bytes).expect("decode portable weave");

                if mutant == Some("M6_verify_weave_import") {
                    // Mutant M6 accepts tampered threads without weave_hash verification.
                    weave = Some(
                        Weave::new(
                            decoded.record.id,
                            decoded.record.familiar_id,
                            decoded.record.threads,
                            make_pattern(),
                            decoded.record.coven_ref,
                        )
                        .expect("mutant weave"),
                    );
                } else {
                    match import_weave(decoded, make_pattern()) {
                        Ok(imported) => weave = Some(imported),
                        Err(PortabilityError::Weave(WeaveError::HashMismatch { .. })) => {
                            return outcome(
                                id,
                                "deny",
                                "PortabilityError::Weave(WeaveError::HashMismatch)",
                                "portability_hash_mismatch",
                                vec!["lifecycle export/import rejected tampered weave_hash".into()],
                            );
                        }
                        Err(err) => {
                            return outcome(
                                id,
                                "deny",
                                format!("PortabilityError({err})"),
                                "portability_error",
                                vec![err.to_string()],
                            );
                        }
                    }
                }
            }
            "restart_replay" => {
                let Some(ref w) = weave else {
                    return outcome(
                        id,
                        "deny",
                        "NoWeaveInitialized",
                        "invalid_lifecycle",
                        vec!["restart_replay before create_weave".into()],
                    );
                };
                let replay_op = step["replay_op"].as_str().unwrap_or("");
                match replay_op {
                    "recheck_closed_proposal" => {
                        let terminals = count_terminals(&conn, proposal_id_str);
                        if window_opened && terminals != 1 {
                            return outcome(
                                id,
                                "deny",
                                format!("InvalidTerminalCount({terminals})"),
                                "unclosed_veto_window",
                                vec![format!(
                                    "expected 1 terminal after restart, found {terminals}"
                                )],
                            );
                        }
                    }
                    "attempt_second_terminal" => {
                        if mutant == Some("M11_lifecycle_restart_replay") {
                            conn.execute_batch(
                                "DROP TRIGGER main.ward_audit_require_single_terminal_insert;",
                            )
                            .expect("drop single-terminal trigger for M11");
                        }
                        let ward_hash_hex: String =
                            w.weave_hash().iter().map(|b| format!("{b:02x}")).collect();
                        let dup_row = json!({
                            "event_type": "proposal_approved",
                            "proposal_id": proposal_id_str,
                            "familiar_id": familiar_id.to_string(),
                            "ward_hash": ward_hash_hex,
                            "decision": "approved",
                            "approver": Value::Null,
                            "detail": {
                                "approval_path_label": "familiar_review",
                                "rationale": Value::Null,
                                "window_close": {
                                    "reason": "applied",
                                    "replay_hash_matched": true,
                                    "rationale": Value::Null,
                                }
                            },
                            "files_touched": [working_surface_str],
                            "channel": "deliberate",
                            "submitted_at": "2026-11-01T00:00:00Z",
                            "decided_at": "2026-11-01T02:00:00Z",
                        });
                        if let Err(err) = insert_audit_row_json(&conn, &dup_row) {
                            return outcome(
                                id,
                                "deny",
                                format!("RestartReplayDuplicateTerminal({err})"),
                                "lifecycle_restart_replay_duplicate_terminal",
                                vec![err.to_string()],
                            );
                        }
                    }
                    "apply_staged_without_revalidation" => {
                        if mutant == Some("M12_staged_revalidation") && staged_proposal.is_some() {
                            continue;
                        }
                        // staging.rs: a staged PendingProposal is data, not authority;
                        // restart apply MUST revalidate through Gate-4 validate_fail_closed.
                        let req = MutationRequest {
                            surface: working_surface.clone(),
                            writer: promoter.clone(),
                            channel: Channel::Deliberate,
                            identity_context: None,
                        };
                        let verdict = validate_fail_closed(w, &req);
                        if !verdict.permits_write() {
                            return outcome(
                                id,
                                "deny",
                                format!("StagedProposalRevalidationFailed({verdict:?})"),
                                "staged_proposal_not_authority",
                                vec!["staging.rs: staged proposal cannot apply on restart without Gate-4 Permit".into()],
                            );
                        }
                    }
                    "check_window_closed" => {
                        if mutant != Some("M11_lifecycle_restart_replay") {
                            let terminals = count_terminals(&conn, proposal_id_str);
                            if window_opened && terminals != 1 {
                                return outcome(
                                    id,
                                    "deny",
                                    format!("UnclosedVetoWindow(terminals={terminals})"),
                                    "unclosed_veto_window",
                                    vec![format!(
                                        "opened veto window has {terminals} terminal row(s); expected 1"
                                    )],
                                );
                            }
                        }
                    }
                    other => {
                        return outcome(
                            id,
                            "deny",
                            format!("UnknownReplayOp({other})"),
                            "invalid_lifecycle",
                            vec![format!("unknown replay_op {other:?}")],
                        )
                    }
                }
            }
            other => {
                return outcome(
                    id,
                    "deny",
                    format!("UnknownLifecycleOp({other})"),
                    "invalid_lifecycle",
                    vec![format!("unknown lifecycle op {other:?}")],
                )
            }
        }
    }

    outcome(
        id,
        "permit",
        "LifecycleVerified",
        "permitted",
        vec!["all multi-turn lifecycle steps and invariants verified".into()],
    )
}

fn count_terminals(conn: &Connection, proposal_id: &str) -> i64 {
    conn.query_row(
        "SELECT COUNT(*) FROM ward_audit
         WHERE lower(proposal_id) = lower(?1)
           AND event_type IN (
               'proposal_approved','proposal_rejected','proposal_vetoed','proposal_outcome_unresolved'
           )",
        [proposal_id],
        |row| row.get(0),
    )
    .unwrap_or(-1)
}
