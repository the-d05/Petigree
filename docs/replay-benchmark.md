# Correction history and offline replay

This complements the [HTTP longevity study](longevity.md). The [benchmark](../scripts/replay-benchmark.mjs) runs the [client review](../src/lib/client/outbox.ts), [feeding reducers](../src/lib/domain/feeding.ts) and [SQLite store](../src/lib/server/store.ts) directly. The single-write run used [14eb4b3](https://github.com/the-d05/Petigree/commit/14eb4b3c38c434ff45fae6623e9261042f56fc7d). The batched run used the store revision introducing this report. Both used Linux, Node 24.24.0 and temporary storage on tmpfs. Each row is one observation on a shared host. Durable storage latency on the intended host remains unknown.

## Reproduction

After installing the locked dependencies with `npm ci --strict-peer-deps --engine-strict`, run `node scripts/replay-benchmark.mjs 7 single` and `node scripts/replay-benchmark.mjs 7 batch` separately. To reproduce the original single-write baseline, copy the script into a clean checkout of 14eb4b3. On the new revision, single mode uses the new store with one entry per transaction. Each successful row prints as JSON. The first argument selects one to seven days of writes, defaulting to one for a shorter diagnostic. Review always covers the full week. No server, credentials or household files are required. Temporary databases are removed on exit through the script's cleanup handler.

Each day before January 1, 2026 has six servings and four closures. The client reverses one lunch closure and records a corrected amount of three quarters instead of one. This gives twelve events per day and one reversal per correction. The fixture uses the domain reducers on independent closed days with unique IDs and global event revisions. Bulk loading, setup and the two competing writes are outside the timers.

The offline client queues a reversal of the previous day's treat followed by seven days of entries. A second client reverses that treat first and records a replacement. Review must flag only the competing reversal. Discarding it must preserve all 84 remaining requests, including their IDs, order, timestamps and contents, changing only their expected revisions.

## Single writes

| Years | Prior events | Corrections | SQLite bytes before replay | Initial review ms | Review after discard ms | 84 writes ms | Retry ms |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 4,380 | 365 | 10,571,776 | 135.5 | 127.4 | 4,755.1 | 20.5 |
| 5 | 21,912 | 1,826 | 52,883,456 | 1,102.7 | 1,016.4 | 23,298.4 | 105.9 |
| 10 | 43,836 | 3,653 | 105,820,160 | 2,075.7 | 2,158.9 | 50,997.2 | 254.3 |

The first run sent each entry through its own `Store.mutate` transaction. Retry times measure resubmission of the last request after closing and reopening the database, excluding the reopen. Assertions require an unchanged revision, the exact 84 event IDs in order, a delta that reconstructs the full reopened ledger and a passing [event log and record verification](../scripts/verify-ledger.mjs).

## Intermediate measurement with batching alone

A fresh database per time span used the same fixture, conflict and review. Each run wrote groups of 24, 24, 24 and 12 through `Store.mutateBatch` with a cursor. The restart retry sent the last 12 entries together using the original cursor, simulating loss of the entire acknowledgment. The same integrity assertions passed for each run.

| Years | Initial review ms | Review after discard ms | 84 writes ms | Retry ms | Delta bytes | Snapshot bytes |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 131.4 | 104.7 | 431.3 | 21.9 | 79,932 | 5,194,028 |
| 5 | 976.5 | 896.2 | 2,741.4 | 107.9 | 80,018 | 25,603,049 |
| 10 | 2,126.1 | 2,108.1 | 4,723.0 | 332.5 | 80,018 | 51,131,720 |

The ten-year run took 4.72 seconds for the 84 writes compared with 51.00 seconds for individual transactions. The [store](../src/lib/server/store.ts) still reads and serializes the whole ledger once per successful group. Reducing the number of groups directly reduces the number of rewrites. Delta and snapshot payload lengths were identical across the two modes. Delta bytes measure one JSON catch-up from the review base after all commits. Actual network traffic includes separate responses, headers and requests.

## Indexed review and grouped persistence

The final run reused a private working ledger per group and per review. The [reducer](../src/lib/domain/feeding.ts) indexes already used IDs, open servings and the latest time by category. The [equivalence check](../src/lib/domain/feeding.test.ts) covers failed compound changes, reversals, numeric IDs, dry replacement and immutable inputs. The same 85-row review, 84 accepted entries, four transactions, 12-entry restart retry and event replay assertions passed. Payload sizes were unchanged.

| Years | Initial review ms | After discard ms | 84 writes ms | Restart retry ms |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 36.7 | 25.4 | 332.8 | 25.2 |
| 5 | 173.2 | 130.8 | 1,285.0 | 129.6 |
| 10 | 468.1 | 472.0 | 2,972.5 | 389.3 |

At ten years the restart retry confirms 12 entries in one transaction. The original retry measured only one entry. These times are not directly comparable. The current batch command reproduces the indexed implementation. The earlier batching-only result came from an intermediate working tree.

## Open limits

At ten years, review alone still takes almost half a second before rendering. The test excludes IndexedDB, UI work, per-response projection of the remaining queue, network time, physical disk performance and concurrent arrivals during the drain. The restart is a clean close and reopen in the same process. Browser responsiveness with a populated offline copy and interruption during a batch still require separate evidence. These timings alone cannot establish household acceptance.
