# Development status

First domain foundation increment. User-facing labels: Paté, Dry Food, Treats, Licky. Internal identifiers remain stable. Scope approved and frozen.

The feeding reducer is an initial pure TypeScript prototype, not the persistent API. Tests are authored but not executed. Remaining domain work: explicit replacement/removal and top-up reconciliation, nutrition uncertainty model, time-zone/day attribution, full per-serving toggle history and multi-event undo/redo, idempotent request fingerprinting, runtime validation, verified nutrition calculations and planner. Current chase entry assumes immediate consumption; separate offered/observed chase handling and correction semantics still need validation. No database, application shell or deployment yet. Do not use for real feeding decisions.

The approved product baseline on main controls implementation.
