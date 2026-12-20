# Purchase preparation in Foundry

Buying Dagger directly from the preview took 25.8 ms at the median in the 1240 px window, down from 37.3 ms. The p95 fell from 42.3 to 34.0 ms. At 760 px the median fell from 33.7 to 25.2 ms. The comparison measures time from activation. For a long item description the player may still have to scroll to the purchase button.

On December 20, 2026, the [previous cart build](wayfinder-equipment-purchases.md) at `b101964` and the purchase update at `83f8e5e` both used version 0.11.2. The two startup scripts grew by 1,182 bytes combined. The [measurements](wayfinder-purchase-preparation.json) include individual timings, summary statistics, script digests and package hashes.

## From click to render

Preparation includes queuing the command, validating live sources, preparing the price and updating the draft. The timer stops when the app calls render. The profiler verified a single render per purchase on both builds. DOM ready and visible response start at the same click, so these measurements overlap. Each pair shows the previous build followed by the update in milliseconds.

| Width (px) | Purchase | Runs per build | Preparation median | Preparation p95 | DOM ready median | Visible p95 |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 1240 | Quick Add | 30 | 14.5 → 10.6 | 16.1 → 11.4 | 18.6 → 14.4 | 33.8 → 25.6 |
| 1240 | Buy from preview | 30 | 11.9 → 9.2 | 12.9 → 10.5 | 24.5 → 21.0 | 42.3 → 34.0 |
| 760 | Quick Add | 20 | 12.8 → 8.7 | 14.4 → 11.1 | 16.3 → 12.3 | 25.6 → 25.7 |
| 760 | Buy from preview | 20 | 16.3 → 9.0 | 19.8 → 9.9 | 27.8 → 20.2 | 42.2 → 26.1 |
| 1240 | Buy from preview after save | 10 | 12.6 → 9.4 | 14.7 → 12.6 | 27.4 → 21.0 | 45.6 → 42.3 |
| 760 | Buy from preview (repeat) | 20 | 12.7 → 7.9 | 13.9 → 9.8 | 23.1 → 18.3 | 33.7 → 33.5 |

The median preview purchase improved in both 760 px runs. In reverse order it fell from 33.2 to 25.2 ms. The p95 improvement there was less consistent. The original run measured 42.2 to 26.1 ms, while the repeat measured 33.7 to 33.5 ms. Narrow Quick Add preparation fell from 12.8 to 8.7 ms at the median but visible time moved by just 0.5 ms.

The extra 1240 px run with draft saves took 9.4 ms at the median before rendering, down from 12.6 ms. The visible median fell from 41.8 to 25.5 ms. The slower baseline and ten samples limit how much weight to give this comparison.

Removal after editing at 1240 px and removal with a preview open at 760 px had slower p95 results in the main run. At 760 px a repeat changed from 17.0 to 16.9 ms. At 1240 px the repeat changed from 25.6 to 17.1 ms. Neither slowdown held up when the build order was reversed.

## Responses by action

The profiler measured 500 actions per build in the original sequence and another 240 per build in three follow-up cases. No action replaced the wizard shell. Chrome recorded 0 main-thread tasks of at least 50 ms on the previous build and 0 on the update.

