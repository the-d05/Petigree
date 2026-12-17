# Household synchronization and Journal

## Tablet setup and offline restart

1. After the isolated HTTPS service is available, sign in with the synthetic test profile. In [Chrome on Android](https://support.google.com/chrome/answer/9658361?hl=en&co=GENIE.Platform%3DAndroid), use the installation option in the browser menu. Close the tab and launch from the new home screen icon.
2. In Settings, find **Petigree on this device**. Confirm that the current window says it is standalone. An icon that opens another browser tab fails this check. The [manifest](../static/manifest.webmanifest) requests standalone display. Android may still show the time, battery and system navigation. Later, the optional [fullscreen display mode](https://web.dev/learn/pwa/app-design) can be evaluated on the target tablet. Preventing users from leaving the app would be a separate [device management decision](https://developer.android.com/work/dpc/dedicated-devices/lock-task-mode).
3. Use **Check offline setup** to check the public launch document and asset list. **Repair app files** downloads missing files while online. The [worker](../src/service-worker.ts) accepts only its own list, omits credentials, rejects redirects, verifies success status and expected content types for the launch document and compiled assets, and requires a matching build identifier on the launch document. The check also rejects cached error pages whose keys still exist. First installation and repair apply the same checks. These are response metadata checks, not cryptographic verification of file contents. If repair fails after an upgrade, synchronize, close all Petigree windows and reopen online. Avoid clearing site storage while changes are pending.
4. Only on a trusted private tablet, use **Enable offline restart** in the launched app. [Device setup](../src/lib/components/DeviceSetup.svelte) separately checks for a readable feeding copy with the expected deadline. The displayed deadline uses the device clock. If that copy is missing, enable it again while connected. Repairing public files cannot recreate private records, renew a session or recover a deleted queue. No check guarantees that the OS will retain storage later.

## Session expiry and offline restart

The server supplies the signed-in session's remaining lifetime on authenticated profile reads and at `GET /api/session/status`. The [client](../src/lib/client/session-window.ts) counts from the start of the request and keeps the earlier deadline across checks. Enabling offline restart late in a session grants only the remaining time, up to 12 hours from sign-in. Copies created before this policy are retired on first read by the updated client. Sign in online and enable offline restart again to create a new copy. The separate pending queue survives.

While the document is open, both wall time and elapsed time constrain access. Expiry hides private views even during correction or queue review. The browser rechecks on resume, reconnection and a closed or revoked event stream. A confirmed denial clears trust and redirects to sign-in. A network failure cannot renew access. [Chromium scenarios](../scripts/session-deadline.mjs) exercise offline expiry with a queued feeding and connected revocation with an open dialog.

An offline device cannot discover a remote revocation immediately. Closed browsers rely on the device clock at restart. The access limit provides neither encryption nor guaranteed erasure. Use only a trusted, locked device. Verify OS suspension, storage eviction and standalone restart on the intended tablet.

## Gateway outages and stalled requests

The [service worker](../src/service-worker.ts) uses the public offline shell for navigation to `/` or `/offline-shell` when transport fails, the entry document stalls for five seconds, or an upstream gateway returns 502, 503 or 504. It passes through login redirects, denials and other HTTP errors. A report or login page cannot fall back to Feeding. Installation requests public assets without credentials and rejects redirects. The shell has no household records. Restart still requires an existing, unexpired trusted copy or successful authenticated reads.

The [API client](../src/lib/client/api-fetch.ts) waits up to ten seconds for headers and fifteen seconds total for ordinary JSON. Ledger responses get sixty seconds total to accommodate larger transfers. Form uploads get sixty seconds including the wait for headers. These are engineering defaults for a local network. A server can commit even when a response times out. The client keeps the pending ID, releases the replay lock and validates the acknowledgment on retry. The transport never resubmits a write itself. A private API denial or unexpected redirect takes precedence over offline fallback. Replay rechecks access after waiting for other tabs and reading local storage.

If the ledger alone fails on startup, the browser reconstructs the feeding view from its trusted copy and pending entries. A failed refresh of an open view preserves the newer in-memory state. While offline, the periodic session probe runs without disabling feeding controls. A new feeding appears only after the local queue transaction commits. If the browser refuses a write, the error identifies that change as unsaved and earlier pending records remain separate.

The [plan display rule](../src/lib/domain/plan-context.ts) hides the Feeding totals and suggestions when pending changes cannot be reconciled. A successfully projected offline ledger still supports a local preview. A confirmed plan requires matching household date, zone, profile, ledger and elapsed meals.

The [Chromium gateway test](../scripts/gateway-restart.mjs) uses a disposable loopback proxy, including a partial HTML response and a withheld acknowledgment after commit. The [household scenario](../scripts/queued-reconnect.mjs) injects a failed IndexedDB insertion and an isolated ledger outage, then checks exact IDs after reconnect. Neither scenario simulates eviction of an entire browser profile. Validate timeout behavior, standalone launch and storage limits on the intended device.

## Two connected devices

A successful synchronization checks the saved plan's profile revision. A newer revision refreshes the active profile, local calendar and trusted feeding copy. Settings drafts remain separate. An outdated draft cannot replace a newer profile. Discarding the draft loads the current household settings. The server now checks the revision and writes both settings and product history within the same SQLite transaction.

The [Settings editor](../src/lib/client/settings-editor.svelte.ts) keeps a private draft across tab switches. Its form rejects incomplete energy ranges, blocks repeated submissions and retains the draft on transport failure. If confirmation is lost, compare with the latest household settings before retrying. Reloading the page clears unsaved edits.

Plan input version 7 records the algorithm version and allows continuity only from a feasible plan for the same profile revision, day, zone and algorithm. Earlier snapshots remain available for export. A settings change starts a fresh ranking, as in the browser preview. The [planner](../src/lib/domain/planner.ts) compares decimal energy limits at floating-point precision, rejects duplicate or unreliable dates in the seven-day trend and leaves the supplemental fraction unknown at zero energy. An infeasible projection explains the missed objective. Manual recording stays available without suggested portions. The Feeding view displays a recorded result only when the household date, zone, elapsed meals, profile and ledger revisions match and the client is online with no blocked or queued changes. Other results are local previews. Existing serving versions and archived plans remain unchanged.

Trusted tabs reconcile different profile and ledger revisions within the same trust period and ledger generation. They retain the newer parts and drop uncertain completeness marks until the next refresh. This does not grant trust to a new browser or extend the existing expiration.

Care, attachment and retention changes update an opaque marker inside their write transactions. History responses include this marker. When it changes, the page reads current care and attachment metadata together. The existing care list API retains its original response. A superseded correction stays visible but cannot be saved. Care data, documents and drafts stay out of the offline feeding snapshot. The marker does not convey the content of a change.

The ordinary refresh cycle runs every five seconds when connected, idle and unblocked. Active gestures, pending conflict review, failed requests and offline use can delay updates. A page showing a cached draft is not a guarantee that another device has made no changes. Final revision checks and deletion previews still run at write time.

## Journal

Feeding history shows up to 25 entries per page. Filtering uses the serving date in the household zone. The diary instead lists events on the date they happened, including reversals. Undo and redo remain global. A correction made today to yesterday's offer can therefore appear on different dates in the two views.

Care summaries include today and the preceding calendar days in the selected 7, 30, 90 or 365 day period. They count dates with entries separately from individual observations, report the first and last recorded weights and distinguish absent moisture estimates from explicit zero. These summaries use active records. They never change planning targets. Feeding reliability windows still exclude today.

## Evidence and limits

The household browser script checks unsaved edits during another client's profile and care corrections, disabled stale saves, a refreshed recorded plan, date filtering, and corrected moisture totals. Journal, outbox, synchronization and retention tests cover local dates, split revisions, session boundaries and committed changes. A full cold ledger transfer, in-memory sorting and full care metadata reload after a care change remain. Test actual tablet scrolling and spoken controls separately.

## Interrupted writes and sign-out

A server acknowledgment must have the expected history generation, event ID and canonical action or reversal fingerprint. The client compares the stored request with the submitted payload before removing it. An IndexedDB transaction updates the trusted ledger and the queue together, requesting strict durability. Selective conflict review uses the same two stores. A failure leaves the pending work available for an idempotent retry. A server commit and a browser commit remain separate operations.

The transaction advances only an existing unexpired copy without extending its deadline. The planner and Journal exclude affected serving dates from previous completeness attestations during local replay, including changes to earlier servings and reversals. A later server refresh can supply fresh marks.

Explicit sign-out requires an empty local queue. It removes device trust before requesting server revocation. If the network request fails, the interface reports that sign-out is unconfirmed and the removed copy stays removed. On browsers with Web Locks, explicit opt-in and sign-out serialize across tabs. BroadcastChannel carries only local removal and sign-out signals. Independent sessions on other devices stay signed in. A disconnected device cannot learn about remote revocation until it reconnects.

The Chromium regression in [interrupted-ack.mjs](../scripts/interrupted-ack.mjs) aborts the local transaction after the first server acknowledgment, checks both stores after rollback and offline reload, then verifies exactly one committed event per queued ID and the unchanged trust deadline. This simulates a transaction abort. Physical power loss, storage eviction, frozen tabs and device-specific browser behavior require separate evidence.

## Review and replay decisions

The Feeding indicator distinguishes synchronized, locally saved, reconnecting and review-required states. It describes feeding synchronization only. The expandable recap uses the most recent surviving offer by household time. Observations and corrections never invent a later serving. Unobserved intake stays unknown, assumed amounts are labeled and open dry balances remain separate by product version.

The independent review found three cases that the earlier tests missed.

1. A tab could send an obsolete successor after a delayed response. The [driver](../src/lib/client/replay.ts) serializes review application and bounded sends using the same browser lock, rereads the complete pending payload before each group and stops when it changes. Each group has at most 24 events. A successful server commit is followed by one strict IndexedDB transaction checking every acknowledgment and advancing the trusted copy with the queue removal. A failed local transaction keeps all entries retryable. A fresh empty queue clears the obsolete conflict. Browsers without Web Locks retain payload checks but cannot exclude an intervening write between the last read and HTTP submission.
2. Transport failure during startup could mask a second endpoint's session rejection. [Household loading](../src/lib/client/household-load.ts) prioritizes either 401 and cancels the other request. Network errors alone may still allow an unexpired trusted copy. The [browser scenario](../scripts/session-recovery.mjs) revokes the synthetic session, fails the profile transport, then delivers a real journal 401.
3. An equal revision could refer to a different restored history. A supplied POST cursor must parse and match the stored event within the write transaction before a new event is inserted. A malformed header returns 400, a fork returns 409 and an identical retry can still confirm an existing event. The client checks full snapshots and stored copies as well as deltas. A recovery warning blocks writes and ordinary discard while the histories differ. The cursor is a last-event identity check. It cannot prove the full ancestry of a database after manual manipulation.

The existing single-request API remains supported. A JSON array is atomic per group, including reversals, compound changes and the materialized ledger. Groups share the single-event rules. Review uses a private copy and caches open servings and latest times by pet and category. Failures leave later independent entries reviewable. See [measurements and limits](replay-benchmark.md).

## Queued work after signing in again

A session denial removes the trusted copy. Previously this left only the expected revision and generation with queued requests. A different server history could have the same revision, so a new login could supply the wrong starting point for automatic replay.

The [queue history check](../src/lib/client/queue-history.ts) saves the last confirmed event ID, revision and generation with each new request. An empty ledger stores its starting revision. This small local reference survives removal of the feeding copy. It never goes into the event payload. The [outbox](../src/lib/client/outbox.ts) checks every queued entry before sending the first group or applying review. Acknowledgment advances the remaining reviewed entries to the new confirmed event in the same transaction as queue removal and snapshot advancement. An older entry lacking this reference needs explicit review. A newer deletion generation permits discard of pre-deletion work only.

If the server presents a different history, leave the device storage intact. Automatic sends, ordinary discard and further feeding changes are blocked. Reconnect to the matching history to resume. Do not force an import into a restored database. A matching event ID checks one revision. It cannot authenticate the entire history. Reconstruction when the original history is lost still requires a separate recovery decision.

The [browser drill](../scripts/session-recovery.mjs) queues 25 synthetic offers, loses device trust on denial, then receives an alternate event ID at the original revision. It verifies zero writes, returns to the matching history and interrupts delivery after 24 acknowledgments. A second mismatched history on reload must leave the last entry intact. The final list of 25 event IDs must exactly match the queue in order.

## Expiry during a discard decision

A tab may wait for a replay lock, a full ledger response and an IndexedDB transaction after the user confirms a discard. [Review session checks](../src/lib/client/review-session.ts) repeat the access check at those boundaries. The [outbox](../src/lib/client/outbox.ts) checks again inside the local transaction after reading the requests and trusted copy. If the session has ended before those changes are issued, the transaction aborts. Open a fresh session and review again. Checkbox selections are temporary. Already committed changes and previously accepted server writes remain effective.

A delayed opt-in also checks for an existing, newer trusted profile or ledger. If a different tab has saved newer data, let the current tab synchronize before trying again. A divergent history still requires recovery. Explicit changes to the trusted copy now request strict IndexedDB durability. This cannot prevent OS eviction.

The [browser test](../scripts/selective-conflict-browser.mjs) advances the local clock immediately before the transaction processes its last read. It requires an abort, unchanged queued payloads and unchanged server revision. Reload resets the synthetic clock with the server session still valid. A new review must start without prior selections and synchronize only the retained entry. The [unit tests](../src/lib/client/review-session.test.ts) cover lock contention, delayed headers and body, denial and revision changes.


## Review a past log on two devices

In Journal, choose a past log date. The serving count uses the household time zone. The controls stay disabled when the day is empty, offline, still synchronizing or blocked by unresolved feeding work. Confirming a day records that the log is complete. Unknown or assumed consumption remains excluded from reliable trends.

The history endpoint still returns an array of dates. Its `x-petigree-history` header identifies the ledger revision, profile revision and a marker that changes with each confirmation or clear. The client returns this header on each write. SQLite checks it under the same lock as the update. Missing or stale values produce HTTP 409, including when another client has marked and cleared a date in the meantime. A change anywhere in feeding history can require another review, even for an unrelated day. Reload older app windows online after synchronizing pending records. The app refreshes the view after a conflict and leaves the new decision to the user.

[Server regression tests](../src/lib/server/history-review.test.ts) cover intervening corrections, changes of time zone, stale clears, deletion and plan continuity. [Browser coverage](../scripts/history-review.mjs) inserts a second client's confirmation just before the first client's write, then checks the refreshed status, explicit clear, new confirmation and empty-day controls.

### Journal confirmations on a shared tablet

Two tabs can have identical feeding records and settings while disagreeing about a past day. Each successful confirmation or clear now increments a counter in the same transaction as the review token. The counter orders offline copies. The server still requires the review token for writes. A rejected write advances neither value.

A late tab cannot restore a cleared day over a newer copy. When feeding records advance separately, the tablet drops confirmations for affected dates. A settings mismatch drops all uncertain dates. Older offline copies retain their servings but need an online refresh to show confirmations. Sync pending work and reload all open windows when upgrading. A disconnected tablet cannot know about a change on another device until it reconnects. If a restored server reports an earlier counter, reconcile with the original history before replacing the local copy.
