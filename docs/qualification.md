# Release qualification, 15 December 2026

Candidate based on 7fae8fc. Use the revision containing this document to identify the tested tree. The release remains on hold.

## Scope and evidence

The prior product discussion establishes a single pixel-art theme, gesture-first entry, real timestamps, four named tabs, five meal sections, Paté, Dry Food, Treats and Licky. The controlling product baseline, interaction principles, serving lifecycle, design refinements and implementation gates supply the remaining constraints. Private likeness and home environments remain deferred. The independent review split the 38 software requirements into 117 checks. The four external and two optional groups are counted separately. At the starting revision 79 software checks had evidence, 13 had gaps and 25 lacked verification. The previous 37/38 parent count obscured these distinctions.

The candidate has 114/117 checks supported by tests or documented inspection, including three inspection checks for artwork and repository scope. This is evidence coverage, not a probability of reliability. Three checks remain open. See acceptance.csv for the individual criteria, implementation, prior finding and current evidence.

## Reproduce

Use the locked dependencies and the commands in .github/workflows/ci.yml. Local execution used Node 24 for the initial round and Node 22.24.0 for the final round, Playwright 1.56.1 and Chromium 141 with CHROMIUM_PATH. Hosted Node 22 validation is tracked separately. No live household data was used.

* Svelte check clean, 71 Vitest tests in 15 files, production build passed. Production npm audit reported zero findings.
* smoke.mjs verified authentication, origin checks, ledger validation, profile conflicts, stale versions, CSV and JSON, document protection, reports, migration-related restore behavior, attachment hash, plan identity and session invalidation.
* browser.mjs verified pointer and keyboard adjustment, repeated offers, treat count corrections, offline restart, synchronization, conflict rejection, retention and reconnect. Tests wait for the persisted server revision before comparing state.
* household.mjs verified label measurements, product revisions, observation correction, duplicate medication confirmation, review prompts and report output. multiday.test.ts covers delayed records and grazing through the DST transition and restart.
* visual.mjs checked 42 views at three widths. See visual-review.md. Source inspection of src and static found no required remote endpoints or telemetry. Tracked assets consist of local SVG and Svelte art, a manifest and fallback shell. The repository review found no household databases or uploaded documents. This inspection does not cover third-party supply-chain behavior.
* Keyboard focus, dismissal and accessible naming tests do not establish spoken output across assistive technologies. Browser viewport simulation cannot establish physical-device acceptance.

## Decisions

A second primary Paté offer has a separate control to preserve ordinary tap reversal. Dry unit defaults to one eighth cup for new profiles. Saved custom units remain unchanged. Planning preferences are separate from the reference and must remain within it. Moisture preference breaks equal-energy ties. The system never infers clinical instructions from intake or observations.

Server validation checks the single pet, whole offers, and immutable nutrition against current or archived versions. Settings revisions prevent stale overwrites. Conflicting offline entries require deliberate review before replay or discard. No automatic merge is attempted.

Retention covers care records with their complete correction chain and associated documents. The feeding event ledger, version history and plan snapshots remain intact for reconciliation. No automatic purge runs. This release does not implement general-purpose erasure of feeding history. The owner must approve backup retention and device trust before live use.

## Hosted qualification and accessibility follow-up
Run 49624796441 passed all hosted validation at 60e69e85e91be20ebbf36424836952f921803d6b, bringing evidence coverage to 115/117 (98.3%). The two remaining checks are F03.07 (actual assistive technology announcements) and A05.04 (OS-level PWA installation). Four external gates are tracked separately. Subsequent changes require a new green run; do not treat prior evidence as validation of new code.

The accessible consumption slider previously saved and closed on every change, preventing multi-step keyboard adjustments and deliberate removal with the selected portion. The new alternative stages the value, announces eighths and percentage, commits only on explicit confirmation, and allows cancellation without mutation. Direct hold-and-drag continues to commit on release. The available fraction is bounded by previously discarded quantities. These changes require regression validation; no claim of actual screen reader testing.

