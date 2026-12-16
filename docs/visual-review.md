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

### Independent artifact inspection, run 101
Inspected all 45 synthetic screenshots at 1440×900, 800×1100 and 360×800 using contact sheets plus full-size phone dialog and Settings inspection. Artifact 16921956772 was downloaded and its SHA-256 matched 840de9b3c341638f08687e03d48525343eec9308ab2cd1ecd66ff0bb2835975f. Feeding, Journal, Care, Settings, sign-in, reports and both deletion previews were visually consistent with the existing palette and original sprites. The phone portion dialog concealed its last removal button below the scroll boundary. Also, the drag math used the center of the entire dialog rather than the actual rendered ring, a defect exposed by the taller accessible controls. Widened the panel, constrained the ring size, shortened spacing, and tied drag angles to SVG geometry. Browser tests now target the ring itself; visual regression requires the final removal control visible at standard viewports. These fixes await fresh hosted captures and inspection. Long Settings still needs real tablet usability acceptance. Full-page contact sheets establish composition, not complete reading at every scroll position.

### Corrected candidate inspection
Run 104 artifact 16919939536 SHA-256 cba7d35c0046e710a37425e7d47fb04083210800cfdacccd9ff433904e6ba69b and run 105 artifact 16920299498 SHA-256 67bb1fc3fc94be6111f98b83f22e0f413a6229a854d40506089c47fd0cd1717d both matched downloaded ZIPs. Reviewed all 45 captures per run via three contact sheets and full-size 360×800 dialog from run 104. All correction controls fit the viewport; the geometry tests now target the rendered SVG. No new blocking visual issue found. The long Settings form and actual accessibility and gestures remain physical acceptance issues. Contact sheets do not establish every field's legibility or actual device usability.

## RC2 inspection

Reviewed 45 captures, 15 states at each of 1440 × 900, 800 × 1100 and 360 × 800. The run covers sign-in, Feeding, dry food, treats, radial adjustment, Journal with and without entries, Care with and without entries, Settings collapsed and expanded, two deletion previews, the care report and the emergency report. The original dark palette, pixel sprites and active navigation remain. The expanded product fields made Settings unnecessarily long. The revised view collapses meal windows, planning and each product separately, retaining verification state in each summary. Rechecked the three Settings widths and reran the calibration workflow. No horizontal overflow or page exceptions were reported. Captures and accessibility-tree checks cannot confirm speech, OS installation or tablet ergonomics.

## Cross-browser checks

Use the locked Playwright package after strict installation and a production build. Install the engines with `npx playwright install --with-deps chromium firefox webkit`. Run the following from the project root. Each script starts a separate service with a disposable synthetic database. Run one instance of each script at a time.

```sh
set -e
for engine in chromium firefox webkit
do
  export PETIGREE_BROWSER="$engine"
  node scripts/household.mjs
  node scripts/midnight.mjs
  node scripts/visual.mjs
done
```

The visual suite captures 15 states at three sizes per engine, checks for page errors and horizontal overflow, traverses 15 serving buttons above fixed navigation, verifies named serving dialogs, focus wrap, Escape and focus restoration, and reads all nine portion values. The household suite covers calibration, corrections and reporting. Midnight seeds the fixture before connecting the page, waits for a completed plan response and checks availability before and after a reload. Three WebKit runs had reproduced request errors during the previous reload concurrent with fixture writes. Three subsequent WebKit runs passed without suppressing page errors. The Chromium-specific browser script separately covers the accessibility tree, touch simulation, session state and offline replay.

Firefox at 1440 × 900 left a focused food button behind the fixed tab bar with CSS padding alone. The focus handler now checks actual navigation bounds and scrolls an obscured keyboard target into view. The phone Feeding capture in Firefox uses a small pixel cat and simple silhouettes with readable category names. The recorded portion dialog in WebKit shows a visible focus outline and all four actions at 360 × 800. The dark panels and large text areas dominate the art. The cat is a header accent, with no room scene or household likeness. The food labels remain important for distinguishing the muted icons. Keep the optional scene and private artwork separate from feeding acceptance. Physical gestures, spoken announcements, real-device installation and artwork approval remain open.

The first hosted Firefox matrix job [timed out waiting for the portion slider](https://github.com/the-d05/Petigree/actions/runs/49691404384/job/153065766786). Its Enter press could target a visible but disabled Journal button. The revised test holds the real POST response inside the page, verifies that correcting a pending entry is disabled, releases the response, verifies the stored entry and waits for the enabled control before using the keyboard. All three engines passed this sequence locally.
