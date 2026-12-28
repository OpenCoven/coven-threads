# Castle writer assessment, December 16, 2026

**Criterion 3 remains open.** [Val’s decision](https://github.com/OpenCoven/coven-threads/issues/13#issuecomment-7276211955) includes Castle synchronization because peer bytes can reach an owner-selected folder. The daemon controls where synchronization may run. Host filters content and performs the filesystem operations. Threads supplies no additional verdict on this path. This engineering checkpoint supplements the [previous census](2026-12-12-post-landing-tuple-addendum.md). It grants no acceptance.

## Observed sources

| Source | Commit | Tree |
| --- | --- | --- |
| Threads main | `bc4260afdf06d6fbeda283282eb70a0c5bbb8ca0` | `2704ead981671eb0e46fa3a77c70d585a1151d84` |
| Coven main | `37ba1e7e90afc94956affb09ff7053389ac8fadc` | `070d80c1b4147e946bef829c59f41529a0da3ac8` |
| Host main and Coven pin | `ce25a672f825099050985a05f815333c55c93cdf` | `d86f7e9eedb2537998e0ac368ead77381e9efbe4` |
| Local Windows candidate for [#2038](https://github.com/OpenCoven/coven/pull/2038) | `df964fd1c1ae6a3f6bb847820c9d6a0eb5d98e06` | `c3b5582b15fbf26ae90ab298e934579ea9b5d2d1` |
| Local Host candidate for [#42](https://github.com/OpenCoven/coven-host/pull/42) | `0e84c6e5b21954ae019b345da108bdbe020874a9` | `0d22f2536acf39db61e1256e64dbe95593c27127` |
| Dependent Coven candidate for [#1901](https://github.com/OpenCoven/coven/issues/1901) | `8c3a9bdaf3c6852825d76a2d1a2708fd024086bb` | `e768d91d8c1d42185f55458366aec4e4910270aa` |

The dependent source needs the Host candidate. Its committed lock still selects Host main. The rehearsal used a temporary Cargo patch with a separate lock, verified with Cargo metadata and the inverse dependency tree. Coven main selects Threads `5a4f2321419b079ce97f822b7ed3bf97d7b25017`. The [required Threads compatibility manifest](../../e2e/compatibility.toml) independently selects Coven `f2cba7883c60269a986da37e01cbe8a2b6dda577` with committed Threads `9484d5b65e1fbac695c293858e10635521fe819f`. Neither pin establishes delivery of the Castle candidates.

## Reproduction and limits

A synthetic legacy peer on macOS published `files/deep/soul.md` with two ordinary siblings. The main daemon wrote the missing protected file. With existing local bytes it reported a conflict after writing both siblings. The earlier draft combination preserved the tree but omitted a typed code. The Host change rejects the whole invalid inventory before applying sibling changes and returns `host_protected_path`. A protected deletion record is also invalid. Local scans omit protected components at any depth and continue to publish ordinary neighbors.

The intermediate build on Coven `7c3bfaa7fb558247e456fef3be589a9f8af44fdc` with a working-tree Host correction refused all twelve combinations of three names, presence or absence, and live or deleted peer entries on macOS and Linux. Each result kept the target tree unchanged. The local outgoing check covered 45 protected files across 15 depths. On macOS a watch refused queued content after a workspace was added and resumed after its removal. Local, remote and merged resolution of an ordinary conflict preserved the protected neighbor. These observations apply to the intermediate build only.

Direct resolution still returned generic `host_sync_failed` on that build. The dependent candidate preserves Host’s typed error. Its macOS and Linux CLIs each returned the protected code in all nine combinations of the three names and three resolution choices. Default and named initialization, roots, aliases, rebind, later overlap and invalid roster checks passed in 26 macOS and 24 Linux cases. The two additional macOS cases exercised case aliases. On both systems the integrated suite passed all twelve incoming cases, the 45-file outgoing check, renames across the filter, three conflict choices, scheduled refusal and resumed sync. Restoring the same synthetic peer from a stopped, valid snapshot allowed a queued ordinary update after a mixed inventory had been refused. The first additional macOS recovery run timed out on daemon startup. The retry passed. These were source-built binaries.

The first focused Rust test for resolution missed named Castle initialization and received HTTP 404. Test-only follow-up `3791b8f2fda20f69dd9cd58d36fa3c8d1c4ee2fe` initializes both routes before asserting HTTP 409. Linux passed all eleven focused tests after this correction. The [Host candidate workflow](https://github.com/OpenCoven/coven-host/actions/runs/49954374463) passed 37 Rust tests on Linux and 39 each on macOS and Windows. Hosted Host results do not qualify Windows daemon behavior.

## Dispatch and file classification

Run the [census script](../../scripts/castle-census.py) at each full commit using the [requalification instructions](../testing/requalification-runbook.md#castle-writer-rehearsal). Review the [machine-readable writer inventory](2026-12-16-castle-writers.json) against the candidate sources. Each entry identifies the owner, enforcement location, regression and residual proof. Source line numbers refer to the dependent Coven and Host candidates above.

| Coven | Dispatch headers plus default | CLI source files | Ward or Threads matches | Audit insert lines in API scope / whole source |
| --- | --- | --- | --- | --- |
| `225d1260` | 89 + 1 | 391 | 34 | 14 / 33 |
| `37ba1e7e` | 92 + 1 | 455 | 36 | 14 / 35 |
| `df964fd1` and `8c3a9bda` | 92 + 1 | 455 | 37 | 14 / 35 |

Coven main advanced during the rehearsal to `904ab0eac782839041b8399033ad2893e16d6f09` in [#2143](https://github.com/OpenCoven/coven/pull/2143). This adds scoped-read conformance coverage. The CLI source count rose to 458, while the 92 dispatch headers plus fallback, 36 authority matches, 14 API and 35 whole-source audit insert lines stayed constant. The Castle routing, implementation and pins did not change.

From the earlier census, 79 common arms including the fallback stayed unchanged and 11 changed. The additions read AFS receipts, restore quarantined proposals and launch dispatched sessions. The restore path is a separate criterion 4 concern. Changed read paths cover health, proposal detail, capability detail, two call reports and session attribution. The other changes affect restricted session handling, action dispatch, adopted launch and input, and external session registration. Review these implementations at the selected producer even though none adds a Castle route.

The unchanged `/host/*` arm requires owner-local IPC before worker lookup. Of seven Castle text matches, main and the CLI dispatch commands, the daemon owns worker lifetime, health advertises capability, the API checks authority and host_sync handles configuration and execution. The automation conformance match is a URL fixture. The additional Ward match in the candidate comes from borrowing a Windows identity reader. It does not introduce a Ward decision. Counts include tests and are leads for source review. An audit insert count cannot enumerate filesystem writers.

## Remaining decisions

[Windows #2003](https://github.com/OpenCoven/coven/issues/2003) needs native evidence for alias equivalence, canonicalization, identity failures, separate roots and daemon-home protection. A green compilation or skipped test cannot establish these results. Compare the original and fixed daemon on the same real alias. Keep unavailable mounts and shares untested. Repeat the full matrix after authorized Host delivery and pin promotion with no overrides. Preserve the first failure and separately report hosted checks, merges and delivered behavior.

Before common-producer replay, refresh [#91](https://github.com/OpenCoven/coven-threads/issues/91), the source restrictions on #110 and #111, the actual daemon and validator pins, the Cave dispatch and the criterion 4 settlement and restoration evidence. Val selects the producer and owns [#13](https://github.com/OpenCoven/coven-threads/issues/13) and subsequent [#14](https://github.com/OpenCoven/coven-threads/issues/14). This record starts no reliability window.