| Width (px) | Action | Runs per build | Visible median | Visible p95 | DOM ready median | Long tasks |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 1240 | Quick Add | 30 | 33.2 → 24.5 | 33.8 → 25.6 | 18.6 → 14.4 | 0 → 0 |
| 1240 | Remove after Quick Add | 30 | 16.6 → 16.6 | 25.3 → 17.4 | 5.2 → 5.1 | 0 → 0 |
| 1240 | Increase quantity | 30 | 16.6 → 16.6 | 16.8 → 16.8 | 8.7 → 8.1 | 0 → 0 |
| 1240 | Decrease quantity | 30 | 16.6 → 16.6 | 16.9 → 16.8 | 9.2 → 8.6 | 0 → 0 |
| 1240 | Type a quantity of 3 | 30 | 16.7 → 16.6 | 17.3 → 16.9 | 7.9 → 6.1 | 0 → 0 |
| 1240 | Remove after editing | 30 | 16.6 → 16.6 | 16.9 → 25.4 | 6.0 → 5.3 | 0 → 0 |
| 1240 | Preview Dart | 30 | 16.6 → 16.5 | 25.6 → 16.8 | 5.0 → 5.9 | 0 → 0 |
| 1240 | Preview Dagger | 30 | 24.4 → 16.6 | 25.7 → 25.6 | 5.2 → 6.3 | 0 → 0 |
| 1240 | Buy from preview | 30 | 37.3 → 25.8 | 42.3 → 34.0 | 24.5 → 21.0 | 0 → 0 |
| 1240 | Remove with preview open | 30 | 25.1 → 16.6 | 27.7 → 24.2 | 5.7 → 6.9 | 0 → 0 |
| 760 | Quick Add | 20 | 25.0 → 24.5 | 25.6 → 25.7 | 16.3 → 12.3 | 0 → 0 |
| 760 | Remove after Quick Add | 20 | 16.6 → 16.6 | 16.9 → 17.3 | 4.6 → 4.7 | 0 → 0 |
| 760 | Increase quantity | 20 | 16.6 → 16.6 | 16.8 → 16.9 | 8.1 → 8.3 | 0 → 0 |
| 760 | Decrease quantity | 20 | 16.7 → 16.7 | 17.0 → 16.9 | 8.5 → 8.4 | 0 → 0 |
| 760 | Type a quantity of 3 | 20 | 16.6 → 16.6 | 16.9 → 16.8 | 6.6 → 6.5 | 0 → 0 |
| 760 | Remove after editing | 20 | 16.6 → 16.6 | 16.8 → 16.8 | 5.7 → 5.7 | 0 → 0 |
| 760 | Preview Dart | 20 | 16.6 → 16.6 | 16.8 → 17.2 | 6.1 → 5.9 | 0 → 0 |
| 760 | Preview Dagger | 20 | 16.6 → 16.6 | 16.7 → 16.8 | 5.9 → 6.1 | 0 → 0 |
| 760 | Buy from preview | 20 | 33.7 → 25.2 | 42.2 → 26.1 | 27.8 → 20.2 | 0 → 0 |
| 760 | Remove with preview open | 20 | 16.5 → 16.6 | 16.8 → 25.5 | 7.0 → 6.9 | 0 → 0 |
| 1240 | Preview Dart after save | 10 | 24.7 → 16.6 | 25.6 → 25.5 | 5.5 → 5.7 | 0 → 0 |
| 1240 | Preview Dagger after save | 10 | 24.4 → 16.6 | 25.6 → 25.0 | 5.8 → 5.9 | 0 → 0 |
| 1240 | Buy from preview after save | 10 | 41.8 → 25.5 | 45.6 → 42.3 | 27.4 → 21.0 | 0 → 0 |
| 1240 | Remove with preview open after save | 10 | 25.5 → 16.6 | 31.1 → 16.7 | 6.9 → 7.0 | 0 → 0 |
| 760 | Preview Dart (repeat) | 20 | 16.6 → 16.7 | 16.9 → 16.9 | 5.7 → 4.4 | 0 → 0 |
| 760 | Preview Dagger (repeat) | 20 | 16.5 → 16.6 | 16.8 → 16.9 | 5.9 → 4.5 | 0 → 0 |
| 760 | Buy from preview (repeat) | 20 | 33.2 → 25.2 | 33.7 → 33.5 | 23.1 → 18.3 | 0 → 0 |
| 760 | Remove with preview open (repeat) | 20 | 16.6 → 16.6 | 17.0 → 16.9 | 6.7 → 5.2 | 0 → 0 |
| 1240 | Increase quantity (repeat) | 30 | 16.6 → 16.6 | 16.9 → 17.1 | 9.6 → 9.1 | 0 → 0 |
| 1240 | Decrease quantity (repeat) | 30 | 16.6 → 16.6 | 17.3 → 16.8 | 9.7 → 9.9 | 0 → 0 |
| 1240 | Type a quantity of 3 (repeat) | 30 | 16.7 → 16.6 | 25.5 → 16.9 | 9.1 → 7.2 | 0 → 0 |
| 1240 | Remove after editing (repeat) | 30 | 16.6 → 16.6 | 25.6 → 17.1 | 7.1 → 6.5 | 0 → 0 |

## What changed

The previous build constructed two temporary PF2E characters for a regular purchase. One determined the drafted character's size. The other let PF2E prepare the item for pricing. In a separate instrumented run the preview purchase also spent about 8 ms in the render handler, mainly in the layout work triggered by focusing the cart row. Suppressing focus in a diagnostic run moved the layout cost later and sacrificed keyboard navigation.

