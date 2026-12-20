# Purchase access in Foundry

The December 20, 2026 comparison covers the previous [purchase preparation build](wayfinder-purchase-preparation.md) at `8303014` and the 0.12.0 candidate at `57d9d4c`. The [measurements](wayfinder-purchase-accessibility.json) include package hashes, visible controls and individual response times.

## Reaching Buy

The price and Buy with coin stayed together in 18 of 18 sampled positions, up from 3. Buy alone was fully visible at 6 positions before the change. The counts cover three items, two widths and three reading positions.

| Minimum scroll from the top | 1240 px window | 760 px window |
| --- | ---: | ---: |
| Dagger | 27 → 0 px | 24 → 0 px |
| Dart | 66 → 0 px | 48 → 0 px |
| Dancer's Spear | 239 → 0 px | 272 → 0 px |

The level-five Wizard filtered the catalogue with D and Weapon, leaving 161 results. In the previous build, finishing Dagger and selecting Dart started the new preview partway down. The update records a separate position for each source. New items started at the top and returning to Dancer’s Spear restored the saved position.

At each width the probe checked the top, middle and bottom for each item. A control had to fit vertically in the preview and pass a center-point hit test. Scroll distance is the rounded-up distance from the button’s bottom edge to the inside bottom of the preview. A separate test sent 100-pixel wheel increments over the reading area until the full button was in view, then clicked its screen coordinates. For the spear the count went from three increments to zero at both widths. Two purchases merged into one cart line of quantity two.

After focusing the reading region and pressing End, Shift+Tab reached Buy with coin. Enter added the spear. Browser regression tests with the production styles also cover links, wrapped labels, a list of 17 allowances, enlarged text and a stacked preview. The funding section has its own scroll area if many choices cannot fit at once.

## Response after activation

The main improvement comes before clicking. Buying the spear took 25.1 → 25.2 ms at the median at 1240 px and 24.8 → 25.0 ms at 760 px. At 760 px both items had a slower p95 in the initial comparison. In reverse order that difference went the other way. For the spear, p95 went from 25.7 to 33.7 ms in the initial run and from 33.4 to 25.9 ms in the repeat. At 760 px, the spear took an extra 2.4 ms to update the DOM at the median in the first run and 1.5 ms in the repeat. The median visible response changed by 0.2 ms or less for this item. No measured action replaced the wizard shell or included a task of at least 50 ms.

Each number is in milliseconds, previous build followed by 0.12.0. Each build ran 560 measured actions. DOM ready ends when the expected cart or preview state appears. Visible response waits two more animation frames, an estimate of when the browser could show the update. Scripted clicks exclude scrolling, pointer travel and autosave. Percentiles use nearest rank.

| Width | Target | Action | Runs per build | DOM ready median | Visible median | Visible p95 |
| ---: | --- | --- | ---: | ---: | ---: | ---: |
| 1240 | Dagger | Preview Dart | 30 | 5.3 → 5.4 | 16.6 → 16.7 | 16.9 → 17.0 |
| 1240 | Dagger | Preview Dagger | 30 | 5.7 → 5.6 | 16.6 → 16.7 | 16.9 → 17.1 |
| 1240 | Dagger | Buy | 30 | 18.7 → 19.5 | 25.2 → 25.3 | 33.1 → 33.5 |
| 1240 | Dagger | Remove | 30 | 6.2 → 6.3 | 16.7 → 16.6 | 17.1 → 16.9 |
| 760 | Dagger | Preview Dart | 20 | 4.8 → 5.5 | 16.6 → 16.7 | 16.8 → 16.8 |
| 760 | Dagger | Preview Dagger | 20 | 4.7 → 5.3 | 16.7 → 16.7 | 17.1 → 16.9 |
| 760 | Dagger | Buy | 20 | 18.2 → 19.6 | 25.2 → 25.3 | 25.6 → 33.1 |
| 760 | Dagger | Remove | 20 | 5.5 → 6.2 | 16.7 → 16.7 | 17.4 → 25.3 |
| 760 | Dagger repeat | Preview Dart | 20 | 5.8 → 5.5 | 16.6 → 16.6 | 17.3 → 16.9 |
| 760 | Dagger repeat | Preview Dagger | 20 | 5.8 → 5.6 | 16.6 → 16.6 | 16.8 → 16.8 |
| 760 | Dagger repeat | Buy | 20 | 19.7 → 19.7 | 24.6 → 24.9 | 33.7 → 25.9 |
| 760 | Dagger repeat | Remove | 20 | 6.3 → 6.1 | 16.6 → 16.6 | 16.8 → 17.2 |
| 1240 | Dancer's Spear | Preview Dart | 30 | 5.0 → 5.2 | 16.7 → 16.6 | 16.9 → 16.9 |
| 1240 | Dancer's Spear | Preview spear | 30 | 5.2 → 5.5 | 16.7 → 16.6 | 17.0 → 16.9 |
| 1240 | Dancer's Spear | Buy | 30 | 18.2 → 18.2 | 25.1 → 25.2 | 25.5 → 25.8 |
| 1240 | Dancer's Spear | Remove | 30 | 6.2 → 6.2 | 16.7 → 16.6 | 17.4 → 24.4 |
| 760 | Dancer's Spear | Preview Dart | 20 | 5.0 → 5.0 | 16.7 → 16.7 | 17.0 → 16.9 |
| 760 | Dancer's Spear | Preview spear | 20 | 5.2 → 5.5 | 16.6 → 16.6 | 16.8 → 16.9 |
| 760 | Dancer's Spear | Buy | 20 | 17.7 → 20.1 | 24.8 → 25.0 | 25.7 → 33.7 |
| 760 | Dancer's Spear | Remove | 20 | 5.6 → 6.0 | 16.6 → 16.6 | 17.0 → 16.9 |
| 760 | Dancer's Spear repeat | Preview Dart | 20 | 4.9 → 5.2 | 16.7 → 16.7 | 16.8 → 16.9 |
| 760 | Dancer's Spear repeat | Preview spear | 20 | 4.9 → 5.6 | 16.7 → 16.7 | 16.9 → 16.8 |
| 760 | Dancer's Spear repeat | Buy | 20 | 18.2 → 19.7 | 25.3 → 25.3 | 33.4 → 25.9 |
| 760 | Dancer's Spear repeat | Remove | 20 | 6.1 → 6.4 | 16.6 → 16.7 | 16.9 → 25.2 |

## Reproduction

The real testing world ran Foundry 14.371, PF2E 8.7.2 and English. The test browser loaded each package’s assets using local routes and registered templates. The installed module remained at 0.11.2. The startup script pair was identical in both packages. Headless Chrome 159.0.8154.112 used a 1440 × 1000 viewport and an 820 px tall wizard. Each run verified removal of its fixture and a return to five actors.

Follow the [purchase preparation procedure](wayfinder-purchase-preparation.md#repeating-the-comparison) for `gearPreview`. Start with the previous build at 1240 px for 30 cycles per build. At 760 px run the update first, then repeat the pair in reverse order for 20 cycles per build. Both use the 985 results for D. Each profile drops two warm-up cycles.

For the long description, use the same driver with the Weapon filter applied after D. Alternate Dart and Dancer’s Spear. The expected item costs 3 gp, leaving 267 gp. Remove the line after each purchase and verify 270 gp remains. Run the updated package first at 1240 px and the previous package first at 760 px. Repeat at 760 px in reverse order.
