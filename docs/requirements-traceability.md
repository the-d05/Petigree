# Requirements traceability matrix
Controlling baseline: product-baseline.md. Each row is an acceptance unit, not a count of commits. V = implemented and relevant automated evidence confirmed; P = partial or latest validation pending; E = external acceptance; O = outstanding. Mandatory software progress = V / (V+P+O); E and optional items reported separately. Evidence run IDs refer to GitHub Actions. A V row is not clinical or physical-device acceptance.
| ID | Requirement | Status | Implementation / acceptance evidence |
|---|---|---|---|
| F01 | Four tabs, categories and meal constraints | V | +page.svelte, nutrition.ts; run 92 |
| F02 | Offer, toggle undo, actual timestamp | V | feeding.ts, browser.mjs; run 92 |
| F03 | Radial eighths, cancellation, accessible adjustment | P | radial.ts, +page.svelte; touch cancel run 89; mouse drag verified locally, touch scroll and drag pending |
| F04 | Historical soft lock and deliberate correction | V | Journal and +page.svelte, browser.mjs verifies dismissed edit preserves revision, keyboard edits and deliberate hold each append once (local batch B1) |
| F05 | Integer treats, no logging cap | V | feeding.ts, browser.mjs; run 92 |
| F06 | Quantity conservation, unknown disposition, assumed finalization | V | feeding.ts, nutrition.ts; run 92 |
| F07 | Dry top-up, replacement, carryover | V | feeding.ts, browser.mjs; run 92 |
| F08 | Compound undo/redo and audit | V | feeding.ts, browser.mjs; run 92 |
| F09 | Configurable informational meal windows | V | meal-windows.test.ts verifies boundaries, overlap rejection and unrestricted Bonus (local batch B1) |
| N01 | Verified nutritional reference and provenance | V | profile.ts, smoke.mjs; run 85 |
| N02 | Product versions and serving snapshots | V | profile.ts, feeding.ts; run 85 |
| N03 | Expanded product metadata and calibration | P | profile.ts; additional fields and calibration pending |
| N04 | Deterministic whole-portion planning, protected routine | P | planner.ts; protected enrichment and limits need review |
| N05 | Conservative supplemental composition, no calorie debt | V | planner.ts; run 92 |
| N06 | Observed/assumed/projected totals, unknown energy | V | nutrition.ts; run 92 |
| N07 | Reliable rolling 3/7/14/30/90 trends | V | history.ts; run 92 |
| N08 | Persistent plan snapshots and future-only replanning | V | plan-store.ts; run 87 |
| N09 | Stable plan preference and product-specific limits | P | planner.ts; stability penalty pending |
| J01 | Chronological event diary | P | Journal; event audit presentation incomplete |
| J02 | 7/30/90/365-day summaries and coverage | V | history.test.ts and smoke.mjs verify annual coverage across leap day, incomplete periods and printable report (local batch B1) |
| J03 | Appetite, preference, moisture and enrichment | P | observation records; structured metrics incomplete |
| C01 | Vet, vaccine, grooming, weight and BCS | V | care.ts; run 92 |
| C02 | Medication and recurrence without invented instructions | P | care.ts; duplicate and recurrence tests incomplete |
| C03 | Care correction audit | V | care.ts, smoke.mjs; run 92 |
| C04 | Private attachments and audited deletion | V | attachments.ts; run 89 |
| C05 | Printable report, emergency summary, CSV/JSON | V | report routes; run 92 |
| C06 | User-defined retention and private record deletion | P | attachments deletion; broader policy and controls pending |
| A01 | SvelteKit, TS, SQLite, Zod single service | V | package.json, store.ts; run 92 |
| A02 | Transactional events, idempotency, revisions | V | store.ts, smoke.mjs; run 92 |
| A03 | UTC/IANA, DST, receipt timestamps and skew validation | V | calendar.test.ts, store.ts and smoke.mjs verify DST, separate receipt and rejection of future events before mutation (local batch B1) |
| A04 | SSE and multiple device consistency | V | browser.mjs; run 89 |
| A05 | Offline queue, restart and explicit pending status | V | outbox.ts, service-worker.ts; run 86 |
| A06 | Session authentication, CSRF, private scope | V | hooks.server.ts, smoke.mjs; run 89 |
| A07 | Structured operational logging without private payloads | V | hooks.server.ts and smoke.mjs verify structured response logs with fixed fields and no credentials, paths or record contents (local batch B1) |
| A08 | Backup restore, migration and upgrade safety | V | store.test.ts verifies populated version zero migration, reversal and audit count. smoke.mjs restores snapshot into fresh process (local batch B1) |
| A09 | Dependency lock, CI and production audit | V | package-lock.json, ci.yml; run 92 |
| A10 | Generic original artwork and reduced motion | V | CatSprite/FoodSprite; run 92 |
| A11 | No telemetry, no private data, single-pet scope | V | architecture and repository review |
| E01 | Real HTTPS and LXC deployment acceptance | E | deployment.md; no deployment authorized |
| E02 | Physical tablet usability | E | actual target device needed |
| E03 | Actual food labels, calibration and clinical target | E | household inputs |
| E04 | Backup retention policy and offline trust acceptance | E | household decision |
| X01 | Ambient mode, private likeness, optional blends, label photos | Optional | defer without blocking core; preserve baseline intention |
| X02 | Inventory, MQTT, extra pets, mineral optimization | Optional | deferred by baseline |
## Decisions
Use native node:sqlite rather than Drizzle for the single-service schema; no new ORM migration without concrete benefit. Meal windows remain non-blocking for recording; only planner suggestions use elapsed boundaries. Overnight/overlapping windows are rejected in initial release to preserve local-day semantics. Default lunch and fourth end times retain previously implemented planner cutoffs.
## Local batch B1, 2026-12-15
Node 24, Playwright 1.56.1 with Chromium 141. Svelte check clean, 50 tests passed, production build, smoke, browser and production audit passed. Hosted CI is independent. Software coverage 30/38. External gates remain open.

A five minute forward allowance tolerates minor device clock differences. Older captures remain valid for offline replay. Use one server receipt instant for checking and persistence. Operational logs deliberately omit route details and error text to keep household data private. Finalized servings accept deliberate hold or a confirmed accessible edit. Annual summaries use the previous 365 local dates, excluding today, and withhold averages for incomplete periods.
