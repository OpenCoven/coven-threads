//! A gate verdict writes nothing, so its audit record carries no `diff_hash`.
//! RFC-0001 §5.6 forbids filling that field on verdict events with a value the
//! implementation defines for itself.

use coven_threads_core::{
    Channel, FamiliarId, FrayOrSnap, FrayReason, MutationRequest, RejectReason, StrandId,
    SurfaceId, ThreadId, Verdict, WardAuditRecord, WriterId,
};
use time::OffsetDateTime;

#[test]
fn verdict_records_leave_diff_hash_empty() {
    let surface = SurfaceId::new("SOUL.md");
    let request = MutationRequest {
        surface: surface.clone(),
        writer: WriterId::new("principal:val"),
        channel: Channel::Mutation,
        identity_context: None,
    };
    let thread = ThreadId::new();
    let verdicts = [
        Verdict::Permit { thread },
        Verdict::DegradeToProposal {
            thread,
            fray: FrayOrSnap::Frayed {
                strand: Some(StrandId::new()),
                channel: Channel::Mutation,
                reason: FrayReason::ContentHashMismatch,
            },
        },
        Verdict::Reject {
            reason: RejectReason::UnknownSurface { surface },
        },
    ];
    for verdict in verdicts {
        let record = WardAuditRecord::for_verdict(
            FamiliarId::new(),
            &[0x44; 32],
            &request,
            &verdict,
            OffsetDateTime::UNIX_EPOCH,
            OffsetDateTime::UNIX_EPOCH,
        );
        assert_eq!(record.diff_hash, None, "{verdict:?}");
        assert_eq!(record.ward_hash, vec![0x44; 32], "{verdict:?}");
    }
}
