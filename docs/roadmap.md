# Implementation roadmap

1. Domain types, nutrition calculations, event reducer and unit tests.
2. SQLite persistence, migrations, authentication and event API.
3. Portrait feeding UI, ghost sprites, toggles, drag, settings and diary.
4. Constrained planning engine, rolling history and explainability.
5. Care journal and reminders.
6. Original character and food artwork; environments after user approval.
7. Offline synchronization, PWA, backup/restore, deployment and security tests.

## Acceptance tests
- Double tap restores previous fractional state, not always zero.
- Concurrent devices and offline retries cannot duplicate servings.
- Product replacement preserves historic calories.
- Grazing leftovers survive midnight and are not double counted.
- Unknown consumption or missing days never trigger compensation.
- Bonus contains only three allowed categories.
- Lunch/dinner reward sessions retained; no fractional preparation required.
- All actual events timestamped; corrections preserve originals.
- Recommendations never block logging, and no automatic calorie restriction.
- No private pet/household data in repository.
