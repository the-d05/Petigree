# Product specification

## Interface
Portrait-first installable PWA, responsive on phones and desktops. Four tabs: Feeding, Journal, Care, Settings. Detailed pixel art, reduced motion and optional muted audio; custom environments deferred. No feeding streaks, guilt animations or incentives to overfeed.

## Feeding
Four stable categories, one active product each: Paté, Dry Food, Chase Treat, Lickable Treat. Food catalog archives replaced products and versions calorie, weight, moisture, nutrient analysis basis, adequacy statement, manufacturer limits, source and verification status. Unknown values remain unknown. Product changes never alter historical events.

| Section | Default window | Categories |
|---|---|---|
| Breakfast | 03:30–06:00 | Paté, full 1/8 cup dry, lickable |
| Lunch | 12:00 | Paté, lickable, chase |
| Dinner | 17:00–18:00 | Paté, lickable, chase |
| Fourth Meal | 21:00 | Paté, dry or lickable |
| Bonus | Any | Dry, chase, lickable |

Windows configurable and informational only. Chase sessions align with household lunch and dinner. Lickable product replaces previous product, not an additional slot. Bonus has no paté or generic Other. Extra paté can be logged in a primary section. Whole package preparation; consumption in eighths, chase pieces integer, UI supports 0–50 daily pieces without blocking truthful recording.

Ghost sprites indicate recommendations. Tap logs a full serving; second tap restores the exact previous state. Drag adjusts actual consumption; long press opens details. Global undo/redo with compensating events. Separate served, consumed, discarded, unknown and outstanding amounts. Preserve serving time when later recording consumption; observation time is not inferred ingestion time. Repeated bonus servings have unique IDs. Do not count leftovers twice. Midnight creates new plan in configured IANA timezone, preserves outstanding food. Store UTC timestamps and local day association; offline capture time and server receipt time separate. Manual corrections auditable.

## Nutrition
Configurable baseline established by owner with veterinarian. No automatic restriction based on unverified calorie reference. Use 3/7/14-day reliable completed-day trends, 30/90-day reporting, weighted supplemental calorie fraction, dietary moisture estimate only when known. Protect breakfast and core meals, preserve enrichment. Rank feasible whole-serving combinations using energy proximity, nutritional adequacy, product limits, routine and recent trends. No automatic fasting, calorie debt or diagnosis. Missing data is not zero; unknown adequacy is not complete. Disable compensation by default, never adjust clinical target without explicit approval. If no feasible plan, explain tradeoffs. Recommendations never prevent logging. Nutrient-specific mineral optimization deferred pending sufficient verified analyses. No mandatory LLM.
Sources for clinical review: https://www.aaha.org/resources/2021-aaha-nutrition-and-weight-management-guidelines/ and https://doi.org/10.1177/1098612X18791877. Proposed algorithm is not a validated clinical protocol.

## Journal and care
Chronological diary, 7/30/90/365-day summaries, appetite, weight, body condition, optional behavior and care records. Configurable medication, claw, vaccination and vet reminders; attachments private. Timestamped reversible task completion. Export CSV/JSON and printable veterinary summary.

## Infrastructure
SvelteKit/TypeScript, SQLite, server-authoritative events with unique IDs, transaction-safe updates, SSE, offline queue, local authentication, HTTPS reverse proxy, systemd, dedicated unprivileged LXC. Backup and restore tests. Never commit personal identifiers or runtime data. Home Assistant/MQTT optional.
