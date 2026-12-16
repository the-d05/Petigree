# Requirements traceability matrix
Current release qualification uses [acceptance.csv](acceptance.csv), with one row per criterion, parent IDs, original evidence and candidate results. See [qualification.md](qualification.md). The parent table below is a summary. Historical batch counts are retained solely for comparison.

Controlling baseline: product-baseline.md. Each row is an acceptance unit, not a count of commits. V = implemented and relevant automated evidence confirmed; P = partial or latest validation pending; E = external acceptance; O = outstanding. Parent coverage = V / (V+P+O); E and optional items reported separately. Evidence run IDs refer to GitHub Actions. A V row is not clinical or physical-device acceptance.
| ID | Requirement | Status | Implementation / acceptance evidence |
|---|---|---|---|
| F01 | Four tabs, categories and meal constraints | V | +page.svelte, nutrition.ts; run 92 |
| F02 | Offer, toggle undo, actual timestamp | V | feeding.ts, browser.mjs; run 92 |
| F03 | Radial eighths, cancellation, accessible adjustment | P | Run 105 keyboard, actual SVG-centered pointer tests and Chromium AX tree pass. Full assistive speech review open |
| F04 | Historical soft lock and deliberate correction | V | Journal and +page.svelte, browser.mjs verifies dismissed edit preserves revision, keyboard edits and deliberate hold each append once (local batch B1) |
| F05 | Integer treats, no logging cap | V | feeding.ts, browser.mjs; run 92 |
| F06 | Quantity conservation, unknown disposition, assumed finalization | V | feeding.ts, nutrition.ts; run 92 |
| F07 | Dry top-up, replacement, carryover | V | feeding.ts, browser.mjs; run 92 |
| F08 | Compound undo/redo and audit | V | feeding.ts, browser.mjs; run 92 |
| F09 | Configurable informational meal windows | V | meal-windows.test.ts verifies boundaries, overlap rejection and unrestricted Bonus (local batch B1) |
| N01 | Verified nutritional reference and provenance | V | profile.ts, smoke.mjs; run 85 |
| N02 | Product versions and serving snapshots | V | profile.ts, feeding.ts; run 85 |
| N03 | Expanded product metadata and calibration | V | ProductDetails.svelte and product.ts. product.test.ts rejects inconsistent samples. smoke.mjs persists weights and limits with version history (B2) |
| N04 | Deterministic whole-portion planning, protected routine | V | planner.test.ts verifies whole-unit protected routine and suppresses incompatible plans (B2) |
| N05 | Conservative supplemental composition, no calorie debt | V | planner.ts; run 92 |
| N06 | Observed/assumed/projected totals, unknown energy | V | nutrition.ts; run 92 |
| N07 | Reliable rolling 3/7/14/30/90 trends | V | history.ts; run 92 |
| N08 | Persistent plan snapshots and future-only replanning | V | plan-store.ts; run 87 |
| N09 | Stable plan preference and product-specific limits | V | plan-store.ts and planner.test.ts verify same-day stability preference and limits across versions (B2) |
| J01 | Chronological event diary | V | diary.ts and diary.test.ts order active care and feeding changes by local date, retain reversal references and quantities (B2) |
| J02 | 7/30/90/365-day summaries and coverage | V | history.test.ts, journal.test.ts and household.mjs cover incomplete windows, local day boundaries, care summaries and corrections |
| J03 | Appetite, preference, moisture and enrichment | V | observation.ts and care.test.ts distinguish missing from zero, reject invalid values. smoke.mjs checks report (B2) |
| C01 | Vet, vaccine, grooming, weight and BCS | V | care.ts; run 92 |
| C02 | Medication and recurrence without invented instructions | V | care.test.ts verifies duplicate confirmation bound to prior record, DST gaps, folds and calendar recurrence (B2) |
| C03 | Care correction audit | V | care.ts, smoke.mjs; run 92 |
| C04 | Private attachments and audited deletion | V | attachments.ts; run 89 |
| C05 | Printable report, emergency summary, CSV/JSON | V | report routes; run 92 |
| C06 | User-defined retention and private record deletion | V | All nine C06 criteria supported by hosted runs 99–105, including whole feeding history reset, stale preview, transaction and cross-device snapshot removal |
| A01 | SvelteKit, TS, SQLite, Zod single service | V | package.json, store.ts; run 92 |
| A02 | Transactional events, idempotency, revisions | V | store.ts, smoke.mjs; run 92 |
| A03 | UTC/IANA, DST, receipt timestamps and skew validation | V | calendar.test.ts, store.ts and smoke.mjs verify DST, separate receipt and rejection of future events before mutation (local batch B1) |
| A04 | SSE and multiple device consistency | V | browser.mjs; run 89 |
| A05 | Offline queue, restart and explicit pending status | P | Run 105 offline recovery, Chromium installability and cache scope pass. A05.03 reopened: selective per-entry reconciliation passed local Chromium and hosted run 115 at 288f355. Physical PWA install open. |
| A06 | Session authentication, CSRF, private scope | V | Synthetic HTTPS, security headers, revoked stream and body limits. See session.test.ts and tab-session.mjs for rotation and sign-out |
| A07 | Structured operational logging without private payloads | V | hooks.server.ts and smoke.mjs verify structured response logs with fixed fields and no credentials, paths or record contents (local batch B1) |
| A08 | Backup restore, migration and upgrade safety | V | store.test.ts verifies populated version zero migration, reversal and audit count. smoke.mjs restores snapshot into fresh process (local batch B1) |
| A09 | Dependency lock, CI and full audit | P | Clean archive comparison and production-only recovery passed [hosted CI on c78a500](https://github.com/the-d05/Petigree/actions/runs/49745906492). Check replacement application SHA separately |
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
## Local batch B2, 2026-12-15
37 of 38 software rows verified. Node 24, 59 tests across 11 suites, clean Svelte check, production build, smoke with backup restoration and Chromium 141 Playwright passed. Physical acceptance and hosted CI remain separate. New care and product forms still need dedicated browser coverage.

The diary shows the active care version at the original occurrence time. Prior care versions remain in the audit export. Food moisture is an optional manual estimate, separate from drinking water. Duplicate warnings use the normalized medication title within 24 hours, including across midnight. This is a recording heuristic only. Recurrence uses local calendar days and requires review for ambiguous or nonexistent wall times.

Planner version 2 reserves offered quantities across product versions and Bonus for daily limits. Discarding does not restore the offer allowance. Protected meals and play sessions take precedence over optional suggestions. Feasible plans outrank infeasible ones. Among comparable plans each added or removed future item costs two score points to discourage churn. Logging stays unrestricted.
