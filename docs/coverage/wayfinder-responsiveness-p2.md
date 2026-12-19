# Wayfinder P2 in Foundry

Measured December 18, 2026. Every pair compares **P0 + P1** at `e2f5eda` with **P2** at `32173d7` on the same machine. Both local packages identify as 0.11.2. The baseline matches the candidate script digest from the [earlier comparison](wayfinder-responsiveness-0112.md). All numbers below come from the new run. See the [recorded samples, counters and package digests](wayfinder-responsiveness-p2.json).

**The clearest timing gain was editing spells.** Adding and removing each saved about 8 ms at the median. Previous and Next also saved about 8 ms at the median on the level-five wizard, with little change in their p95. Choosing Human reached the correct DOM 4.1 ms sooner at the median, yet p95 visible response stayed at 25.6 ms.

**The clearest layout gain was equipment.** In a 760 × 820 window with one Dagger in the cart and the search cleared, the catalogue showed one complete result before and three after. The budget was visible in both builds. The enabled review button moved into view. The check included the entire row and its controls inside each clipping ancestor.

## Visible response

The 22 actions below account for 512 measured responses per build. Times are milliseconds. The DOM column ends when the expected state first appears. The median and p95 columns also include two animation frames. The last column counts Chrome long tasks across all samples for that action. Runs are per build. The app was 1240 × 820 except where marked.

| Action | Runs | Median | p95 | Median to correct DOM | Long tasks |
| --- | ---: | ---: | ---: | ---: | ---: |
| Previous from the spellbook | 30 | 25.2 → 16.7 | 25.7 → 25.7 | 15.0 → 13.0 | 0 → 0 |
| Next to the spellbook | 30 | 33.1 → 25.3 | 34.0 → 33.9 | 20.9 → 18.9 | 0 → 0 |
| Add a spell | 15 | 41.6 → 33.2 | 50.4 → 42.2 | 30.5 → 22.7 | 0 → 0 |
| Remove a spell | 15 | 41.7 → 33.2 | 49.8 → 33.7 | 29.1 → 21.5 | 0 → 0 |
| Choose Human | 20 | 24.5 → 25.0 | 25.6 → 25.6 | 17.3 → 13.2 | 0 → 0 |
| Return to ancestry | 20 | 24.6 → 25.4 | 25.7 → 25.9 | 15.5 → 15.9 | 0 → 0 |
| Clear Human | 20 | 24.4 → 25.3 | 25.7 → 25.7 | 16.1 → 16.2 | 0 → 0 |
| Set level 1 to 5 | 12 | 33.0 → 25.7 | 34.3 → 33.4 | See below | — |
| Add a Dagger | 20 | 55.3 → 55.0 | 71.7 → 61.9 | 38.7 → 37.2 | 2 → 0 |
| Remove the Dagger | 20 | 42.0 → 41.5 | 58.8 → 49.9 | 31.0 → 32.5 | 2 → 0 |
| Show all equipment | 30 | 86.3 → 90.1 | 109.0 → 107.8 | 66.0 → 69.8 | 30 → 30 |
| Restore eligible equipment | 30 | 85.2 → 89.0 | 111.3 → 118.1 | 65.8 → 69.3 | 30 → 30 |
| Preview another spell | 30 | 16.7 → 16.7 | 17.1 → 17.2 | 0.8 → 0.8 | 0 → 0 |
| Open the source filter | 30 | 16.6 → 16.7 | 16.8 → 16.9 | 6.4 → 6.5 | 0 → 0 |
| Close the source filter | 30 | 33.2 → 33.3 | 42.1 → 42.1 | 26.6 → 26.9 | 0 → 0 |
| Search for Briny Bolt | 30 | 42.0 → 41.6 | 42.4 → 42.3 | 27.9 → 27.8 | 0 → 0 |
| Restore all 313 spells | 30 | 41.0 → 41.0 | 42.3 → 42.3 | 27.3 → 27.1 | 0 → 0 |
| Preview another spell at 760 px | 20 | 16.5 → 16.6 | 16.9 → 16.9 | 0.8 → 0.8 | 0 → 0 |
| Open the filter at 760 px | 20 | 16.6 → 16.6 | 16.9 → 16.9 | 6.5 → 6.2 | 0 → 0 |
| Close the filter at 760 px | 20 | 33.3 → 33.3 | 41.9 → 33.7 | 26.4 → 25.4 | 0 → 0 |
| Search at 760 px | 20 | 42.0 → 41.2 | 42.2 → 42.3 | 28.0 → 27.9 | 0 → 0 |
| Restore all spells at 760 px | 20 | 33.8 → 40.8 | 42.2 → 42.1 | 27.2 → 27.1 | 0 → 0 |

- Setting level 1 to 5 includes waiting for the frame before dispatching the change. The individual change event reached the correct DOM in 12.7 → 11.7 ms at the median. Both builds used one level selection.
- Spell search and preview were largely unchanged. Restoring the full list at 760 px took 7 ms longer at the median even though the DOM median and p95 visible response were within 0.1 ms. Frame scheduling makes small differences hard to interpret.
- Equipment policy switching remains the slowest interaction. Across the two filter directions each build recorded 60 long tasks over 60 actions. Restoring the eligible list rose from 111.3 to 118.1 ms at p95. The cart had a better p95 and a similar median. A separate profile of the filter and catalogue update would be useful before changing the renderer.
- Both packages made two startup script requests. Uncompressed JavaScript grew from 1,954,879 to 1,965,907 bytes (+0.56%). This run makes no claim about world load time.

