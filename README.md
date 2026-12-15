# Petigree

A local-first, self-hosted companion animal feeding journal, adaptive meal planner and care tracker. Designed for a portrait tablet, with a pixel-art interface and synchronized household devices.

## Status
Initial development. Not deployed or clinically validated.

## Core design
- Four stable food categories: Paté, Dry Food, Chase Treat, Lickable Treat. One active product per category; versioned historical nutrition records.
- Breakfast, Lunch, Dinner, Fourth Meal, and Bonus. Bonus allows dry food, chase treats and lickable treats, not paté or generic other food.
- Ghost sprites show recommendations; tap to log, tap again to reverse, drag to record consumption in eighths. Separate offered, consumed, discarded and unknown quantities.
- Automatic timestamps, configurable meal windows, chronological diary, reversible history.
- Deterministic nutritional planning with rolling trends, no required LLM. Protect normal meals; no automatic calorie debt, fasting or medical advice.
- Care journal, reminders, weight and veterinary record tracking.

## Architecture
Target: SvelteKit, TypeScript, SQLite, installable PWA, self-hosted Linux service. Local authentication, synchronized clients, offline queue, backups and exports. All personal and veterinary records must remain in private runtime storage, never this public repository.

See `docs/specification.md` for implementation requirements. Product labels and nutrition targets must be verified before recommendations are enabled. The application is not a substitute for veterinary care.
