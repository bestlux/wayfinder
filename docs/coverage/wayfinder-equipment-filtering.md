# Equipment filtering in Foundry after P2

On December 19, 2026, switching between 985 eligible items and the full 2,483-item catalogue took about 26 ms at p95, down from 117 ms on [P2](wayfinder-responsiveness-p2.md). Chrome reported 155 long tasks across the 250 measured actions on P2 and zero across the same 250 actions on the updated build. No measured action replaced the wizard shell on either build.

The comparison uses the packaged P2 build at `ed18f7f` and the candidate at `57136e3`. Both use manifest version 0.11.2. The [individual timings and package hashes](wayfinder-equipment-filtering.json) include the startup script digests. The two startup requests grew by 2,457 bytes in total.

## Response times

Each pair runs from P2 to the candidate. Timings are in milliseconds for a 1240 × 820 window unless marked 760 px wide. The count is per build. Long tasks are browser tasks of at least 50 ms during the measured intervals. A response can span multiple short tasks.

| Action | Samples | Visible median | Visible p95 | DOM ready median | Long tasks |
| --- | ---: | ---: | ---: | ---: | ---: |
| Show all 2,483 items | 30 | 95.9 → 24.7 | 117.4 → 25.7 | 74.5 → 13.8 | 30 → 0 |
| Restore 985 eligible items | 30 | 96.4 → 24.7 | 116.7 → 25.8 | 74.2 → 13.2 | 30 → 0 |
| Show 161 weapons | 20 | 69.0 → 24.9 | 84.3 → 33.5 | 47.4 → 18.9 | 7 → 0 |
| Clear the Weapon filter | 20 | 96.4 → 25.3 | 115.6 → 33.8 | 73.8 → 12.9 | 20 → 0 |
| Search for Dagger | 20 | 79.2 → 42.8 | 92.3 → 46.3 | 72.4 → 38.2 | 7 → 0 |
| Clear the search | 20 | 92.4 → 49.8 | 108.9 → 54.4 | 46.7 → 35.4 | 4 → 0 |
| Show all items at 760 px | 20 | 60.9 → 16.6 | 73.0 → 16.8 | 49.2 → 10.1 | 13 → 0 |
| Restore eligible items at 760 px | 20 | 61.0 → 16.6 | 70.8 → 16.9 | 48.8 → 9.9 | 12 → 0 |
| Show all items with preview | 15 | 102.5 → 25.3 | 125.8 → 33.7 | 79.3 → 14.1 | 15 → 0 |
| Restore eligible items with preview | 15 | 101.5 → 25.3 | 120.1 → 33.3 | 79.2 → 12.9 | 15 → 0 |
| Add a Dagger | 20 | 57.2 → 45.4 | 65.4 → 52.5 | 39.2 → 29.9 | 2 → 0 |
| Remove the Dagger | 20 | 42.1 → 33.3 | 50.6 → 41.6 | 35.1 → 29.1 | 0 → 0 |

Clearing search still took the longest at p95. Search retains the existing delay that groups keystrokes. The Dagger query returned two results.

## What cost time

A CPU profile pointed to layout reads during row measurement and visible range calculation, DOM replacement and focus restoration. A separate Chrome Performance metrics run measured the following page-wide averages across 24 policy switches per build, including four warm-up switches. These counters describe work across the page and should not be added to the timings above.

| Per switch | P2 | Candidate |
| --- | ---: | ---: |
| Style recalculations | 31.00 | 13.08 |
| Style recalculation time | 77.85 ms | 9.98 ms |
| Layout passes | 7.29 | 2.13 |
| Layout time | 3.41 ms | 0.93 ms |
| Script time | 2.86 ms | 1.46 ms |

Wayfinder now keeps the filter buttons in place when the structure and item preview match. It updates labels, counts and accessibility state from the fresh template. Foundry still replaces changed panels and previews. The catalogue reuses matching rows, measures with a persistent probe, reads scroll geometry together and mounts fewer offscreen rows. A separate switch probe retained all 11 mounted rows on the candidate and 6 of 29 on P2. Source discovery also stops scanning an index when it finds equipment and continues to read live source state. The paired builds measure the combined effect of these changes.

## Correctness and scope

- After Reset, re-enabling the eligibility filter now returns 985 items. P2 stayed at 2,483 because the stored all-items selection took precedence. The same fix applies to the Titan Mauler filter, which was not separately exercised in Foundry.
- At both widths, keyboard navigation reached item 985 and returned to item 1. Switching filters while previewing an item preserved the preview and expected count. The live checks also covered source controls, no results, a new search and cart edits.
- At 760 px, three complete catalogue rows, the budget and the enabled review button were visible. Cancelling a level change kept choices. Applying a level-five wizard at both widths produced 27 spells, one Dagger and a receipt.
- The harness verified disposable actor identities before cleanup and returned the world to its original five actors. It routed Wayfinder assets and templates in each browser session. The installed module and world settings stayed unchanged.

## Repeating the comparison

Use the [local Foundry harness prerequisites](wayfinder-responsiveness-0112.md#how-to-repeat-the-measurements) and the candidate profiler for both unpacked packages. The running world used Foundry 14.371, PF2E 8.7.2 and English. Headless Chrome 159.0.8154.112 ran at 1440 × 1000. Each case used a fresh browser and discarded two warm-up cycles. The order of builds varied across cases.

```powershell
node tools/foundry-interaction/run-responsiveness-profile.mjs --module-root dist/release/package --mode gear --samples 30 --width 1240 --out .wayfinder-interaction/gear-after
```

Use a new output directory per case. Repeat with `gearBrowse` and `buy` for 20 cycles each, then `gear` at 760 px for 20 cycles. For the additional 15-cycle preview check, a local variant of `gear` opened the first item preview before the warm-ups. The browser counters and reset probes were separate diagnostics.

The timer starts at a scripted DOM event. A mutation observer records when the expected result appears. The visible estimate waits two animation frames and checks the result again. This measures a paint opportunity on one local system and excludes physical input and display latency. Percentiles use nearest rank. At 15 samples, p95 is the maximum.
