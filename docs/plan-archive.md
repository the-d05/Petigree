# Plan archive and offline browser longevity

[Raw measurements](scale-results.json) cover these runs on Linux. Synthetic measurements on Node 24.24.0. Each duration is one observation on a shared runner unless indicated. These are development measurements, with no household data or live infrastructure. Compare the [service study](longevity.md) and [correction replay](replay-benchmark.md) for different workloads.

## Archived plans

The [fixture](../scripts/household-fixture.mjs) adds a saved planning result after each feeding event. It reuses equivalent synthetic planner inputs with the same elapsed meals, servings and previous selection. IDs have production widths. This tests storage volume and access patterns. It does not reconstruct the exact dietary history of a household.

The [previous implementation](https://github.com/the-d05/Petigree/blob/5cf5cda9f00eb284008204e8cd6b11487636e1a1/src/lib/server/plan-store.ts) parsed the entire archive and replaced it when recording a new plan. The [indexed archive](../src/lib/server/plan-archive.ts) appends one row under the same transaction as input evaluation. It reads the most recent plan and the most recent feasible plan in the same zone and day. The planner algorithm, input key and previous-plan tie breaker are unchanged. Export still returns the complete ordered history. Feeding deletion includes every plan in the preview and clears all rows in the same transaction.

| Years | Plans before write | Legacy DB bytes | Indexed DB bytes | First plan ms, legacy to indexed | Peak server KiB, legacy to indexed |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 3,650 | 12,521,472 | 13,438,976 | 121.0 to 40.7 | 122,236 to 114,180 |
| 5 | 18,260 | 62,787,584 | 67,354,624 | 1,012.3 to 296.6 | 358,844 to 290,196 |
| 10 | 36,530 | 125,902,848 | 135,036,928 | 1,798.6 to 540.6 | 526,976 to 380,932 |

The ten-year archive occupied 42,407,459 bytes as a single JSON array. The new database used about 7.3% more space before startup. Each run required exactly one committed concurrent feeding change, one rejected competing change, and one new plan across three identical plan requests. These are freshly seeded database sizes excluding WAL. A migrated file may also retain free pages. The measurements exclude upgrade time and disk headroom for the conversion. [Migration and recovery](storage-recovery.md) cover the transaction boundary.

Reproduce after installing locked dependencies and building. Run `PETIGREE_ARCHIVE=1 node scripts/longevity.mjs`. For the old format, copy this study's longevity and household fixture scripts into an isolated checkout of 5cf5cda and build there. The fixture detects the storage format. Both runs use loopback and delete only their generated temporary directories.

## Trusted restart on Chromium

Run `node scripts/browser-longevity.mjs` after building and installing the pinned Chromium. The [browser runner](../scripts/browser-longevity.mjs) uses a fresh context at 800 by 1100 for each duration, with the feeding and care fixture and no bulk plan archive. Authentication and service startup precede the cold page timer. Timers include the requested UI action, readiness and two animation frames. Network loss uses the browser context's offline switch. The test requires the projected offer after reload, exactly one new server revision and the correct category on reconnect.

| Years | Cold page ms | Journal ms | Next 25 ms | Trust ms | Offline offer ms | Offline reload ms | Reconnect ms | Used JS heap after reload MiB |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 519 | 149 | 67 | 142 | 135 | 134 | 350 | 17.4 |
| 5 | 1,503 | 200 | 67 | 280 | 192 | 317 | 1,958 | 48.6 |
| 10 | 2,763 | 300 | 67 | 683 | 296 | 433 | 2,647 | 100.6 |

Chromium 141.0.7390.37. The ten-year history contains 36,530 feeding events and 521 care observations. The heap sample is neither peak memory nor total browser memory. In a preliminary run with redundant trusted-copy reads and writes, reload took 1,000 ms and reconnect took 4,915 ms. A reconnect now keeps its confirmed cursor and skips saving unchanged profile data. The failure path still reads the current trust record after checking for session denial. Times vary with runner load. These samples cannot establish a latency guarantee.

Full cold transfer, complete ledger rewrites per committed group, large documents, competing tabs on a memory-constrained tablet, device eviction and real storage failure remain limits. The fixture does not establish that a physical tablet or unprivileged container meets the household's performance expectations.

## Documents at the storage limit

The [document benchmark](../scripts/document-longevity.mjs) combines ten years of feeding, care and archived plans with ten synthetic PDF-like payloads of 5 MiB each. These deterministic byte buffers test storage and transfer only. They are not clinical records or valid rendered documents. Run `node scripts/document-longevity.mjs` after building with locked dependencies. For the earlier service, copy that runner to an isolated checkout of [196af4f](https://github.com/the-d05/Petigree/commit/196af4f0d4bb03ee253a63b5f01f34cec686cebb).

| Observation | 196af4f | Metadata reuse and streamed JSON |
| --- | ---: | ---: |
| First Journal request, ms | 384 | 355 |
| Next four requests, ms | 447, 291, 160, 115 | 4, 4, 4, 4 |
| Peak service memory through Journal, KiB | 577,532 | 201,808 |
| Full export, ms | 2,035 | 1,128 |
| Peak service memory through export, KiB | 857,420 | 564,492 |
| Export bytes | 155,658,436 | 155,658,436 |

The third request follows a new care entry. Each response must list metadata only and the export must contain exactly 36,530 plans, the expected ledger revision and every attachment byte. The service peak comes from Linux VmHWM, excluding the separate client. These single runs share hardware with other processes. An equal byte count does not imply identical timestamps or field order.

The [attachment list](../src/lib/server/attachments.ts) retains metadata only, invalidates on document writes, rollbacks and external database commits, and returns independent copies. Retention confirmation rechecks that list under the write lock. The [export](../src/lib/server/household-export.ts) captures one SQLite read snapshot for all fields, releases the database transaction before transmission and encodes the response in chunks. Version 8 fields and array order are preserved. [Tests](../src/lib/server/household-export.test.ts) exercise concurrent database changes, cache invalidation, canceled downloads, malformed stored JSON and Unicode chunk boundaries.

Cold metadata reads, document changes and individual downloads still read the shared attachment array. The export holds serialized sections in memory before transmission. Memory for concurrent large exports and real LXC limits needs staging evidence. No device or container sizing decision follows from this run.

## Serving history comparator microbenchmark

Revision 445c6b5 parses timestamps once per selected record before sorting. An isolated Node 22.16.0 local benchmark reproduced the old and new comparators using 36,530 synthetic records with timestamps Date.UTC(2015,0,1)+((i*7919)%36530)*21600000 and string IDs. Compared mixed order and input already sorted by the old comparator. Three warmups and ten measured iterations per algorithm, alternating execution order, explicit GC before each timed call, performance.now timing. Median mixed order: 223.56 ms old, 21.96 ms new. Already ordered: 17.36 ms old, 12.34 ms new. The benchmark checked output length, not full equivalence; the separate journal unit regression at 67f67fe checks ordering and date filtering. CI status and comparative memory remain unverified here. These are isolated algorithm measurements, not browser or tablet latency. Temporary decoration objects add allocation cost.