- The UI keeps one successful size result. For a drafted character, each purchase reads the current ancestry and heritage documents concurrently, applies the draft choices and compares the serialized actor source and actor class before generating temporary IDs. The comparison ignores the actor modification timestamp and Wayfinder’s saved draft flag. The actual temporary actor still receives its normal input. Changes to the compared material, pack invalidation or a Foundry setting update require a new preparation. Existing characters without drafted selections use the actor's current prepared size. Apply and custom preparers remain independent of this reuse.
- PF2E still prepares the live physical item and checks the price on each purchase. When the configuration adjustment is zero the original price calculation already has the right values. The cart skips comparisons for unrelated items and still requires matching source, price and policy details to stack purchases.
- An explicit grid row lets the wide wizard use the available height. The empty cart uses the same minimum height as an ordinary first item. Larger items can grow and additional lines can scroll. The cart stayed 130 px tall before and after the first Dagger in the 1240 px test and 89 px at 760 px. The first status message still took 24 px of the space above the catalogue at both widths.

## Verification

- At both widths the D and Weapon filter returned 161 items. Buying Dagger from its preview focused the first cart line. Three immediate increases produced four, then a typed five and Tab committed 1 gp. Removing a line moved focus to the surviving Dart. Removing the last item focused review.
- Spending the 270 gp budget disabled purchases. An extra 2 sp triggered the overspent state. Reducing quantity restored purchasing. Rapid preview switching left only Dagger selected. The second preview purchase merged with the existing line, focused it and saved three Daggers for 6 sp. Buying Dancer's Spear with Enter focused the new line and brought the total to 3 gp 6 sp.
- Canceling a level change kept the cart. Applying the level-five wizard produced 27 spells, one Dagger and a receipt, then closed the draft. The existing equipment compatibility warning beyond PF2E 8.4.1 remains. The checks cover this local world.
- Every measured run confirmed actor identity and cleanup back to five actors. The browser loaded the packaged scripts, styles and templates for each build using local routes and registered templates. The installed module and world settings stayed unchanged.

## Repeating the comparison

Use the [Foundry harness prerequisites](wayfinder-responsiveness-0112.md#how-to-repeat-the-measurements) and the same updated profiler for both unpacked packages. The local testing world used Foundry 14.371, PF2E 8.7.2 and English. Each case ran in fresh headless Chrome 159.0.8154.112 with a 1440 × 1000 viewport and an 820 px tall wizard.

```powershell
node tools/foundry-interaction/run-responsiveness-profile.mjs --module-root dist/release/package --mode buy --samples 30 --width 1240 --out .wayfinder-interaction/preparation-buy
node tools/foundry-interaction/run-responsiveness-profile.mjs --module-root dist/release/package --mode gearCart --samples 30 --width 1240 --out .wayfinder-interaction/preparation-cart
node tools/foundry-interaction/run-responsiveness-profile.mjs --module-root dist/release/package --mode gearPreview --samples 30 --width 1240 --out .wayfinder-interaction/preparation-preview
```

Use separate output directories for each build, width and mode. Run the builds consecutively for each case and alternate which goes first. The wide cases ran in the order above, starting with the previous build. The 760 px cases ran in reverse mode order, starting with the update, with 20 cycles each. Discard two warm-up cycles per case.

- `buy` searches for Dagger, then times Quick Add and removal.
- `gearCart` searches for Dagger and adds one outside the timed interval. It then increments to two, decrements to one, commits a typed three and removes the line. The checks include the amount spent, balance, line price and review controls.
- `gearPreview` searches for D, which matches 985 items in this world because search includes the publication slug. It switches to Dart and back to Dagger, buys from the preview and removes the purchase with the preview open. Checks include the selected source, name, price, description, purchase button and cart totals.

The saved-draft case ran before the main comparison, starting with the update. It waited until the actor's draft held one line after each purchase or no lines after each removal, then waited another 200 ms. These waits were outside the measurements. After the main comparison, the 760 px preview and 1240 px cart cases ran again with the previous build first, reversing their original order.

```powershell
node tools/foundry-interaction/run-responsiveness-profile.mjs --module-root dist/release/package --mode gearPreviewSaved --samples 10 --width 1240 --out .wayfinder-interaction/preparation-saved
node tools/foundry-interaction/run-responsiveness-profile.mjs --module-root dist/release/package --mode gearPreview --samples 20 --width 760 --out .wayfinder-interaction/preparation-repeat
node tools/foundry-interaction/run-responsiveness-profile.mjs --module-root dist/release/package --mode gearCart --samples 30 --width 1240 --out .wayfinder-interaction/preparation-cart-repeat
```

The timer starts at a scripted click or quantity edit. A mutation observer waits for the expected state. The profiler records that as DOM ready, waits two animation frames for a paint opportunity and checks the result again. Visible times estimate that opportunity. They exclude physical input and display latency and do not measure autosave completion. Percentiles use nearest rank. With these sample sizes, a small difference at p95 can come from one run. At ten samples p95 is the slowest observed response, so the saved-draft comparison emphasizes medians.
