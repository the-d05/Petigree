# Prioritized completion backlog

B2 verified F03, N03, N04, N09, J01, J03 and C02. See requirements-traceability.md.

1. C06, release blocker. Map primary records, corrections, dependencies, attachments, exports, snapshots, local queues and backups. Provide user-configurable retention with no automatic expiry by default. Show a read-only preview and require deliberate confirmation for destructive actions. Test stale previews, interrupted writes, conflicts, retries, orphan prevention and restore behavior with synthetic data. Document limits for existing backups. Household policy requires E04 before live application.
2. Regression coverage. Exercise product calibration and version changes, structured observations and duplicate medication confirmation end to end. Verify active and historical records after edits, export, restart and recovery.
3. Release verification. Reconcile every baseline clause against code and tests, reopen gaps, verify hosted CI for the exact candidate and repeat populated migration and restore checks. Separate simulated device results from E01 through E04. No deployment or private data changes during verification.