## Adversarial follow-up
Run 49625964665 failed type checking because the pinned Svelte types do not recognize aria-description. Replaced it with aria-describedby and actual instructional text. Reopened exact-SHA hosted validation. C06 review found retention policy edits lacked optimistic concurrency and a preview could survive a change-away-and-back policy. Added revision-bound writes and preview signatures, unit/browser regression. Expanded the acceptance inventory to include these checks and explicit feeding-history privacy disposition. Existing selective care deletion and linked file transaction remain covered by prior CI; this is not proof of general erasure. Do not implement selective feeding-event deletion by stripping historical rows without reconciling dependencies, retained revisions, offline queue replay, plans and backups. No live data touched.

## Feeding-history privacy remediation
A deliberately separate, whole-history reset is implemented rather than unsafe selective deletion of linked events. It requires a session-bound five-minute preview and explicit acknowledgment. Ledger state, event log, completeness marks and saved plans are cleared in one SQLite transaction, retaining only deletion time and counts. A new random ledger generation and monotonic revision prevent pre-reset offline requests from replaying even after manual restaging. Care, attachments, configuration and archived food versions are intentionally retained. The UI removes its feeding snapshot after acknowledgment or observing a generation change; disconnected devices and prior backups/exports cannot be remotely erased. No live records were touched. Unit, API smoke and browser regressions are added; exact published candidate validation is pending. Reopened criteria C06.06 and C06.07 remain unverified until test evidence exists.

## Adversarial cross-device qualification
Run 49626348434 passed the prior retention concurrency and accessible-control repairs. At inspection run 49627013281 had passed type checking, unit tests, production build, smoke and browser tests; household, visual and audit still running. Do not mark exact release green until the workflow concludes. Added stale feeding preview checks, an independent browser context that queues a feeding event offline before another device erases history, verifies failed restaging, removal of trusted snapshot, deliberate discard, unchanged server revision and re-login-ready state. Added polling while conflict-blocked so erased history cannot remain indefinitely on a connected device. Visual capture now includes feeding deletion preview at all three widths and uploads synthetic-only PNG evidence for inspection. New tests are not yet verified. No independent subagent or actual-device testing performed.

## HTTPS and session lifecycle qualification
Run 49627013281 passed all stages on ee68c641; C06.06 and C06.07 now have hosted evidence. Run 101 remains in progress at inspection. A source review found that early authorization responses skipped security headers and long-lived SSE connections could continue reporting revisions after logout or expiry. Applied response security headers centrally and check the live session before each stream tick. Added an isolated TLS reverse proxy test with a temporary certificate trusted only by the test client, fresh synthetic SQLite storage, canonical HTTPS origin, cookie attributes, denial/redirect headers, cross-origin rejection, body size enforcement and stream termination after logout. It runs in normal CI and requires openssl; no household proxy or credentials used. Actual installation and systemd/LXC acceptance remain external. New checks are pending exact candidate validation.

Run 49627459436 passed all checks at 1b07ac8f including cross-device deletion, stale preview and synthetic visual capture. C06.08 and C06.09 verified. Inspected the 45 screenshots from artifact 16921956772 at all three standard widths. Reopened F03.03 because prior gestures targeted the dialog center, not the actual ring; added F03.08 and fixed the mobile control visibility and ring geometry. See visual-review.md. New source and tests still require hosted validation; no actual-device or assistive speech acceptance asserted.

## Body-limit regression remediation
Runs 102 and 103 reached the new TLS test and returned 400 for a declared request exceeding 6 MiB instead of 413. The ledger handler had caught the adapter's body rejection as a generic invalid request. Added an early declared-length rejection, preserved the adapter's HTTP 413 in the ledger handler and asserted unchanged ledger state. The HTTPS gate remains mandatory but is enforced after browser/visual tests so an independent TLS failure does not suppress those results. Pending hosted verification.

## Browser accessibility and installation preflight
Added Chromium accessibility-tree assertions for named dialog, slider value text and description, and correction actions, rather than relying only on DOM attributes. Added Chromium manifest/installability checks and service-worker cache scope assertions in the signed-in launch regression. The original vector icon now declares intrinsic dimensions without changing its artwork. These tests establish browser semantics and installability preflight if green, not actual speech output or physical operating-system installation. Pending exact candidate validation.
