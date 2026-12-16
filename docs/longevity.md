# Synthetic household longevity

Measured on Linux with Node 24.24.0 using the production service and a loopback HTTP client. Compare [7c00db4](https://github.com/the-d05/Petigree/commit/7c00db4f781a2c4ff6a6ff0441da883a32f65a63) with the application revision introducing this report. [Raw observations](longevity-results.json) include first calls and medians. Times are illustrative single-host observations, with other validation processes sharing the host. No hardware sizing or household acceptance is inferred.

## Reproduction

From a clean checkout, install using `npm ci --strict-peer-deps --engine-strict`, run `npm run build`, then `node scripts/longevity.mjs`. Copy the same benchmark script to a clean checkout of the baseline for comparison. The runner uses temporary storage, fresh credentials, separate service processes and loopback ports 32901, 32905 and 32910. Linux /proc supplies peak resident memory. It removes only its temporary fixtures.

Each time span ends before January 1, 2026. Each day has three wet servings, dry food, two treat entries and four recorded closures, with occasional partial consumption. Each week adds one care observation. A month has one attested date. Day-local domain reducers generate valid closed records with globally unique IDs. Bulk insertion into schema 1 avoids timing fixture generation. Concurrent writes go through the real API. Archived plan accumulation, attachments, client rendering, TLS overhead and physical storage constraints are outside this experiment.

| Years | Events | SQLite MiB | Startup ms | Peak server MiB | History ms | First plan ms | Two writes ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 3,650 | 7.89 | 128 to 294 | 1,717 to 115 | 2,837 to 49 | 2,212 to 41 | 105 to 69 |
| 5 | 18,260 | 39.65 | 213 to 239 | 2,171 to 283 | timeout to 149 | skipped to 307 | 821 to 256 |
| 10 | 36,530 | 79.59 | 650 to 387 | 2,261 to 372 | timeout to 398 | skipped to 460 | 1,296 to 735 |

Startup includes the first health read. SQLite bytes are measured before server startup and exclude transient WAL, backup files and subsequent writes. Both sessions write at the same revision. Exactly one must succeed and the other must return HTTP 409. Each baseline timeout reached the 12 second client deadline, so the corresponding plan calls were skipped. Peak memory spans the executed workload up to completion or timeout. Baseline and optimized sequences differ after a timeout. The first-year startup increase warrants repeated cold-start sampling before drawing a trend.

| Years | Full GET median ms | Idle median ms | Idle bytes | One change median ms | One change bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 50 to 26 | 44.7 to 1.6 | 4,309,418 to 0 | 39.8 to 1.5 | 4,310,720 to 974 |
| 5 | 287 to 76 | 213.7 to 1.5 | 21,571,421 to 0 | 208.7 to 1.2 | 21,572,724 to 977 |
| 10 | 643 to 370 | 618 to 1.3 | 43,165,778 to 0 | 504.6 to 1.3 | 43,167,081 to 977 |

Five idle calls and three full, single-change and plan calls per run. Bytes count HTTP response bodies before proxy compression, excluding headers and separate history, plan and stream traffic. Single-change calls reuse the same pre-write cursor to measure identical catch-up. The first ten-year cursor check took 231 ms including generation lookup. The first plan took 460 ms versus a 3.1 ms median with reuse.

## Implementation and limits

The optional X-Petigree-After header carries a revision, event ID and generation. The server reads the anchor and ordered suffix within a SQLite read transaction. With a valid anchor, unchanged GET returns 204 and small updates return up to 128 events. I chose 128 as a bounded replay window. Older clients, missing or divergent anchors, resets and larger gaps receive a full snapshot. The client checks the sequence and prior serving state before publishing, reloads a full snapshot on divergence and requires acknowledgment before deleting queued work. The existing stream polls only the indexed revision. Complete-date invalidation scans changes once, checks before and after records, and reuses local-date formatting. Plan and mark caches track database changes, transaction rollback and calendar inputs.

This revision does not change the schema. Full snapshots still contain the complete event history and records. Each successful write still rebuilds the materialized JSON and the browser still stores a full trusted snapshot after changes. The ten-year database and 43 MB cold transfer justify continued work on storage layout, browser profiling, populated migration and interruption testing. Ordinary incremental sync reduces repeat traffic without eliminating these costs.

## Database verification and health probes

The [benchmark](../scripts/longevity.mjs) measures time from process launch through the first successful health response, then five more health requests before authenticating two clients. The earlier handler parsed the full ledger on every probe. The revised service checks the materialized records against the event log on database open, then checks the revision and SQLite external commit counter on each probe. A change by another connection triggers verification again. See [storage recovery](storage-recovery.md).

| Years | Startup ms, prior / revised | Median repeat probe ms, prior / revised | Service peak KiB through probes, prior / revised |
| --- | ---: | ---: | ---: |
| 1 | 224.5 / 208.3 | 34.1 / 1.8 | 80,384 / 78,328 |
| 5 | 396.9 / 690.7 | 190.4 / 1.5 | 270,224 / 169,992 |
| 10 | 380.9 / 706.6 | 220.4 / 3.9 | 542,728 / 220,884 |

[Raw runs](health-results.json) include peak RSS from Linux VmHWM, race latency, initial and incremental transfers, and planning. The earlier build used the server code from [ee76286](https://github.com/the-d05/Petigree/commit/ee762864c455622e66b52ae593440b733f889f8a) during queue development. To compare, use the same revised runner with each production build and run `node scripts/longevity.mjs` without archive mode. Each row represents one run per build on a shared host. Full startup verification costs time and memory, especially for longer histories. The ten-year cold response still carries 43,165,778 bytes. Both implementations accepted one competing write and rejected the other. Measure actual storage, network and monitoring intervals on authorized staging before setting operational targets.
