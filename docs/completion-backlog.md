# Prioritized completion backlog

B1 closed F04, F09, J02, A03, A07 and A08. See requirements-traceability.md for evidence.

1. F03. Extend browser.mjs touch cancellation coverage. Scrolling before hold must leave revision unchanged. A held touch drag must commit exactly one snapped observation.
2. N03. Store versioned label fields and measured sample calibration. Verify edits preserve historical serving snapshots and reject invalid measurements.
3. N04 and N09 depend on N03. Test deterministic whole portions, protected enrichment, product limits and stability against prior plans. Never restrict actual logging.
4. J01 and J03. Show chronological events including reversals and structured observations. Test missing values separately from negative observations.
5. C02. Warn about duplicate medication entries and verify recurrence across date and timezone boundaries without recommending doses.
6. C06. Test retention and deletion across private records and attachments. Use E04 before applying household policy.
7. Release after clean hosted CI, full matrix reconciliation and E01 through E04 evidence. Keep physical acceptance separate from simulated browser results.
