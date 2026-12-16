# Petigree visual standard

**Artwork on hold.** Reference upload is complete; leave sprite and image design until last, after visual curation and owner approval. See the [owner decision](product-baseline.md).

The [product baseline](product-baseline.md) controls the four tabs, portrait tablet priority, privacy boundary and independence of the character from recording. These review criteria apply to the generic interface. Personal artwork, environments and ambient mode await separate approval.

## Assessment

The [earlier browser review](visual-review.md) covered layout and interaction states. At the start of this pass the 32-unit food drawings used 48 CSS pixels, so a single unit could span one or two pixels on a standard display. The old tin and pouch were both plain rectangles. The header used a third scale and continuously compressed the eyes to blink. Those details weakened the pixel-art treatment at small sizes.

The [tabby](../src/lib/components/CatSprite.svelte) and [meal icons](../src/lib/components/FoodSprite.svelte) now share a two CSS pixel grid, dark plum outlines, cream highlights and warm shaded accents. The tin has a fish label, the bowl has a visible mound of kibble, the two treats have opposing tails and the tall pouch has sealed edges. These are category symbols. The number of drawn items conveys no serving quantity.

## Review criteria

* Keep the 56 × 48 header and 48 × 48 food artwork on integer coordinates. Favor distinct silhouettes over small internal detail. Keep sprites decorative and transparent to pointer input. Retain visible category, unit, amount and status text in the [meal buttons](../src/routes/+page.svelte).
* Keep the expression neutral regardless of feeding, nutritional targets, network status or time since recording. A brief stepped blink is the only movement. With reduced motion the eyes stay open.
* Use the slate surfaces, warm headings and mint selection accents consistently from sign-in through Settings. Distinguish selected, pending, failed and destructive actions in words. Preserve visible keyboard focus, readable hover states and a direct keyboard alternative to every gesture.
* At 360, 800 and 1440 CSS pixels inspect all four tabs, sign-in, dialogs, emergency and printed summaries, including populated, offline and conflict states. Check long labels, text zoom, fixed navigation clearance and scrolling. Controls must remain reachable without horizontal document scrolling. Reports must also read clearly without color or decorative art.

## Evidence and limits

An isolated Chromium rendering of the SVG paths was inspected at normal and enlarged scale, including the planned opacity on slate and recorded state on teal. The four silhouettes remained distinct. The closed frame retained a one-unit lid and the reduced-motion check returned no animation. This isolated check excludes application layout and real gestures.

Use the [browser review script](../scripts/visual.mjs) for repeatable application captures. Record the revision, engines, widths and states actually inspected. Recheck fresh captures against these criteria, then document physical tablet gestures, assistive technology findings and owner visual acceptance separately. Prior screenshots cannot establish acceptance of changed art.

For the revision introducing this standard, Chromium produced 45 captures across widths 360, 800 and 1440. The initial phone capture exposed an oversized synchronization label inherited from the energy totals. After isolating the label, review of the 360 and 800 Feeding captures showed a single line above the energy totals. The 1440 adjustment dialog retained a visible focus outline. At 360, Journal, populated Care and Settings use the same surfaces and expandable forms. The long forms and fixed navigation still warrant tablet scrolling and reach checks.
