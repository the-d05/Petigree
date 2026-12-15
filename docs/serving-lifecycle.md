# Serving lifecycle and radial interaction

Supersedes the Save & Lock interaction in docs/design-refinements.md and quick-tap consumption semantics in earlier specifications.

- Tap a ghost sprite to record a serving at system clock time. A second tap reverses the preceding toggle and restores prior state. No immediate assertion of consumption.
- While open, long press reveals the radial dial; drag directly to a discrete eighth (0 through 8), release to commit one observation and dismiss. No routine save, cancel or lock buttons. Pointer cancellation/scroll aborts without committing. Suppress post-hold click. Keep accessible keyboard and assistive technology controls without permanent fraction buttons.
- Next serving of the same food category normally finalizes its preceding open serving. A different category does not imply the prior food is gone; in particular dry grazing food stays open across meals and midnight until replacement, removal or explicit reconciliation. Lickable rewards can finalize at next lickable serving; chase pieces use integer counts. This category-specific interpretation is a proposed default, configurable after user review.
- If no portion observation exists when finalized, record full consumption as ASSUMED, not observed; preserve original serving timestamp and separate finalization timestamp. Never fabricate exact ingestion time. If a portion observation exists, retain it rather than replacing with full; reconcile leftover disposition separately, never count it twice.
- Finalization is a soft lock. Historical correction via deliberate long press is permitted and auditable. Undo of a new serving must also reverse its automatic finalization effects atomically unless concurrent changes require conflict resolution.
- Show observed vs assumed intake distinctly; open servings contribute to available/projected energy rather than confirmed intake. Assumed intake may be displayed as estimated with confidence; do not use it alone to trigger automated restriction or compensation. Missing logs are never zero.
- No blanket automatic midnight consumption. Unresolved wet food can be reconciled explicitly; do not imply safe room-temperature storage.
- Acceptance tests: tap creates offered only; double tap undoes; radial release commits once; canceled gesture commits nothing; next applicable serving finalizes prior once; unrelated treats do not finalize grazing food; explicit partial remains partial; undo restores prior finalization state; historical correction preserves timestamps and audit; multi-device conflict prevents stale overwrite.

Implementation pending. This is a proposed lifecycle design, not a veterinary protocol.
