# Browser visual qualification

Run `npm run build` and `node scripts/visual.mjs` with Playwright installed. Set CHROMIUM_PATH to override the default executable. The script prints its temporary screenshot directory, uses a fresh synthetic database, and removes that database after execution. Screenshot files remain outside the repository.

On 2026-12-15 the first Chromium pass showed a plain white sign-in form, a narrow phone upload field extending past its panel, low-contrast planned sprites and inconsistent field spacing. Changes include matching login and dashboard palettes, warm monospace headings, inset controls, mint active navigation, clearer planned icons, fixed three-column meal grids, constrained form widths and visible keyboard focus. The modal backdrop also intercepts unintended pointer input.

The second pass inspected contact sheets for the following layouts, with an additional full-size phone feeding check. Chromium used reduced motion. No document overflow or page exceptions were detected.

| Surface | Desktop 1440 × 900 | Tablet 800 × 1100 | Phone 360 × 800 |
|---|---|---|---|
| Sign in and Feeding | Pass | Pass | Pass |
| Dry food and treat dialogs | Pass | Pass | Pass |
| Journal and Care | Pass | Pass | Pass |
| Settings, collapsed and expanded | Pass | Pass | Pass |
| Printable and emergency reports | Pass | Pass | Pass |

These captures use default empty records and generic repository artwork. The long Settings form requires substantial scrolling. Full-page screenshots place the fixed navigation at its original viewport boundary. Physical tablet gestures, screen-reader review, household artwork approval, offline failure states, populated history and destructive confirmation dialogs require separate evidence. This pass does not establish final visual acceptance.
