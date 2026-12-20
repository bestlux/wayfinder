# Equipment text search in Foundry

On December 19, 2026, the main catalogue search took 25.9 ms at p95 to enter Dagger in a single input event, down from 45.2 ms on the [previous equipment build](wayfinder-equipment-filtering.md). Clearing the search took 32.2 ms, down from 52.7 ms. While typing six letters rapidly, the wait after the last letter fell from 47.5 to 30.4 ms. These results use the 1240 px window.

The comparison uses the packaged baseline at `2837c91` and the update at `9b3643c`. Both have manifest version 0.11.2. Startup still took two script requests, with 437 additional bytes. The [measurements](wayfinder-equipment-text-search.json) include the individual timings, render counts, pilot summaries, package hashes and startup script digests.

## Responses by action

Pairs run from the previous build to this update. Times are in milliseconds. Each build had 400 measured actions across two widths, including 100 weapon-filter actions as a control. The last-keystroke row is a second timing of the same burst. Chrome reported zero main-thread tasks of 50 ms or longer in the timed actions on either build.

| Width (px) | Action | Runs per build | Visible median | Visible p95 | DOM ready median | Long tasks |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 1240 | Enter Dagger in one step | 30 | 42.3 → 22.3 | 45.2 → 25.9 | 37.7 → 17.6 | 0 → 0 |
| 1240 | Clear search | 30 | 48.0 → 26.6 | 52.7 → 32.2 | 33.9 → 11.5 | 0 → 0 |
| 1240 | First letter (D) | 30 | 42.0 → 29.6 | 46.7 → 33.9 | 31.9 → 19.9 | 0 → 0 |
| 1240 | Add the final r to Dagge | 30 | 33.5 → 25.0 | 42.0 → 25.7 | 29.9 → 17.2 | 0 → 0 |
| 1240 | Six letters at 8 ms intervals | 30 | 90.7 → 76.0 | 103.5 → 84.9 | 85.7 → 71.7 | 0 → 0 |
| 1240 | After the last keystroke | 30 | 41.1 → 27.8 | 47.5 → 30.4 | 36.6 → 23.3 | 0 → 0 |
| 1240 | Clear after typing | 30 | 48.4 → 26.9 | 56.6 → 31.8 | 34.1 → 11.7 | 0 → 0 |
| 1240 | Select Weapon | 30 | 25.3 → 25.3 | 33.5 → 33.8 | 19.1 → 19.2 | 0 → 0 |
| 1240 | Clear Weapon | 30 | 25.3 → 25.1 | 33.6 → 33.5 | 11.9 → 12.5 | 0 → 0 |
| 760 | Enter Dagger in one step | 20 | 41.5 → 16.7 | 43.1 → 17.9 | 35.5 → 10.8 | 0 → 0 |
| 760 | Clear search | 20 | 44.6 → 19.7 | 50.4 → 25.1 | 35.4 → 10.2 | 0 → 0 |
| 760 | First letter (D) | 20 | 41.3 → 25.6 | 43.3 → 28.4 | 32.2 → 19.3 | 0 → 0 |
| 760 | Add the final r to Dagge | 20 | 41.3 → 25.4 | 42.0 → 25.6 | 29.8 → 16.7 | 0 → 0 |
| 760 | Six letters at 8 ms intervals | 20 | 83.4 → 67.7 | 84.5 → 74.7 | 77.5 → 63.8 | 0 → 0 |
| 760 | After the last keystroke | 20 | 39.8 → 24.7 | 40.9 → 30.0 | 34.0 → 20.8 | 0 → 0 |
| 760 | Clear after typing | 20 | 42.6 → 19.6 | 50.0 → 25.1 | 34.0 → 10.4 | 0 → 0 |
| 760 | Select Weapon | 20 | 24.3 → 16.8 | 25.6 → 25.4 | 14.1 → 13.5 | 0 → 0 |
| 760 | Clear Weapon | 20 | 24.4 → 24.6 | 25.4 → 25.8 | 9.7 → 10.4 | 0 → 0 |

The profiler requested five 8 ms waits between six input events. Browser scheduling and work can stretch those waits. The whole burst includes this time. The final-key timer starts immediately before the last input event. The 50 bursts across both widths produced 50 render calls before and 50 after. The observer checked for delayed overwrites for another 350 ms outside the timed interval. No measured interaction replaced the wizard shell.

## Why keep a short delay?

Three preliminary runs of 12 bursts each tested the original 24 ms delay, a 12 ms typing delay and no delay between edits and scheduling the next task. The latter two pilots shared the same code except for the timer. The final implementation also handles composition and skips work on unmatched entries earlier.

| Pilot | Whole word p95 | Last key p95 | Total renders |
| --- | ---: | ---: | ---: |
| 24 ms | 108.4 ms | 44.6 ms | 12 |
| 12 ms | 89.0 ms | 35.1 ms | 12 |
| 0 ms | 133.6 ms | 16.7 ms | 72 |

The zero-delay pilot made the final letter fast while slowing down the whole word. The selected policy groups edits for 12 ms. Clearing the field or changing its length by more than one UTF-16 code unit schedules a zero-delay timer. A later edit in the same turn can still cancel it. Source and trait fields, other pickers and discrete filter clicks retain their previous scheduling.

The query is checked before tallying facets. Unmatched entries still contribute to the full level range, and selected filters with zero matches remain available. The one-letter query D still matches 985 entries in this world because search includes the publication slug. The first result changes from Adventurer's Pack to Dagger.

## Live checks

- Clicking Weapon and immediately searching for Dagger used to move focus back to the filter. The update kept focus and the caret at position three with one weapon result. At both widths the six-letter search returned Dagger first, with two results, and clearing restored 985 items.
- Keyboard checks covered ordinary typing, rapid entry of spray pellets, Escape, moving the caret while a result was pending, no matches and recovery. Chrome composition events for D, Da and Dag left the prior results in place until Dagger was committed. This was a simulated composition in Chrome.
- At both widths, keyboard and pointer filters, deep scrolling, Reset and preview overlap passed. The level-five wizard kept the cart on cancellation and applied with 27 spells, one Dagger and a receipt. The existing equipment compatibility warning for PF2E versions beyond 8.4.1 remains. These tests cover the local fixture only.
- All live runs checked the test actor identity and verified cleanup back to the original five actors. The two packages were served to separate browser sessions using local Wayfinder routes and pre-registered templates. The installed module and world settings stayed unchanged.

## Repeating the comparison

Use the [Foundry harness prerequisites](wayfinder-responsiveness-0112.md#how-to-repeat-the-measurements) with the updated profiler for both unpacked packages. The live environment was Foundry 14.371, PF2E 8.7.2, English and headless Chrome 159.0.8154.112 with a 1440 × 1000 browser viewport. The app was 820 px tall.

```powershell
node tools/foundry-interaction/run-responsiveness-profile.mjs --module-root dist/release/package --mode gearBrowse --samples 30 --width 1240 --out .wayfinder-interaction/search-after
node tools/foundry-interaction/run-responsiveness-profile.mjs --module-root dist/release/package --mode gearTyping --samples 30 --width 1240 --out .wayfinder-interaction/typing-after
```

Use fresh output directories for the previous build and for 20 cycles per case at 760 px. Run the two builds consecutively per case and alternate which goes first. Each process uses a fresh browser and discards two warm-up cycles. The timer starts at a scripted input or click. A mutation observer waits for the expected result, then the profiler waits two animation frames and verifies it again. Percentiles use nearest rank. These timings estimate a paint opportunity on this system and exclude physical keyboard and display latency.
