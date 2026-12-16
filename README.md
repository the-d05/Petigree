# Petigree

A local-first, self-hosted companion animal feeding journal, deterministic nutritional planner, and care tracker. Designed for a portrait tablet with a gesture-first, pixel-art interface and synchronized household devices.

## Project status

**Active development. Not release-ready.** The approved product architecture is described below; not every component has been implemented or accepted. Development takes place on `development/domain-foundation`. See the [development release gates](https://github.com/the-d05/Petigree/blob/development/domain-foundation/docs/implementation-gates.md) and [CI results](https://github.com/the-d05/Petigree/actions/workflows/ci.yml).

## Design principles

- Private household data, local processing, no required cloud service, telemetry, LLM, or subscription.
- Fast everyday interaction with progressive disclosure and accessible alternatives.
- Truthful, auditable, reversible records; missing data is not zero consumption.
- Conservative, explainable planning that protects established feeding routines.
- Character artwork and animation independent of feeding behavior; no guilt, streaks, or incentives to overfeed.

## Application

| Tab | Responsibility |
| --- | --- |
| Feeding | Meal routine, planned and served sprites, observed portions, grazing reconciliation and enrichment |
| Journal | Chronological feeding history, corrections, consumption confidence, nutritional trends and coverage |
| Care | Weight, body condition, grooming, medications, vaccinations, veterinary visits, reminders and private documents |
| Settings | Product versions, serving calibration, nutritional reference, timezone, household configuration, exports and maintenance |

### Feeding model

Four stable category identifiers with one active product per category:

| Identifier | Display label | Default serving model |
| --- | --- | --- |
| `pate` | Paté | Whole prepared portion |
| `dry` | Dry Food | Calibrated serving; default routine uses 1/8 cup |
| `chase` | Treats | Integer pieces and enrichment sessions |
| `lickable` | Licky | Whole prepared portion |

Retired product versions remain associated with historical records. Temporary transition blends are an approved extension of a single product slot.

| Meal | Default window | Permitted categories |
| --- | --- | --- |
| Breakfast | 03:30–06:00 | Paté, Dry Food, Licky |
| Lunch | 12:00 | Paté, Treats, Licky |
| Dinner | 17:00–18:00 | Paté, Treats, Licky |
| Fourth Meal | 21:00 | Paté, Dry Food, Licky |
| Bonus | Anytime | Dry Food, Treats, Licky |

Windows are informational and configurable in the target design, not restrictions on recording actual feeding. Ghost sprites identify suggestions. A tap records a serving at capture time; a second tap reverses the relevant toggle. Holding a serving opens a radial selector, with eighth-portion consumption increments for prepared foods and integer counts for treats. Release commits the observation. Accessible contextual controls provide an alternative.

The approved interaction model includes scroll/pointer cancellation, bounded radial endpoints, deliberate historical correction, and multi-event undo/redo. A later same-category serving may finalize an earlier unadjusted serving as assumed consumption, never as observed intake. Dry grazing requires distinct top-up and replacement semantics and carries outstanding food across calendar boundaries. Removed, discarded, unresolved, offered, observed and assumed quantities remain distinguishable.

### Nutritional planning

The deterministic planner uses verified product metadata and an owner/veterinarian-established energy reference. It enumerates feasible whole preparations and integer treat amounts, protects primary meals and enrichment, and explains infeasible combinations. It must not impose fasting, calorie debt, automatic compensation, autonomous clinical targets, or extra food solely to dilute supplemental calorie percentages.

The target includes 3/7/14-day trends and 30/90-day reporting, calorie-weighted supplemental ratios, explicit day completeness, stable plan snapshots, future-only replanning, and separate observed, assumed, outstanding and unknown amounts. Incomplete or unreliable records do not justify restrictive recommendations.

Product records retain serving units, energy, adequacy, verification sources and version identity. Expanded provenance, calibrated weight/count, manufacturer limits, life-stage information and optional nutrient data are part of the approved model. Clinical advice and product instructions take precedence. See the [product baseline](docs/product-baseline.md) for nutritional references and requirements.

### Care and journal

The approved journal includes daily chronology, longer-term summaries, appetite, meal participation, weight, body condition, optional behavior and enrichment. Care includes actual medication administrations, veterinary visits, vaccination and grooming records, reminders based on real instructions, private attachments and emergency information. Correcting an administration record does not imply reversing the physical administration.

CSV/JSON exports, printable veterinary summaries, configurable retention and private backup handling form part of the target.

## Tablet access

Petigree is an installable progressive web app. A single household server runs the application and keeps its SQLite database. After authorized staging, open its private HTTPS address in Chrome on Android, install from the browser menu and launch from the home screen. No separately maintained Android APK is required. Other devices can use the same address in a browser.

See [tablet setup and offline restart](docs/household-sync.md#tablet-setup-and-offline-restart) and the [staging trial](docs/staging.md). The current app requests standalone display. The optional edge-to-edge presentation remains deferred.

## Architecture

```mermaid
flowchart TD
    Tablet[Portrait tablet PWA]
    Phone[Phone and desktop browsers]
    Local[IndexedDB pending requests / static asset cache]
    Proxy[HTTPS reverse proxy]
    App[SvelteKit Node service]
    Auth[Authentication / origin and input validation]
    API[Transactional event and settings API]
    Domain[Pure TypeScript feeding, nutrition and calendar logic]
    DB[(SQLite state, event log and settings)]
    Sync[SSE revision notifications]
    Backup[Private SQLite snapshots and exports]
    Tablet <--> Local
    Tablet <--> Proxy
    Phone <--> Proxy
    Proxy <--> App
    App --> Auth
    Auth --> API
    API --> Domain
    API <--> DB
    DB --> Sync
    Sync --> App
    DB --> Backup
```

### Technology and responsibilities

| Layer | Approved architecture / current implementation |
| --- | --- |
| Frontend | SvelteKit, Svelte 5, TypeScript, responsive portrait-first UI, CSS/SVG sprites and state-driven animation |
| Runtime | Single Node.js service; current package requires Node 22.17+ |
| Domain | Pure TypeScript reducers, deterministic planner, calendar and nutrition functions |
| Validation | Zod request/profile/care schemas and domain invariants |
| Persistence | SQLite with WAL, transactional event log and materialized state; current implementation uses native `node:sqlite`, rather than the originally specified Drizzle migrations |
| Synchronization | SSE revision invalidation, reconnect/resync and polling fallback |
| Offline | IndexedDB durable feeding request outbox; current worker caches static assets only, not private HTML/API responses |
| Security | Local authentication, origin checks, input validation and private runtime storage; revocable sessions, secure cookies over HTTPS, credential checks at sign-in |
| Deployment | Unprivileged Linux LXC service under systemd, behind HTTPS reverse proxy; no mandatory external service |
| Verification | Vitest domain/store tests, type checks, production build, HTTP smoke/backup checks and Playwright browser acceptance |

### Data integrity

The feeding ledger uses stable IDs, append-only audit events, optimistic revisions, idempotent retries and atomic state transitions. Reversal events retain history rather than deleting audit evidence. Explicit conflicts require reconciliation instead of silent last-write-wins.

Capture time and server receipt time are distinct. UTC timestamps are attributed to local calendar days using a configured IANA timezone. Product snapshots preserve the nutrition metadata in effect at serving time. The initial UI supports one pet; broader pet-aware authorization and management remain target capabilities.

### Privacy and deployment

Personal information, real pet records, veterinary attachments, custom household artwork, databases and credentials must never be committed to this public repository. Only synthetic fixtures are permitted. Production deployment requires HTTPS, a dedicated unprivileged service account, restricted network access, private storage and verified backup/restore. No deployment has been performed.

## Repository layout

| Path | Purpose |
| --- | --- |
| `docs/product-baseline.md` | Controlling approved scope and product requirements |
| `docs/specification.md` | Earlier specification and design history; baseline takes precedence |
| `docs/implementation-gates.md` | Release evidence and outstanding requirements on development branch |
| `docs/deployment.md` | Draft deployment guidance on development branch |
| `src/lib/domain/` | Feeding reducer, nutrition, planning, calendar and history logic |
| `src/lib/server/` | SQLite persistence, schemas and server-side records |
| `src/lib/client/` | Client-side durable request outbox |
| `src/routes/` | Application UI and HTTP/SSE endpoints |
| `static/` | Public static assets and web manifest |
| `scripts/` | Backup and production/browser validation scripts |
| `deploy/` | Draft systemd unit |
| `.github/workflows/` | Automated validation |

Implementation paths refer to the development branch.

## Developer setup

On the development branch, with Node.js 22.17 or later:

```sh
npm ci --strict-peer-deps --engine-strict
npm run check
npm test
npm run build
```

Start the built service with `npm start` using the repository root and server.mjs. Do not run the application against real records until release gates pass. Set a unique private `PETIGREE_PASSWORD`, a private `PETIGREE_DB` path and the correct deployment `ORIGIN`. See the deployment draft for service configuration.

## Release gates

1. Domain invariants, quantity conservation, calendar boundaries and event reversal.
2. Versioned persistence migrations, authenticated transactional API and conflict handling.
3. Tablet/browser feeding interaction, accessible alternatives, dry reconciliation and cross-device behavior.
4. Verified nutritional references, reliable history, safe planner constraints and future-only replanning.
5. Care corrections, recurrence, private attachments and clinical exports.
6. Offline recovery, authentication hardening, dependency security, backup restoration and deployment acceptance.
7. Original character artwork, animation and device usability. Custom assets remain private unless approved.

Type checking, unit tests, production build and HTTP/SQLite snapshot smoke tests have passed on previous development revisions. Browser acceptance and final security validation are not yet complete. Consult CI and the release gates for the current evidence rather than assuming that the architecture is fully implemented.

## Scope boundaries

Optional later additions include passive inventory, cost reporting, read-only MQTT/Home Assistant integration and additional-pet management. No automatic feeder control, purchase automation, cameras, social/cloud functionality, mineral optimization or required AI is in the approved core scope.

## License

No license has been selected. Public visibility does not grant an open-source license.

Petigree is a recordkeeping and planning aid, not a substitute for veterinary care.
