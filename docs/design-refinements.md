# Approved predevelopment refinements

This document supplements the original specification and takes precedence where interaction details differ.

## Radial portion selector
- Quick tap records full consumption; second tap restores exact prior state, including fractions and offered status.
- Long press (initial threshold 400 ms, configurable after usability tests) opens a clock-style ring centered on food sprite.
- Eight equal increments from zero to full; clockwise increases, counterclockwise decreases. Distinguish zero and full at shared dial endpoint using bounded unwrapped angle and current value, never modulo-wrap unexpectedly.
- Preview only during gesture; release retains draft. Save & Lock commits one event and closes. Cancel/outside dismissal discards draft. Lock prevents accidental fraction changes, not quick-tap undo; holding reopens editor.
- Provide accessible fraction buttons, keyboard and slider alternative; minimum 48 CSS pixel touch targets as design goal. Suppress click after long press; cancel on scroll/pointer cancellation; handle pointer capture and concurrent revision conflicts.
- Preserve original served timestamp, record observation and commit timestamps separately. Never imply exact ingestion time from a later observation.
- Chase treats use integer counters with incremental timestamped events, correction history, and normal 0–50 slider range without a hard logging ceiling.

## Other approved refinements
- Configurable energy reference range separate from planning target; no automated restriction or compensation by default. Rolling 3/7/14-day analysis of reliable completed logs, longer 30/90-day trends. Never use missing data as zero or add calories merely to dilute supplemental percentage. Explain infeasible plans.
- Food catalog versioning, nutrient basis and provenance, verification confidence, manufacturer limits, optional temporary product transition mixture (one dashboard slot; snapshot component amounts and nutritional profiles).
- Explicit planned, offered, partial, consumed, refused, discarded, unknown and skipped semantics; optional end-of-day reconciliation. Outstanding food survives midnight.
- Protected core meals and lunch/dinner chase sessions. Whole prepared servings, fractional actual consumption. One active product per category; Bonus only dry, chase, lickable.
- Pet-aware schema with single-pet initial UI. Private runtime records and attachments, no telemetry or mandatory external AI.
- Single SvelteKit/TypeScript service, SQLite, Drizzle migrations, Zod validation, CSS/SVG sprites and CSS animation, SSE, IndexedDB offline queue, service worker, Vitest and Playwright. Native systemd deployment behind HTTPS. Pin dependencies, test migrations and SQLite-consistent backup/restore.
- Append-only events and transactional materialized state. Idempotency keys, optimistic revision checks, explicit conflict handling; no silent last-write-wins. Offline capture and server receipt timestamps.
- Care reminders based on actual product/veterinary instructions; medication corrections auditable, not mistaken for re-administration. Printable veterinary report. Weight units normalized; nine-point BCS optional.
- Defer LLM, automated feeders, camera recognition, inventory ordering, mineral optimization without adequate data, cloud/social features and custom environments.

## Additional acceptance tests
Long press never triggers quick tap; scrolling never changes portion; zero/full endpoint stable; clockwise and counterclockwise gestures snap correctly; cancel produces no event; Save & Lock produces exactly one event; second tap restores previous fraction even when locked; keyboard alternative works; stale draft cannot overwrite another device's update. Test portrait layout, product transition history, incomplete-day exclusion, conflict handling, offline retries and backup restoration.

These are design requirements, not implemented or tested functionality. Nutrition targets and product values require verification; proposed trend rules are not clinical prescriptions.
