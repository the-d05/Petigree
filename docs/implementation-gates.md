# Current release gates

RC2 local checks passed. Hosted CI must be verified independently on the published SHA. See [current evidence](release-candidate.md). Historical results below do not authorize deployment.

# Implementation and release gates
Development branch, not approved for real household data.

## Verified
Verified lockfile committed at a9bd7326039624c83be2a00c71c7a2bfd0de7516. Clean install, typecheck, tests, build, smoke and production audit passed run 49618945255. Full regression passed run 49618944987.
Run 49618469091 passed full CI, including concurrent tablet sessions, touch cancellation, plan snapshots, and atomic profile/attachment updates. Generated lock artifact 16915434493 reviewed for registry origin and integrity metadata.
Offline restart with trusted-device snapshot and two queued feeding events across reload passed run 49617988679.
Reference provenance, product history and audited attachment deletion passed run 49617797257.
Session-only browser authentication passed run 49617087027.
GitHub Actions run 49609976779 at ec3d097dea45783e464095d6eb78624f58f979fb passed type checking, unit tests, build, browser regression, session issuance/revocation, private exports, report escaping, and fresh-service backup recovery.
Evidence: https://github.com/the-d05/Petigree/actions/runs/49609976779

## Outstanding
- Browser acceptance: touch cancellation and multi-device concurrency regression added; offline restart verified; concurrency and touch cancellation passed run 49618469091. Trusted-device opt-in snapshot, expiration, public empty shell and restart replay implemented. Multi-entry outbox, dry replacement and undo/redo regression passed run 49615463067.
- Nutrition: remaining-day recommendations now omit elapsed meals and served pairs; reference provenance and product version catalog implemented; server-side deterministic, input-keyed plan snapshots implemented with export and regression tests; validated in run 49618179165. Validate elapsed-window behavior.
- Care: emergency summary and completeness-aware printed report passed run 49619485058; recurring schedules and attachments implemented; attachment security regression passed run 49614322760. Explicit document deletion with reason and metadata-only audit implemented; backups retain historical data until rotated. Deployment retention guidance documented; actual backup retention duration requires household deployment decision.
- Security: Session-only private routes, login screen and logout implemented; browser flow verified; bounded login throttling tested; actual HTTPS acceptance outstanding.
- Packaging: reviewed dependency lock committed; clean-install and production audit passed; final deployment vulnerability review, installation and upgrade acceptance. Initial SQLite schema migration and backup restoration are implemented and tested.
- Presentation: original generic SVG food/character artwork and reduced-motion animation implemented; tablet usability and private likeness acceptance remain.
- SQLite uses node:sqlite instead of the proposed Drizzle. No live records or private assets are committed.

CI success is not release approval. No deployment to the household has occurred.

Offline restart is a deliberate trusted-device opt-in: local feeding records are accessible during network loss for up to 12 hours. Revocation cannot be observed until reconnection; no care documents or credentials are cached. Explicit logout removes the snapshot after pending records synchronize.

Progress is measured by requirements-traceability.md and completion-backlog.md, not subjective percentages.

## Current candidate supersedes historical outstanding entries
Application candidate c0e1dfd73d1d2b888daf2b2eba13a9d6297d9e03 passed run 49628676615. 124/126 criteria supported by recorded evidence; remaining two require actual OS and assistive technology acceptance. See release-candidate.md for the pinned candidate and explicit handoff; the historic entries above are not the current backlog. No live use approved.
