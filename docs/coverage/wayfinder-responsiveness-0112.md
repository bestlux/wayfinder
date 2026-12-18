# Wayfinder responsiveness in Foundry

Measured December 18, 2026 in a local PF2E testing world. The comparison uses the packaged 0.11.2 release and the local candidate at `6ad6a86`. The manifest version stayed at 0.11.2. See the [recorded samples and startup script digests](wayfinder-responsiveness-0112.json).

**The biggest change is browsing.** Switching spell previews took 16.9 ms at p95, down from 119.8 ms. Across 30 preview, open and close cycles at 1240 px, the wizard rail was replaced 90 times before and zero times after. Restoring all 313 results mounted 24 rows after the change. The rest remain reachable by scrolling or keyboard.

## Time to a visible response

Each pair goes from release to candidate in milliseconds. The last column is the relative reduction in p95 time. Each timed action runs at 1240 × 820 unless marked 760 px wide.

| Interaction | Runs per build | Median, ms | p95, ms | p95 reduction |
| --- | ---: | ---: | ---: | ---: |
| Preview a different spell | 30 | 116.7 → 16.7 | 119.8 → 16.9 | 86% |
| Open the source filter | 30 | 116.7 → 16.7 | 136.4 → 16.8 | 88% |
| Close the source filter | 30 | 116.7 → 33.3 | 121.8 → 33.5 | 72% |
| Search 313 spells for Briny Bolt | 30 | 58.3 → 41.6 | 60.7 → 42.3 | 30% |
| Restore all 313 spells | 30 | 82.7 → 41.1 | 84.6 → 42.2 | 50% |
| Add a spell | 15 | 75.3 → 41.4 | 112.1 → 42.3 | 62% |
| Remove a spell | 15 | 67.8 → 33.3 | 76.6 → 42.1 | 45% |
| Show all 2,483 equipment results | 30 | 80.5 → 75.7 | 87.5 → 77.8 | 11% |
| Restore 985 policy-eligible results | 30 | 80.9 → 75.1 | 85.5 → 76.7 | 10% |
| Add one Dagger to the cart | 20 | 50.0 → 46.0 | 58.8 → 47.7 | 19% |
| Remove the Dagger | 20 | 41.5 → 33.3 | 42.2 → 41.5 | 2% |
| Change target from level 1 to 5 | 12 | 133.4 → 25.4 | 133.8 → 33.3 | 75% |
| Preview a spell at 760 px | 20 | 116.7 → 16.7 | 117.2 → 16.8 | 86% |
| Open the source filter at 760 px | 20 | 116.9 → 16.7 | 120.3 → 16.8 | 86% |
| Close the source filter at 760 px | 20 | 116.8 → 33.3 | 125.0 → 33.6 | 73% |
| Search for Briny Bolt at 760 px | 20 | 58.3 → 41.5 | 59.2 → 42.3 | 29% |
| Restore all spells at 760 px | 20 | 83.0 → 33.8 | 85.4 → 42.2 | 51% |

- **Changing levels** measures the whole scripted sequence, including frame waits between actions. Going from 1 to 5 took four + presses and four redraws before. One committed selection now does it in one redraw. Time spent opening a native menu or making a decision is excluded.
- **Equipment** uses the existing owner-authorized lump-sum rules. The release starts with the Dagger preview already open. The candidate buys directly from the row. This omits the extra preview click a first purchase previously required. Cart-only edits preserved the wizard rail in all 40 measured operations. Removal improved little at p95. Policy filters remain the slowest individual action measured in the candidate.
- **Spell edits** still redraw the wizard after validation. Preview and filtering keep the surrounding wizard in place. Search keeps the same focused input. Filter clicks run immediately and text input waits 24 ms for more typing.

## Startup and opening the builder

Across six fresh browser sessions per build, Wayfinder requested **248 → 2 JavaScript files** at startup. Their combined uncompressed size was **2,276,809 → 1,954,879 bytes**. The median span between the first script request and last response was 162 → 26 ms under local routing. Playwright adds per-request overhead, so the span cannot predict total world load time.

The median first open of the prepared wizard was 127 → 83 ms over five sessions per build. Fixture setup had already loaded compendiums. A blank level-one draft opened in 458 → 411 ms in a single run per build, too few to establish a trend.

## Correctness checks

Separate live probes exercised the following behaviors in the same Foundry world.

- Two immediate clicks on the same Add button previously left zero saved spells. Now one persists. Two distinct choices both persisted. An explicit step jump won over a delayed Next and an automatic advance.
- The old draft conflict blocked closing the app. Cancel now preserves the local level-two draft. Confirmed reload adopts the saved level-three draft without writing back, then the app closes normally. The probe changed the persisted flag while a save was pending on a disposable actor.
- Arrow, Page Down, End and Home moved through all 313 results. Selecting a spell by keyboard halfway down the list retained its focus and scroll offset. A preview requested during a deliberately delayed redraw showed the last requested spell. Rapid search ended on Carryall. Source filtering narrowed the list to two spells and clearing restored all 313.
- Opening an equipment preview during a policy filter change preserved the selected item and the new 2,483-result count. A target decrease warned about lost spells and equipment review. Pressing Enter on the default Cancel kept level five and the cart.
- The level-five wizard completed Apply at both tested widths with 27 spells, one Dagger, the acquisition receipt and no remaining draft. The narrow equipment pane still requires scrolling to reach review. This check covers that fixture on PF2E 8.7.2. Broader equipment compatibility and release qualification remain separate.
- Every timed run checked its own actor ID and run marker before deletion, verified absence and returned the world to its initial five actors. No module installation or world setting changed.

## How to repeat the measurements

Foundry 14.371, PF2E 8.7.2, English, headless Chrome 159.0.8154.59, 1440 × 1000 browser viewport. Both builds ran through the same local Playwright routes for Wayfinder assets and pre-registered Handlebars templates. All other systems, services, actor persistence and module activity came from the running world.

Use the candidate checkout for both runs. Build the candidate with `npm run build` and `npm run package:artifact`. Supply a disposable test GM through the existing local Foundry harness environment. The profiler requires `FOUNDRY_USER`, the exact `FOUNDRY_INTERACTION_WORLD_ID` and `FOUNDRY_INTERACTION_ALLOW_DESTRUCTIVE=true` for fixture cleanup. The world must have Wayfinder active. Gear tests require actor-owner start attestation, actor-owner recipe choice and lump-sum funding already enabled.

```powershell
node tools/foundry-interaction/run-responsiveness-profile.mjs --module-root dist/release/package --mode spell --samples 30 --width 1240 --out .wayfinder-interaction/candidate-spell
```

Repeat with a fresh output directory per case and point `--module-root` to the unpacked release for the baseline. The series ran `gear` (30), `buy` (20), `level` (12), `spellClick` (15), `spell` (30), then `spell` at 760 px (20). The runner excludes two warm-up cycles per case and one for the level sequence. Each case uses a fresh browser. The release series ran first.

The timer starts at a scripted DOM event. A mutation observer waits for the expected result, then the runner waits two animation frames and checks that the result still holds. This estimates time through a paint opportunity. Physical input delay, display scanout and completion of background autosaves are outside this measurement. Percentiles use nearest rank. With fewer than 20 samples p95 is the maximum, so interpret small differences cautiously.
