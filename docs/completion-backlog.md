# Prioritized release backlog
Application candidate c0e1dfd73d1d2b888daf2b2eba13a9d6297d9e03 passed hosted run 49628676615. All C06 controls verified in synthetic regressions. See release-candidate.md and acceptance.csv.

1. Dependency remediation: run dependency-review.yml to obtain full advisory JSON, identify non-major fixes, and qualify a proposed manifest/lock including pinned Playwright. Inspect its exact reports and changed dependency graph; commit only a reviewed candidate, then require full locked audit and all CI checks. Local registry access unavailable; hosted read-only job performs resolution.
2. Re-run synthetic HTTPS after early rejection fixture repair (run 106 ECONNRESET). Do not waive the mandatory TLS gate; verify actual proxy upload limits at E01.
3. F03.07/E02: actual screen-reader announcements, keyboard and portrait tablet gestures; check long Settings navigation.
4. A05.04/E01: authorized isolated HTTPS installation with actual OS PWA launch, offline restart, service restart, proxy headers and upload limit.
5. E03: actual food labels, calibration, appropriate clinical reference.
6. E04: approve backup lifespan and trusted devices, isolated recovery and deletion reconciliation.

No live deployment, merge, data deletion or external acceptance is authorized. Reopen any criterion on failure. Documentation-only evidence commit does not change the pinned application candidate.
