# Baseline compliance review

This is a release-candidate gap register, not acceptance. Evidence is in implementation-gates.md.

| Area | Remaining discrepancy |
|---|---|
| Feeding | Configurable meal windows; deliberate historical correction; verify actual tablet drag, scroll and release. |
| Nutrition | Expanded product metadata and calibration; stable preference against unnecessary plan changes; clinical reference requires owner/veterinarian input. |
| Journal | Chronological event diary and 365-day reporting; optional behavior and moisture metrics. |
| Care | Emergency summary implemented; verify medication duplicates and recurrence semantics. |
| Privacy | Household retention duration, real HTTPS proxy acceptance, offline trust policy acceptance. |
| Architecture | node:sqlite replaces Drizzle; structured operational logging and populated upgrade rehearsal remain. |
| Presentation | Ambient mode and private character assets are not core release blockers. |

Do not merge or deploy merely because automated regression passes. No real records or credentials belong in the repository.
