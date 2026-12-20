# Equipment cart and purchase previews in Foundry

At 1240 px, the p95 time for a typed quantity fell from 42.4 to 17.1 ms. Removing an item while its preview stayed open fell from 42.1 to 18.8 ms. Buying from that preview showed a smaller gain at 1240 px (33.9 to 29.9 ms) and essentially no change at 760 px (25.5 to 25.6 ms).

On December 19, 2026, the [previous search build](wayfinder-equipment-text-search.md) at `987a018` and the purchase update at `adefe6d` both used version 0.11.2. The two startup scripts grew by 5,572 bytes combined. The [measurements](wayfinder-equipment-purchases.json) include individual timings, summary statistics, script digests and package hashes.

## Responses by action

Each pair shows the previous build followed by the update in milliseconds. The profiler measured 500 actions per build. No action replaced the wizard shell. Chrome recorded no main-thread tasks lasting at least 50 ms on either build during these actions.

| Width (px) | Action | Runs per build | Visible median | Visible p95 | DOM ready median | Long tasks |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 1240 | Quick Add | 30 | 36.4 → 24.6 | 38.4 → 25.6 | 25.1 → 12.3 | 0 → 0 |
| 1240 | Remove after Quick Add | 30 | 33.3 → 16.7 | 33.6 → 16.9 | 24.4 → 3.6 | 0 → 0 |
| 1240 | Increase quantity | 30 | 33.3 → 16.6 | 33.9 → 16.9 | 26.4 → 6.9 | 0 → 0 |
| 1240 | Decrease quantity | 30 | 33.3 → 16.6 | 41.6 → 16.8 | 26.8 → 7.1 | 0 → 0 |
| 1240 | Type a quantity of 3 | 30 | 41.2 → 16.7 | 42.4 → 17.1 | 30.6 → 6.3 | 0 → 0 |
| 1240 | Remove after editing | 30 | 33.2 → 16.6 | 33.8 → 16.8 | 24.7 → 5.0 | 0 → 0 |
| 1240 | Preview Dart | 30 | 20.0 → 16.6 | 21.8 → 16.8 | 10.6 → 4.2 | 0 → 0 |
| 1240 | Preview Dagger | 30 | 20.7 → 16.7 | 25.5 → 16.8 | 12.7 → 4.3 | 0 → 0 |
| 1240 | Buy from preview | 30 | 33.3 → 28.7 | 33.9 → 29.9 | 23.2 → 19.2 | 0 → 0 |
| 1240 | Remove with preview open | 30 | 41.8 → 17.5 | 42.1 → 18.8 | 35.3 → 4.8 | 0 → 0 |
| 760 | Quick Add | 20 | 33.8 → 16.8 | 35.3 → 25.4 | 22.9 → 12.3 | 0 → 0 |
| 760 | Remove after Quick Add | 20 | 24.9 → 16.7 | 32.8 → 16.9 | 21.7 → 3.5 | 0 → 0 |
| 760 | Increase quantity | 20 | 33.3 → 16.6 | 33.9 → 16.8 | 23.1 → 6.3 | 0 → 0 |
| 760 | Decrease quantity | 20 | 33.3 → 16.7 | 33.8 → 16.8 | 23.7 → 6.6 | 0 → 0 |
| 760 | Type a quantity of 3 | 20 | 33.2 → 16.7 | 33.4 → 16.8 | 25.3 → 5.1 | 0 → 0 |
| 760 | Remove after editing | 20 | 25.1 → 16.6 | 34.0 → 16.9 | 22.1 → 4.4 | 0 → 0 |
| 760 | Preview Dart | 20 | 16.7 → 16.7 | 16.8 → 16.8 | 9.7 → 4.1 | 0 → 0 |
| 760 | Preview Dagger | 20 | 16.7 → 16.6 | 17.3 → 16.8 | 10.2 → 4.4 | 0 → 0 |
| 760 | Buy from preview | 20 | 25.0 → 25.2 | 25.5 → 25.6 | 18.0 → 17.2 | 0 → 0 |
| 760 | Remove with preview open | 20 | 33.3 → 16.7 | 33.6 → 16.8 | 27.5 → 4.9 | 0 → 0 |

