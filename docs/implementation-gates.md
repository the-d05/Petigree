# Release gates

**Artwork on hold.** Leave sprite and image design until last and wait for the owner’s reference photos. See the [owner decision](product-baseline.md).

The [controlling baseline](product-baseline.md) and [criteria](acceptance.csv) govern scope. Each gate needs separate evidence. A passing workflow, a high count of tested criteria or a working installation alone cannot authorize live use. Use the [latest commit's jobs](https://github.com/the-d05/Petigree/actions/workflows/ci.yml?query=branch%3Adevelopment%2Fdomain-foundation) and the [release record](release-candidate.md) together.

| Gate | Required evidence | Current evidence and remaining work |
| --- | --- | --- |
| Functional correctness | Every mandatory workflow, including corrections, nutrition uncertainty and offline restart, produces the expected records and visible result. | [Matrix](acceptance.csv) and [household flows](household-sync.md). Verify the current SHA, spoken controls F03.07 and actual standalone launch A05.04. |
| Longevity | One, five and ten years of representative household use remain usable with concurrent clients and offline queues. Preserve event identity and quantity accounting. | [Service measurements](longevity.md) and [correction and queue replay](replay-benchmark.md). [Browser and archive measurements](plan-archive.md) include cold loads and offline recovery. [Document measurements](plan-archive.md#documents-at-the-storage-limit) cover the 50 MiB allowance. Real storage, network and device limits remain open. |
| Resilience | Failed transactions, session denial, stale clients, interruption, migration and restore preserve unrelated work and enforce device trust. | [Storage drills](storage-recovery.md), [selective replay](household-sync.md) and [scheduled verification](scheduled-backups.md). Physical power loss, storage eviction, restore with devices cut off and operational alerts need authorized staging. |
| Maintainability | Independently testable domain calculations, transport, persistence and controls. A clean checkout produces a repeatable runtime with recovery instructions. | [Packaging](runtime-package.md), [queue driver](../src/lib/client/replay.ts), [startup requests](../src/lib/client/household-load.ts), [connection lifecycle](../src/lib/client/connection.ts) and [recap](../src/lib/components/FeedingRecap.svelte). Care now uses a separate [controller](../src/lib/client/care-journal.svelte.ts) and [tab](../src/lib/components/CareTab.svelte). Settings still share route state. |
| Visual quality | Every surface meets the [visual standard](visual-standard.md) with clear state labels, consistent art, reduced motion, usable touch and keyboard interaction. | [Review method](visual-review.md) covers three engines and sizes. Verify tablet usability and assistive speech independently of the artwork hold. |

[Backlog and external decisions](completion-backlog.md) · [Continuation prompt](continue.md) · [Historical evidence](qualification.md)
