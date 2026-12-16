# Household synchronization and Journal

## Two connected devices

A successful synchronization checks the saved plan's profile revision. A newer revision refreshes the active profile, local calendar and trusted feeding copy. Settings drafts remain separate. An outdated draft cannot replace a newer profile. Discarding the draft loads the current household settings. The server now checks the revision and writes both settings and product history within the same SQLite transaction.

Plan input version 5 includes the profile revision. The Feeding view displays a recorded result only when the household date, zone, elapsed meals, profile and ledger revisions match and the client is online with no blocked or queued changes. Other results are local previews. Existing serving versions and archived plans remain unchanged.

Trusted tabs reconcile different profile and ledger revisions within the same trust period and ledger generation. They retain the newer parts and drop uncertain completeness marks until the next refresh. This does not grant trust to a new browser or extend the existing expiration.

Care, attachment and retention changes update an opaque marker inside their write transactions. History responses include this marker. When it changes, the page reads current care and attachment metadata together. The existing care list API retains its original response. A superseded correction stays visible but cannot be saved. Care data, documents and drafts stay out of the offline feeding snapshot. The marker does not convey the content of a change.

The ordinary refresh cycle runs every five seconds when connected, idle and unblocked. Active gestures, pending conflict review, failed requests and offline use can delay updates. A page showing a cached draft is not a guarantee that another device has made no changes. Final revision checks and deletion previews still run at write time.

## Journal

Feeding history shows up to 25 entries per page. Filtering uses the serving date in the household zone. The diary instead lists events on the date they happened, including reversals. Undo and redo remain global. A correction made today to yesterday's offer can therefore appear on different dates in the two views.

Care summaries include today and the preceding calendar days in the selected 7, 30, 90 or 365 day period. They count dates with entries separately from individual observations, report the first and last recorded weights and distinguish absent moisture estimates from explicit zero. These summaries use active records. They never change planning targets. Feeding reliability windows still exclude today.

## Evidence and limits

The household browser script checks unsaved edits during another client's profile and care corrections, disabled stale saves, a refreshed recorded plan, date filtering, and corrected moisture totals. Journal, outbox, synchronization and retention tests cover local dates, split revisions, session boundaries and committed changes. A full cold ledger transfer, in-memory sorting and full care metadata reload after a care change remain. Test actual tablet scrolling and spoken controls separately.