## What changed

A separate instrumented run traced much of the delay on quantity changes to replacing pane contents, focusing new controls and measuring the catalogue again. The old path refreshed five equipment sections for a quantity change, even when the only change was the amount of coin spent.

- Coin edits now update the cart, detail and status sections. The cart matches rows by line ID and keeps equivalent controls, the scroll container and the live announcement connected. A changed price or availability can still replace the detail. Quantities, totals and controls come from the new render.
- Preview selection focuses the row on activation. The committed result controls which row is marked as selected. The catalogue refreshes mounted rows without a synchronous height read when the order, source, search criteria and scroll position still match. A resize observer handles a change in available height.
- Allowance edits, overlapping updates and changes to reviewed purchases can still require a broader render. The purchase command continues to check the source and price. A separate fix isolates configured weapons without a PF2E base item so that one unsupported price cannot break the entire results list.

## Live checks

Both widths passed the following checks outside the timed samples.

- Combining D and Weapon gave 161 results with a working 2 sp Dagger preview. The previous build returned an empty list for this combination in the baseline check. Both builds used D alone for the timed preview comparison.
- Three immediate increases took quantity from one to four. Entering five and tabbing out committed one gold piece. The overlapping increases used the broader render and replaced the field. The subsequent ordinary typed edit retained it. Removing Dagger kept the remaining Dart row connected and moved focus there. Removing the last item moved focus to review.
- Spending exactly 270 gp disabled further purchases. Spending 2 sp more showed the overspent state. Reducing the quantity restored purchasing. Switching rapidly from Dart to Dagger left only Dagger selected. Buying another Dagger merged the line and saved three for 6 sp in the draft.
- Canceling a level change kept the cart. Applying the level-five wizard produced 27 spells, one Dagger and a receipt, then closed the draft. The existing equipment warning about versions beyond PF2E 8.4.1 remains. These checks cover the local fixture.
- Each run checked the disposable actor's identity and verified cleanup back to five actors. The browser loaded each package through local module routes and registered templates. The installed module and world settings stayed unchanged.

## Repeating the comparison

Use the [Foundry harness prerequisites](wayfinder-responsiveness-0112.md#how-to-repeat-the-measurements) and the same updated profiler for both unpacked packages. The local testing world used Foundry 14.371, PF2E 8.7.2 and English. Each case ran in fresh headless Chrome 159.0.8154.112 with a 1440 × 1000 viewport and an 820 px tall wizard.

```powershell
node tools/foundry-interaction/run-responsiveness-profile.mjs --module-root dist/release/package --mode buy --samples 30 --width 1240 --out .wayfinder-interaction/buy-after
node tools/foundry-interaction/run-responsiveness-profile.mjs --module-root dist/release/package --mode gearCart --samples 30 --width 1240 --out .wayfinder-interaction/cart-after
node tools/foundry-interaction/run-responsiveness-profile.mjs --module-root dist/release/package --mode gearPreview --samples 30 --width 1240 --out .wayfinder-interaction/preview-after
```

Use separate output directories for each build, width and mode. Run the builds consecutively for each case and alternate which goes first. The wide cases ran in the order above, starting with the previous build. The 760 px cases ran in reverse mode order, starting with the update, with 20 cycles each. Discard two warm-up cycles per case.

- `buy` searches for Dagger, then times Quick Add and removal.
- `gearCart` searches for Dagger and adds one outside the timed interval. It then increments to two, decrements to one, commits a typed three and removes the line. The checks include the amount spent, balance, line price and review controls.
- `gearPreview` searches for D, which matches 985 items in this world because search includes the publication slug. It switches to Dart and back to Dagger, buys from the preview and removes the purchase with the preview open. Checks include the selected source, name, price, description, purchase button and cart totals.

The timer starts at a scripted click or quantity edit. A mutation observer waits for the expected state. The profiler records that as DOM ready, waits two animation frames for a paint opportunity and checks the result again. Visible times estimate that opportunity. They exclude physical input and display latency and do not measure autosave completion. Percentiles use nearest rank. With 20 or 30 samples, a small difference at p95 can come from a single run.