## Character calculations

Each cell is the median number of calls per action over five runs in separate instrumented development sessions. The counters cover `buildWayfinderAppPlan`, `getEffectiveBuildState`, singleton `toPlainDocument`, compendium `getDocument` and app `render`. A compendium lookup can hit a local cache. These counts do not measure network requests.

| Action | Plans | Build states | Singleton conversions | Document lookups | Renders |
| --- | ---: | ---: | ---: | ---: | ---: |
| Previous from the spellbook | 1 → 0 | 12 → 0 | 78 → 0 | 187 → 2 | 1 → 1 |
| Next to the spellbook | 1 → 0 | 12 → 0 | 78 → 0 | 186 → 1 | 1 → 1 |
| Choose Human | 8 → 1 | 98 → 1 | 132 → 1 | 136 → 5 | 1 → 1 |
| Return to ancestry | 0 → 0 | 0 → 0 | 1 → 0 | 4 → 3 | 1 → 1 |
| Clear Human | 2 → 1 | 25 → 1 | 0 → 0 | 3 → 3 | 1 → 1 |
| Add a spell | 4 → 1 | 50 → 1 | 401 → 4 | 928 → 20 | 1 → 1 |
| Remove a spell | 4 → 1 | 50 → 1 | 394 → 4 | 911 → 20 | 1 → 1 |

The tested navigation paths reused the current plan. Each measured edit built one plan. Spell edits eliminated about 99% of singleton conversions. The surrounding wizard still rendered once on these actions. This helps explain why the drop in calculation count was larger than the change in visible latency.

## Longer plans

The longer wizard draft saved 8 ms on Previous at the median. The fighter median barely moved in either direction. With 15 samples, the p95 improvements on Next describe only the slowest sample per build.

These additional runs used the existing `fighter-depth-l1-l20-apply-rerun` and `wizard-depth-l1-l10-apply-rerun` fixtures. Each draft was filled through its target level except starting equipment. After jumping to level-five ability boosts, the probe alternated Previous to the level-five ancestry feat and Next back to boosts. It waited for the correct heading on an animation frame, then one more frame. Compare within each row. This probe used a separate timing loop and did not Apply these drafts.

| Plan and action | Steps | Median, ms | p95, ms |
| --- | ---: | ---: | ---: |
| Fighter, target 20, Previous | 55 | 42.0 → 42.2 | 50.1 → 50.5 |
| Fighter, target 20, Next | 55 | 16.8 → 16.7 | 25.9 → 16.8 |
| Wizard, target 10, Previous | 47 | 50.1 → 42.1 | 51.2 → 50.2 |
| Wizard, target 10, Next | 47 | 16.6 → 16.6 | 25.6 → 16.8 |

## Interaction checks

- The footer retained the first issue shortcut. Opening the remaining decisions list showed the wizard spellbook and starting equipment, grouped by the choice they depend on. The first row took focus. Escape returned focus. A mouse click reached equipment at both widths. At 760 px the Steps control reopened navigation and returned to the spellbook.
- Arrow keys, Page Down, End and Home moved through 313 spells. Choosing halfway down retained scroll position. The last preview request won during a delayed render. Search and filtering restored all 313 results.
- Rapid duplicate clicks persisted one spell, and two distinct clicks persisted both. Explicit navigation won over delayed Next and automatic progression. A conflicting draft paused edits, preserved the local draft on Cancel and reloaded the remote draft without writing it back.
- At both widths the level-five wizard used keyboard quick-add and retained its cart and level after canceling a level decrease. Apply wrote 27 spells, one Dagger and the acquisition receipt, then cleared the draft. This checks a specific PF2E 8.7.2 fixture. The wider equipment compatibility warning remains in place.
- Each disposable actor was matched by ID, name and run marker before cleanup. The world returned to the original five actors. No module installation or world settings changed.

## Method and reproduction

The local testing world ran Foundry 14.371 and PF2E 8.7.2 in English. Headless Chrome 159.0.8154.112 used a 1440 × 1000 viewport. Each profile opened a fresh browser. Playwright routed Wayfinder assets and pre-registered its templates. All other modules, compendiums, hooks and persistence ran in Foundry. The first build alternated between paired profiles. The longer-plan baseline was taken earlier in the same session.

The profiler triggers DOM actions, waits for the expected state and rechecks it after two animation frames. This estimates a visible response opportunity. It excludes physical input, human decisions and display latency. Each timing profile discarded two warmups, except one for level changes. The compact test measured geometry once. Percentiles use nearest rank, so p95 is the slowest sample when there are fewer than 20. These are repeated actions on a single machine with warmed compendiums.

Use the P2 profiler for both builds. Prepare each checkout with `npm run build` and `npm run package:artifact`. Follow the [existing Foundry fixture prerequisites](wayfinder-responsiveness-0112.md#how-to-repeat-the-measurements), with a disposable test GM and explicit fixture cleanup authorization. Use a fresh output directory for each run.

```powershell
node tools/foundry-interaction/run-responsiveness-profile.mjs --module-root dist/release/package --mode navigate --samples 30 --width 1240 --out .wayfinder-interaction/p2-nav
```

The other packaged modes are `spellClick` (15), `ancestry` (20), `level` (12), `buy` (20), `gear` (30), `spell` (30 wide and 20 at 760 px) and `compact` (one at 760 px). For call counts, use `--instrument-dev --module-root . --samples 5` against each built checkout for `navigate`, `ancestry` and `spellClick`. The extra depth and interaction probes were separate from the profiler.
