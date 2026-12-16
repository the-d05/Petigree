# Development status

**Current milestone — private synthetic trial.** A downloadable build can exercise the main workflows with placeholder graphics. The intended tablet, installed offline launch, spoken controls, host restart and recovery through the household proxy still need direct evidence. Household use also depends on calibration and backup decisions. No end-to-end deployment has been verified.

Acceptance rows differ in scope and several share a test. A count of tested rows cannot estimate outstanding work or release readiness. Track [release gates](implementation-gates.md) separately and identify the build, observed outcomes, unresolved defects and external dependencies in each handoff.

**Artwork on hold.** Reference upload is complete; leave sprite and image design until last, after visual curation and owner approval. See the [owner decision](product-baseline.md).

Petigree is in engineering qualification on `development/domain-foundation`. The [product baseline](product-baseline.md) controls the scope. Current records are the [five gates](implementation-gates.md), [criterion matrix](acceptance.csv), [release evidence](release-candidate.md) and [remaining work](completion-backlog.md). The [continuation prompt](continue.md) preserves the branch and authorization boundaries across sessions.

The branch contains a Svelte application, a Node service and a SQLite ledger. Use synthetic data only. Household use, private assets, installation, infrastructure changes and deployment require separate decisions.
