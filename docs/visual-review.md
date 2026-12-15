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

### Follow-up inspection

The next run covered 42 captures. Additional states at each width included the populated daily diary, consumption adjustment, populated care history and retention confirmation preview. The preview shows the affected records, linked file count, irreversible nature of the action and backup limits. The destructive control is disabled until acknowledged. An active navigation item had insufficient contrast while hovered. It now retains its mint background and exposes aria-current. The visual script checks this on all tabs as well as the reduced-motion animation setting, meal categories, dry serving unit and absence of horizontal overflow. Actual OS installation, assistive speech and physical acceptance are still open.

### Feeding history privacy follow-up
The visual script adds the new feeding history confirmation at desktop, tablet and phone widths, verifies the destructive button remains disabled before consent and captures the viewport containing the preview. CI retains synthetic screenshots for seven days under synthetic-visual-captures. These are scheduled regression captures, not yet inspected images; use the exact candidate artifact for review.
