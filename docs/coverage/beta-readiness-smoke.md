# Beta Readiness Foundry Smoke

Last updated December 20, 2026.

This is the launch-readiness live smoke layer for Wayfinder. It complements unit tests by exercising the built module inside a real Foundry world against live PF2E compendia.

## Harness

Run from the repo root after `npm run build`:

```powershell
$env:FOUNDRY_USER = "<local Foundry user>"
$env:FOUNDRY_PASSWORD = "<local password if needed>"
$env:FOUNDRY_SMOKE_ALLOW_DESTRUCTIVE = "1"
$env:FOUNDRY_SMOKE_WORLD_ID = "<expected local world id>"
npm run smoke:foundry
```

To pass harness arguments through npm on this machine, use an extra separator:

```powershell
npm run smoke:foundry -- -- --list
npm run smoke:foundry -- -- --case wizard-l1-l5-apply-rerun
npm run smoke:foundry -- -- --free-archetype on --case free-archetype-fighter-archer-dedication
npm run smoke:foundry -- -- --campaign-feat-sections ancestry-paragon --case ancestry-paragon-fighter-l1-l5-apply-rerun
npm run smoke:foundry -- -- --gradual-boosts on --case gradual-boosts-fighter-l1-l5-apply-rerun
```

The harness:

- Logs into the local Foundry world at `FOUNDRY_URL` or `http://localhost:30000`.
- Creates disposable actors with the `WF Smoke Harness` prefix.
- Builds drafts from live PF2E compendium options.
- Applies through Wayfinder's normal apply lifecycle.
- Verifies actor level, duplicate source IDs, native dialog count, draft cleanup, and rerun pending steps.
- Deletes fixtures by default only when `FOUNDRY_SMOKE_ALLOW_DESTRUCTIVE=1` and `FOUNDRY_SMOKE_WORLD_ID` matches the connected world. Use `--keep-actors` for non-destructive local debugging.
- Can temporarily force PF2E's Free Archetype world setting to `on` or `off` only under the same destructive/world guard, verifies the prepared PF2E state, and restores the original value in `finally`.
- Writes JSON and Markdown artifacts under `.wayfinder-smoke/`, which is intentionally gitignored.

Credentials are local environment variables only. Do not commit Foundry user names, passwords, storage state, or world-specific secrets.

Foundry 14.366 replaced the legacy user `<select>` on the world login screen with a username autocomplete input. The harness accepts both forms so it can verify the current stable release without dropping compatibility with earlier Foundry 14 builds.

The companion static class audit checks the maintained smoke matrix against the local PF2E class pack inventory:

```powershell
npm run audit:classes
```

## 2026-12-20 Wayfinder 0.12.0

The release candidate `57d9d4cfc734610fcca43c1f76bdfedc8ea5f85c` passed all 2,955 tests in 231 suites, including the long-preview keyboard, wrapping and scroll checks. Formatting, lint, generated files, build, policy checks and both strict TypeScript checks passed.

The isolated installation used [Foundry 14.371](https://foundryvtt.com/releases/14.371) and [PF2E 8.7.2](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.7.2). The [system manifest](https://github.com/foundryvtt/pf2e/releases/download/pf2e-8.7.2/system.json) requires and verifies 14.371. The audit of tagged PF2E 8.7.2 class data still reports two classes without maintained scenarios, Necromancer and Runesmith, for 27 of 29 covered. The physical-grant gate passed against clean PF2E 8.4.1 source at `bf1502676d863c73d67fd615af78c73ff908c10f`. No fresh 8.4.1 runtime test was performed.

The Wizard level 1–5 Apply and rerun passed before the full coordinator run. In `.wayfinder-smoke/release-0120-preview`, all eleven suites passed. These covered 55 executions across 54 distinct character scenarios, a failed Apply and retry, GM and owner roles, English and Simplified Chinese, seven focused cases and fifteen aggregate checks. The served module manifest and 265 JavaScript files matched the commit. A fresh GM session verified the same party, nine protected settings and locale after cleanup. The isolated world was shut down and the temporary data directory removed.

The [purchase access comparison](wayfinder-purchase-accessibility.md) covers the packaged build in the local testing world. Across three items and two window widths, the price and purchase button were visible together in all 18 sampled positions, up from three. The 1,120 timed actions cover previews, purchases and removals. The main gain is reaching Buy without scrolling.

The [release workflow](https://github.com/bestlux/wayfinder/actions/runs/50686623705) published [Wayfinder 0.12.0](https://github.com/bestlux/wayfinder/releases/tag/v0.12.0) from the qualified commit on the first attempt. The public ZIP matched the qualified ZIP byte for byte, SHA-256 `8620b96536d996467770f59f2c61c9765bcf48211772291e3678a5bc6aea4f1f`. The archive passed integrity and content checks for all 318 entries. The latest, versioned, embedded and qualified manifests matched. The Foundry dry run and registration both succeeded. The [Foundry listing](https://foundryvtt.com/packages/wayfinder-pf2e) showed 0.12.0 with the versioned manifest and verified build 14.371.

## 2026-11-20 Foundry 14.370 and PF2E 8.7.1

The [Foundry stable release](https://foundryvtt.com/releases/14.370) and [PF2E 8.7.1](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.7.1) work together. The installed PF2E manifest specifies a minimum of 14.361, verifies 14.370 and supports generation 14. Wayfinder retains its existing support floors of Foundry 14 and PF2E 8.4.1. The physical-grant source audit remains pinned to PF2E 8.4.1.

Published 0.11.1 was installed from the public ZIP in a disposable local world. All 304 installed files matched the archive, SHA-256 `8692dfa54eadc75fadedccb6a6ac0063bab07684390a12309509e453d7783b98`. On 14.370 / 8.7.1, the Fighter, Commander, Thaumaturge and Wizard level 1–5 cases passed, along with the existing-character Wizard advancement case. Wizard Dedication's new school selection produced one native school grant and an empty rerun. The indexed and loaded compendium records agreed, and the Feybound Faun ancestry and Horned Faun heritage resolved in the picker.

Two saved level-up selections were reconstructed from tagged PF2E 8.6.1 records and opened on a real level-1 Fighter in 8.7.1. Wizard Dedication correctly requested its new school. Hedge Mage Dedication's new conditional skill and rank placed it outside guided coverage. Published Wayfinder rejected the feat after recording an Apply attempt, leaving the actor unchanged and the saved pick locked. The candidate rechecks the selected entry after confirmation and before recording an attempt. Existing partial attempts retain their recovery protections.

The corrected Absalom Street Preacher background offers Constitution or Wisdom and a free boost. Its longstanding native Pilgrim's Token chain exposed a separate creation failure on 0.11.1. The live actor had already received the token when the starting-equipment check rejected it. The candidate recognizes that exact background and directs the player to the native sheet before Apply. Wizard Dedication was also tested with Acolyte to isolate its spell-school behavior.

Both fixes passed live on 0.11.2. The saved Hedge Mage pick could be replaced with Intimidating Strike after confirmation, with no recovery marker or actor changes. With Absalom Street Preacher, the otherwise-complete draft displayed the native-sheet handoff and disabled Apply. Actor data, inventory and coin matched the pre-render snapshot. A non-GM owner also opened Wayfinder from the character sheet and used the changed background boost controls. The compatibility probes and public baseline results are recorded locally under `.tmp/compat-20261120/` in the primary checkout.

Candidate `95b1ba54e798abf90802fc097ce77ba16c505d49` passed all 2,843 tests across 220 suites, formatting, lint, generated-file checks, build and both strict type checks. One keyboard-focus assertion failed during an earlier run alongside a live browser test. Its four-test suite and the entire check passed on rerun. The release-only audit passed against the clean PF2E 8.4.1 source pin `bf1502676d863c73d67fd615af78c73ff908c10f`. Comparison of the tagged PF2E sources found no changes to the 29 class records, Character Wealth journal or reviewed implements between 8.6.1 and 8.7.1. No 8.4.1 world was run for this release. The class audit still has no maintained Necromancer or Runesmith runtime scenario.

The final live run in `.wayfinder-smoke/compat-0112-final-3` passed all eleven suites, covering 55 character executions across 54 unique scenarios, seven focused cases, both locales and all fifteen aggregate checks. Foundry served the exact candidate manifest and 255 JavaScript files. The acquisition tracer handed the GM login between separate browser sessions, and the equipment cleanup preserved the world’s decision store. An independent GM login after the run confirmed the original party, all nine protected settings and the locale matched their pre-test values.

The tag workflow published [Wayfinder 0.11.2](https://github.com/bestlux/wayfinder/releases/tag/v0.11.2) from the qualified commit. CI passed 2,828 tests and skipped 15. All three jobs succeeded on the first attempt, including the Foundry dry run and registration. The public ZIP matched the qualified ZIP byte for byte, with SHA-256 `86c1b7f50fe2feb7e5c883acf71bd5bc949d974e9b094389369081755a251777`. All 304 entries matched the candidate after packaging. The latest, version-specific, embedded and qualified module manifests matched. Foundry listed 0.11.2 with its version-specific manifest and verified build 14.370. [Release workflow](https://github.com/bestlux/wayfinder/actions/runs/44822744359) · [Foundry listing](https://foundryvtt.com/packages/wayfinder-pf2e)

## 2026-10-14 Issue 47 Thaumaturge implements

First Implement at level 1 and Second Implement at level 5 now support Amulet, Bell, Chalice, Lantern, Mirror, Regalia, Tome, and Wand through sixteen reviewed native grant profiles. Their physical items remain free, quantity one, and bound to their exact native provenance. Weapon and Shield are named with explanations of the additional physical-item selection and grant tracking they require. Censer, dedication origins, level-7 adept choices, and later implement progression remain outside this scope.

Changing a reviewed implement refreshes native authority and invalidates equipment review while preserving the cart, economic baseline, acquisition identities, and unrelated choices. Wand damage changes preserve both implement ancestors. Apply recovery can reconstruct an interrupted owned selector with its original identity and canonical rules, retaining native descendants across uncertain writes; foreign, preexisting, duplicate, or colliding graphs still reject. The bounded PF2E 8.6.1 native Esoteric Lore Apply profile preserves legacy manual Lore behavior and existing Lore items.

Clean candidate `b620cc2b5cff4b84de739e9c3d3b2e3ca683ecc2` passed `npm run check`: 220 suites / 2,841 tests, formatting, lint, generated-script parity, build, policy reports, and both strict TypeScript checks. The exact clean PF2E 8.4.1 source pin `bf1502676d863c73d67fd615af78c73ff908c10f` passed the release-only physical-grant gate. The class audit retains its existing 27/29 coverage, with Necromancer and Runesmith gaps. Independent reviews found and verified corrections to stale reviewed authority, picker evidence selectors, and canonical selector rules during recovery; final code and evidence reviews were clean.

The installed run in `.wayfinder-smoke/issue47-0111-focused-release-candidate` passed all 22 cases on Foundry 14.367 / PF2E 8.6.1 / Wayfinder 0.11.1. It covered all eight first and second implements, autosave/manual Save Draft and cold reopening, UI Apply and empty rerun, five injected failures across four write boundaries, first-origin native-after recovery, reviewed Amulet-to-Bell invalidation, and all three Wand damage choices with actual benefit/action ancestry. Weapon/Shield/Censer explanations passed keyboard and search checks. All 260 observed HTTP assets matched immutable candidate bytes without routing. Ten console errors were the exact expected injected-failure notifications; there were no unexpected browser errors, asset failures, or cleanup failures. Independent audit reconstructed native graph and manifest item identities for every case.

Full WF-080-51 qualification in `.wayfinder-smoke/wf51-0111-issue47-release-candidate` passed all eleven children, 55 character executions / 54 unique scenarios, seven focused cases, both locales, and fifteen aggregate rows. Its 256 local/served asset bindings match the candidate. The fresh `.wayfinder-smoke/issue47-release-final-boundary.json` independently confirmed the original party source hash, protected policy/settings, PF2E variants, and locale restored, with no page errors or remaining fixtures. Earlier runs that exposed recovery defects or the smoke contract's incorrect empty-manifest expectation remain diagnostic; the final contract verifies the actual free native line/entry mappings and rejects synchronized manifest tampering.

Qualified packaging in `dist/qualified-release` emitted 304 entries with ZIP SHA-256 `8692dfa54eadc75fadedccb6a6ac0063bab07684390a12309509e453d7783b98`. Independent Python audit verified every entry against immutable Git blobs, all CRCs, archive boundaries, notices, exclusions, manifests, release notes, evidence/policy/generated-script digests, child results and logs, focused outcomes, and final boundary. Reports are under `.wayfinder-smoke/issue47-independent-audit`.

Tag `v0.11.1` and [release workflow `38657315358`](https://github.com/bestlux/wayfinder/actions/runs/38657315358) published that exact candidate. Attempt 1 stopped before publication when an unchanged equipment browser test exceeded its 20-second timeout. Independent review confirmed its executed code was unchanged; the exact local suite passed 4/4, with that test taking 550ms. The same-candidate second attempt passed all three jobs, including CI's 2,826 passed / 15 skipped tests, Foundry dry run, and actual registration. No code or tag changed between attempts.

Anonymous public downloads and a separate independent public audit verified all 304 public ZIP entries, identical qualified/versioned/latest/embedded manifests, provider asset digests, package report, and release notes. Fresh Foundry origin HTML lists 0.11.1 first with its version-specific manifest and verified Foundry 14.367; the web index was stale. Public bytes match the qualified ZIP hash above. Remote master, the peeled tag, and workflow head matched at publication. Public artifacts are in `.wayfinder-smoke/issue47-public-verification/attempt-1792022917945`.

[Issue #47's resolution comment](https://github.com/bestlux/wayfinder/issues/47#issuecomment-6181284756) and completed closure followed public verification. The isolated server was stopped and both copied license files removed; the primary Foundry process and its preexisting rewritten manifest were preserved. This evidence record advances master after the immutable release tag.

The exact reported Foundry 14.368 / PF2E 8.5.1 pair was not rerun; 8.5.1 source fixtures are covered separately. PF2E 8.6.1's preexisting Esoteric Lore future skill-increase planning limitation remains outside this fix: a new actor can see an invalid future Lore increase, and an existing native level-1 actor can spend an unnecessary increase at level 3. Qualification uses ordinary skill increases and does not claim to resolve that planning behavior.

## 2026-10-14 Issue 46 Equipment comparison previews

Starting Equipment now shows localized weapon damage and shield AC when raised in catalogue rows and detail facts. Comparison facts come from compendium indexes: browsing does not hydrate every result or calculate an actor's Strike damage. Striking is applied only to a qualified single-die source; multi-die weapons, flat bomb damage, persistent and splash effects, additional rules, alternate forms, and unsupported sources retain conservative summaries or fallbacks. Automatic Bonus Progression has separate explanatory copy. English/Chinese labels, accessible row names, narrow layouts, enlarged text, and virtual-list geometry are covered.

Current PF2E 8.6.1 qualification exposed two Apply incompatibilities. Required nullable ancestry boost fields now clear with `null` when the native schema requires it, retaining legacy deletion behavior for older source-shaped systems. Commander's exact native Warfare Lore rule contributes its current-level preparation expectation; manual progression and unrelated rank-drift rejection remain intact. Installed Wizard and Commander creation and incremental 1-to-5 Apply/rerun cases passed. Nine nonpersistent native Commander observations at levels 1, 2, 3, 5, 6, 7, 14, 15, and 20 matched ranks 1, 1, 2, 2, 2, 3, 3, 4, and 4. Independent data, UI, ancestry, and Commander reviews were clean after corrections.

Clean candidate `d8770584b00f9a2d658f1445f906d7000bd9dae7` passed `npm run check`: 214 suites / 2,555 tests, formatting, lint, build, generated-script synchronization, policy reports, and strict TypeScript checks. The unchanged clean PF2E 8.4.1 source pin `bf1502676d863c73d67fd615af78c73ff908c10f` passed the release-only physical-grant gate. The class audit retains its existing 27/29 coverage, with Necromancer and Runesmith gaps.

Installed feature and WF-080-51 qualification used a separate loopback-only Foundry 14.367 / PF2E 8.6.1 world and the installed candidate. The focused run in `.wayfinder-smoke/issue46-focused-installed-0110-qualified-candidate` passed 49/49 checks and independently matched all 291 actual HTTP asset bodies to immutable candidate bytes before and after testing, without routing. It covered seven core equipment examples, four special source cases through indexes, English/Chinese at 1240, 980, and 760px, 200% text, a short 760-by-800px window, scrolling to preview/cart controls, accessible comparison labels, and separate ABP preview copy. Browsing preserved inventory, currency, draft selections, and acquisition identities. This does not claim a physical screen-reader session or that every existing footer caption fits the short enlarged-text viewport.

Full WF-080-51 qualification in `.wayfinder-smoke/wf51-0110-issue46-qualified-candidate` passed all eleven children: 55 character executions / 54 unique scenarios, seven focused cases, both locales, and fifteen aggregate rows. The isolated world included a stable byte-matched copy of installed Battlezoo 2.9 for the maintained supplemental equipment cases. Earlier runs that exposed Commander incompatibility or lacked that prerequisite are diagnostic, not release evidence. A fresh post-test read-only check in `.wayfinder-smoke/issue46-final-boundary.json` confirmed the original party source hash, all five protected equipment/PF2E setting hashes, and original locale, with no browser errors or remaining fixtures.

Two independent, sequential full equipment profiles used instrumentation and routed candidate assets with independent Git-byte checks. Each passed 840 measured interactions plus 56 warmups, with zero failures. Overall p95 was 51.1 / 49.3ms; the highest action-width p95 was 64.2 / 61.6ms, below the unchanged 75ms limit. Maximum measured DOM count was 798, below 850. Loading, index-only browsing, result-window geometry, rapid scrolling, genuine enrichment failure/recovery, and cleanup gates passed. The current core corpus contains 5,913 indexed records, 2,839 qualified level-5 records, and 1,149 default-shelf records. Rebaselining preserves the exact 36-ID shelf prefix and raises only the stale non-result chrome pin from 416 to the actual 424 measured for both published 0.10.5 and the candidate; row and total limits remain 12 and 850. Combined raw evidence is `.wayfinder-interaction/issue46-0110-equipment-evidence.json`.

Qualified packaging in `dist/qualified-release` emitted 300 entries with ZIP SHA-256 `c92c181e87fa4ef32bcbbcbc087ead77da73cdbfac7b556ea834aff010cde307`. Independent audit checked every entry against immutable Git blobs, archive structure and CRCs, notices and exclusions, metadata and policy/evidence digests, every WF51 child result/log binding, 252 WF51 served files, focused installed provenance, and both raw performance runs. Evidence is under `.wayfinder-smoke/issue46-0110-independent-audit`.

Tag `v0.11.0` and [release workflow `38619652635`](https://github.com/bestlux/wayfinder/actions/runs/38619652635) published that candidate on the first attempt. All three jobs passed, including CI's 2,540 tests passed / 15 browser tests skipped, Foundry dry run, and actual registration. Independent anonymous downloads verified identical qualified/versioned/latest/embedded manifests, the ZIP hash and all 300 entries, provider asset digests, package manifest, legal documents, and release notes. Remote master, the peeled tag, and workflow head matched at publication. Fresh [Foundry origin HTML](https://foundryvtt.com/packages/wayfinder-pf2e) confirmed 0.11.0 with its version-specific manifest and verified Foundry 14.367.

The owned test server was stopped and its copied license file removed after verification. The primary Foundry server and its pre-existing rewritten manifest were preserved. The release was pushed directly from the isolated candidate worktree; this evidence record advances master after the immutable release tag. Issue #46 remains open; no issue comment or closure was part of this authorization.

## 2026-10-07 Issue 44 follow-up: saved start confirmation

The follow-up reported working outer controls but disabled search, Keep coin, and Confirm inside Starting Equipment, without console errors. Installed 0.10.4 reproduced those symptoms when another owner reopened a saved higher-level attestation, when the world changed from owner confirmation to GM approval, and when a GM reopened after the original confirmer lost ownership. The backend correctly rejected the old authority; the pane had no matching confirmation gateway. The reporter's role and pane message remain unknown, and Foundry 14.368 was unavailable locally.

The 0.10.5 pane now uses the same narrow start-evidence validator and current authority port as policy resolution. It offers the applicable owner confirmation or GM request/approval without changing an existing recipe, cart, economic baseline, grants, character choices, or acquisition identities. Purchase and retain-all reviews become unreviewed after reconfirmation. Apply recovery locks both setup changes and new approval requests before identity minting or writes. Two production review findings were fixed; a fresh second review was clean.

The earlier issue-44 harness used DOM clicks and synthetic input, so it did not establish pointer access. The new interaction harness uses real Playwright clicks and focused keyboard input, records native disabled/hit states and trusted events, observes actual catalogue projections, and rejects unexpected browser errors. Verified published 0.10.2 and 0.10.3 package bytes were routed through the same world to create a genuinely carried draft, reproduce the blocked shared owner, and recover it with 0.10.5. This supplementary routing evidence is distinct from the installed release qualification below.

Clean candidate `3b6528706a11451d163756039ebe627f11783f43` passed six installed runs on Foundry 14.367 / PF2E 8.5.1 / Wayfinder 0.10.5: ten cases and twelve physical 3-to-4, 3-to-2, and 2-to-1 transitions, with GM-complete and player-only-level-1 controls, coin and retained-item carts, same-window input, Save Draft, and cold reopening. Shared-owner confirmation and actual Apply failure/retry converged to 2,500 copper without a Dagger, or one Dagger of quantity one plus 2,480 copper at level 3. IDs, inventory, and currency were identical across retry. Each run verified 253 actual HTTP asset bodies against immutable candidate bytes with no routing. Artifacts are under `.wayfinder-smoke/issue44-outfitter-installed-0105-*-final`.

The full `npm run check` passed 210 suites / 2,409 tests, including 21 new authority/recovery regressions. One unchanged keyboard-focus timing test failed on the first full run, then passed its focused rerun and the repeated full gate. The class audit retains its existing 27/29 coverage, with Necromancer and Runesmith gaps. The exact clean PF2E 8.4.1 source pin `bf1502676d863c73d67fd615af78c73ff908c10f` passed the release-only physical-grant gate.

Full WF-080-51 qualification in `.wayfinder-smoke/wf51-0105-issue44-followup-candidate` passed all eleven children, 55 character executions / 54 unique scenarios, seven focused cases, both locales, and fifteen aggregate rows on that exact candidate. A subsequent fresh read-only world check independently confirmed all five original actor hashes, all four equipment/PF2E setting hashes, original locale, and the raw judgment-store shape. Fixtures and browser sessions were gone; the original world remained running with 0.10.5 and the module junction still pointing at the primary checkout.

Qualified packaging in `dist/qualified-0.10.5-issue44-followup` emitted 297 entries with ZIP SHA-256 `936e423833285993c40fc5bc1b51d84f0dccceb156e28eae77f5e023e55ff77e`. Independent audit checked immutable Git blobs, archive boundaries and CRCs, notices and exclusions, evidence and policy digests, every child result/log binding, 249 WF51 served files, the six interaction artifacts, and the final world check. Audit evidence is in `.wayfinder-smoke/issue44-0105-independent-audit`.

Tag `v0.10.5` and [release workflow `37695330302`](https://github.com/bestlux/wayfinder/actions/runs/37695330302) published that candidate; all three jobs passed on the first attempt, including CI's 2,394 passed / 15 skipped browser tests and Foundry registration. Independent anonymous downloads verified identical qualified/versioned/latest/embedded manifests, the ZIP hash, package entries, asset digests, release notes, and legal documents. Local/remote master, peeled tag, and workflow head matched at publication. Fresh Foundry origin HTML confirmed 0.10.5 with its version-specific manifest and verified Foundry 14.367.

[Issue #44's follow-up resolution comment](https://github.com/bestlux/wayfinder/issues/44#issuecomment-6048096618) and completed closure followed public verification. Master advances only with this evidence record after the immutable release tag. Foundry 14.368 and the reporter's exact account context are not claimed as tested.

## 2026-10-07 Issue 45 Conditional skill grants during Apply

Hold Mark's selected emblem exposed two divergent projections: preview omitted the feat's source identity, while preparation counted all four predicate-bound skills. The isolated PF2E 8.5.1 source probe reproduced the reported preparation guard in 36 Cleric/Battle Creed/constructed Psychic cases; nine no-mark controls prepared successfully. The guard rejected before character-content writes, while preserving draft choices. Apply-attempt bookkeeping alone did not justify the old partial-application message.

The 0.10.4 projection shares predicate evaluation and canonical source identities across training discovery, preview, and preparation. Active singleton sources are inspected exactly, retained documents remain authoritative, and new feat grants are permitted at their actual later phase. Source and current-rank drift still reject. A review found and corrected a raw-document training-key fallback regression, with an exact PF2E 8.5.1 Martial Disciple probe and a permanent fixture test.

The focused installed matrix in `.wayfinder-smoke/issue45-final-matrix` passed 15 creation cases: standard Cleric, Battle Creed Cleric, and a constructed Psychic, each with a no-mark control and all four Hold Mark choices. Save Draft, fresh reload, real UI Apply, reopen, three injected final-update failures with reload/retry, and 12 retained-mark level-2 Applies passed on Foundry 14.367 / PF2E 8.5.1 / Wayfinder 0.10.4. Actual skills matched preview, each selected mark persisted exactly once, and the genuine stale-plan guard preserved the actor and draft. Artisan's separate native Specialty Crafting prompt was answered through PF2E's offered-choice application API, leaving normal item creation intact. All 253 observed installed assets matched local bytes; original actor hashes and temporary policy settings were restored after exact-fixture cleanup.

Retained-character testing also found later training deleting earlier managed Guild Lore. Reconciliation now removes obsolete Lore only within active training slots. The final live level-up cases preserve earlier Lore, and targeted tests retain current-slot cleanup. Failed-attempt and recovery-lock copy now describes unfinished recovery without assuming that character changes occurred.

The reporter's unspecified Psychic choices and Foundry 14.368 were not available locally; neither is represented as an exact reproduction.

The final `npm run check` passed 209 suites / 2,388 tests, formatting, lint, generated-script synchronization, build, policy reports, and both TypeScript projects. The release-only physical-grant source gate passed against the unchanged clean PF2E 8.4.1 pin. The class audit retains the documented Necromancer/Runesmith coverage gaps. Full WF-080-51 qualification in `.wayfinder-smoke/wf51-0104-issue45-candidate` passed all 11 children, 55 character executions / 54 unique scenarios, player permissions, English/Chinese UI, equipment recovery, and all 15 aggregate rows on exact clean candidate `0a9c8a1414ef41a16fb8ac4b06c81ccbc22ab3d9`. A final boundary check verified all five original actor source hashes, settings, and locale unchanged after qualification.

The qualified package is in `dist/qualified-0.10.4-issue45`. Independent audit verified all 297 ZIP entries, archive boundaries and CRCs, immutable Git blobs, notices, exclusions, candidate/evidence bindings, and child result/log hashes. ZIP SHA-256: `00dce0c5a2a7aad9c3322292bea08a20923498b64a3493a0b97b2c571b30198f`.

Tag `v0.10.4` and [release workflow `37656757936`](https://github.com/bestlux/wayfinder/actions/runs/37656757936) published that candidate. All three jobs passed on the first attempt, including CI's 2,373 passed / 15 skipped tests, Foundry dry run, and actual registration. Independent anonymous downloads verified the same ZIP bytes, identical qualified/versioned/latest/embedded manifests, every GitHub asset digest, and matching release notes. The public package report differs only in its two output paths (`dist/release/` versus the qualified directory); all entries and other fields match. Fresh Foundry origin HTML lists 0.10.4 first with its versioned manifest, notes, and verified Foundry 14.367; the web index was stale. Independent evidence is in `.wayfinder-smoke/issue45-independent-audit`.

[Issue #45's resolution comment](https://github.com/bestlux/wayfinder/issues/45#issuecomment-6042960360) and closure followed public verification. The local world remains running with 0.10.4. Master advances only with this evidence record after the immutable release tag.

## 2026-10-05 Issue 44 Equipment recovery after target-level changes

The 0.10.2 UI reproduced the reported equipment lockup after adding or removing draft levels. Reconciliation cleared the policy while retaining the baseline and cart, but activation rejected that retained state; returning to level 1 also showed higher-level authority controls. These equipment paths were unchanged from the reported 0.10.1 release. The 0.10.3 recovery path rebuilds current policy, recipe provenance, admission, and native grants while preserving acquisition identities and valid shopping intent. Retained purchases receive fresh source facts and prices; unavailable choices are counted for reselection. Apply recovery and class-grant reconciliation journals block retargeting before their evidence can be erased.

Baseline artifacts `.wayfinder-smoke/issue44-retarget-baseline-first` and `.wayfinder-smoke/issue44-retarget-baseline-rest` reproduced all six Guardian coin-only/item transitions: 3 to 4, 3 to 2, and 2 to 1. The final installed probe in `.wayfinder-smoke/issue44-retarget-fixed-final-cacheless` passed all six on clean candidate `a110478161c48c2ca20e8faef6f996f77fb99a98`, Foundry 14.367 / PF2E 8.5.1 / Wayfinder 0.10.3. Actual UI actions, Save Draft, a fresh page reload, equipment re-entry and review, retained character choices, and six real final-update failures followed by UI Apply retries passed. Items, coin, acquisition identities, and currency convergence witnesses had one outcome across retry. All 253 observed installed assets matched candidate bytes without routing. Existing actor hashes, settings, and locale were unchanged after fixture cleanup. Recovered higher-level, level-1, and item-cart panes were visually inspected.

An earlier installed probe passed every behavior but incorrectly marked cached HTTP 304 stylesheet responses as asset failures. The final runner disables cache in its disposable browsers and retains strict response-body checks. Independent review also caught allowance validation using stale item levels; validation now uses the broadest current allowance before automatic assignment from refreshed facts. Both rising and falling source-level regressions pass. The final `npm run check` passed 207 suites / 2,338 tests, formatting, lint, build, generated scripts and policy reports, and both TypeScript projects. One intermediate full run hit an unchanged keyboard focus timing assertion; its isolated four-test rerun and subsequent full gates passed without changes to that test or production focus code. The physical-grant source gate passed against the clean PF2E 8.4.1 pin; the class audit retains the documented Necromancer/Runesmith coverage gaps.

Full WF-080-51 qualification in `.wayfinder-smoke/wf51-0103-issue44-candidate` passed all 11 children, 55 character executions / 54 unique scenarios, GM/player permissions, both locales, equipment acquisition and recovery, and all 15 aggregate rows on that exact candidate and runtime. Cleanup restored actor boundaries and temporary settings. Qualified package evidence is under `dist/qualified-0.10.3-issue44`. Independent audit checked all 297 ZIP entries against immutable Git blobs, ZIP structure and CRCs, required notices, exclusions, manifests, policy/evidence digests, child logs, and all 249 files in the WF51 served inventory. The ZIP SHA-256 is `314dffcfa4955ac9b13fe54f8725496a60226f9a84107b8a68fffb9fdb974ab5`.

Tag `v0.10.3` and [release workflow `37354707455`](https://github.com/bestlux/wayfinder/actions/runs/37354707455) published candidate `a110478161c48c2ca20e8faef6f996f77fb99a98`. All three jobs passed on the first attempt, including the full CI gate (2,323 passed, 15 browser tests skipped), Foundry dry run, and actual registration. Fresh anonymous downloads verified identical qualified/versioned/latest/embedded manifests, public asset digests, release notes, notices, package entries, and the ZIP hash above. Local/remote master, the peeled tag, and workflow head matched at publication. Fresh origin HTML for the Foundry listing confirmed 0.10.3 with its version-specific manifest and verified Foundry 14.367; the web index was stale. Independent local and public audit evidence is in `.wayfinder-smoke/issue44-independent-audit`.

[Issue #44's resolution comment](https://github.com/bestlux/wayfinder/issues/44#issuecomment-6000498659) and closure followed public verification. The local Foundry desktop server was gracefully restarted with its original data path and world arguments to load the candidate; the module junction still points at the primary checkout, and the world remains running with 0.10.3. The reporter's Foundry 14.368 build was not available locally and is not claimed as tested. Master advances only with this evidence record after the immutable release tag.

## 2026-10-05 Issue 43 Spell navigation after autosave

The actual 0.10.1 UI reproduced the reported Witch navigation jump: after leaving cantrips unfinished and choosing a ranked spell, autosave returned to cantrips and displayed a false remote-refresh status. Spell normalization dropped the selection's slug, making the saved draft differ from the local draft. The 0.10.2 sanitizer preserves that metadata; navigation, completion-based advancement, and Apply readiness policy are unchanged.

The final focused probe in `.wayfinder-smoke/issue43-navigation-fixed-f4440858-1a06-4774-8b2f-ec579af112da` passed all 17 checks on Foundry 14.367 / PF2E 8.5.1 / Wayfinder 0.10.2. First and repeated ranked-spell picks, removal, rerender, and reopening retained the deliberately selected pane and saved choices without a false refresh. Completing ten cantrips advanced to an empty ranked-spell group, while required choices still blocked Apply. The fixture reset explicitly cleared the draft before this sequential check. Baseline evidence is in `.wayfinder-smoke/issue43-navigation-baseline-6d3206be-d5ad-4ca4-8224-e96cd713c01f`. Fixtures were removed, and before/after source hashes confirmed existing actors were unchanged. The reporter's Foundry 14.368 build was not available locally.

The exact candidate `5f93a03c82ceddc4929ee10f8f30e76f6e37afd1` passed `npm run check`: 206 suites / 2,311 tests, formatting, lint, generated-script synchronization, build, policy reports, and both TypeScript projects. The physical-grant source gate passed against the unchanged clean PF2E 8.4.1 pin; the static class audit retains the documented Necromancer/Runesmith coverage gaps. Independent code review found no outstanding P0-P2 issue.

Full WF-080-51 qualification in `.wayfinder-smoke/wf51-0102-issue43-candidate` passed all 11 children, 55 character executions / 54 unique scenarios, equipment acquisition, English/Chinese UI, player permissions, recovery, and all 15 aggregate rows on the exact candidate and runtime above. Cleanup restored settings, language, and actor boundaries. The independent package audit verified all 296 archive entries against immutable Git blobs and checked ZIP integrity, manifests, licenses, exclusions, policy/evidence hashes, served bytes, and child logs. The qualified package is under `dist/qualified-0.10.2-issue43`.

Tag `v0.10.2` and [release workflow `37346148108`](https://github.com/bestlux/wayfinder/actions/runs/37346148108) published that candidate. Attempt 1 stopped on four 20-second timeouts in unchanged isolated browser suites. All eight tests in those files passed in a focused local rerun; attempt 2 passed the unchanged tag's full CI gate (2,296 passed, 15 skipped) and all three release jobs, including Foundry dry-run and actual registration. Fresh anonymous downloads verified identical versioned/latest/embedded manifests, release notes, and all public asset digests. The public ZIP matches the qualified ZIP at SHA-256 `034e6b195fe202453bd3f099fa396f0ed21c7f1d420b2748f972e76edeaa2896`. Foundry's public listing binds 0.10.2 to its version-specific manifest and verified Foundry 14.367. [Issue #43's resolution comment](https://github.com/bestlux/wayfinder/issues/43#issuecomment-5999425439) and closure followed public verification. Master advances only with this evidence record after the immutable release tag.

## 2026-09-28 Issue 42 Summoner eidolon spell tradition

The 0.10.1 candidate resolves Summoner spell tradition from the selected eidolon's PF2E rule data and the matching drafted or actor-owned choice. Dragon Eidolon's structured skill/tradition choices no longer fall through to an arcane prose default. Unresolved choices do not generate a guessed spell list. Changing or clearing a tradition keeps the eidolon and invalidates its drafted spells and access notes; replacing the eidolon also invalidates the old tradition choice.

The focused matrix in `.wayfinder-smoke/issue42-focused-fixed` passed all four Dragon traditions on Foundry 14.367 / PF2E 8.5.0 / Wayfinder 0.10.1. Each level-1-to-4 build checked admitted and excluded cantrips and rank-1/rank-2 spells, persisted structured rule selections, the correctly keyed spellcasting entry, owned spell locations, successful Apply, and an empty rerun. The first focused attempt caught a wizard-curriculum picker blocker caused by the new branch dependency; explicit non-curriculum repertoire metadata and an actual picker-blocker regression corrected it before qualification.

The actual Wayfinder UI probe in `.wayfinder-smoke/issue42-ui-results.json` changed arcane to divine, saved and reopened the app with Divine still selected, then changed to primal. It confirmed that the eidolon remained selected, old drafted spells were removed, and all five spell-choice steps followed the saved tradition. The rendered primal cantrip pane was visually inspected. Disposable fixture cleanup passed.

A conflicting existing Wayfinder-managed Summoner entry now blocks readiness and Apply before actor mutation. The user-facing handoff requests GM review of the owned spells and correction of the entry on the actor sheet. A corrected entry with a stale destination key can be reused; this patch does not automatically move or delete previously acquired spells.

The final implementation passed `npm run check`: 206 suites / 2,305 tests, formatting, lint, generated-script synchronization, build, generated policy reports, and both TypeScript projects. Independent reviews were clear, including a follow-up review of the curriculum correction. The physical-grant source gate passed against the unchanged clean PF2E 8.4.1 registry pin. The class audit retains the previously documented Necromancer/Runesmith coverage gaps.

The live existing-character probe in `.wayfinder-smoke/issue42-owned-results.json` first applied a divine Dragon Summoner to level 4, then planned level 5 entirely from the owned eidolon choice. Changing only the fixture's managed entry to arcane produced the expected public Apply compatibility rejection, zero write hooks, and identical actor-source fingerprints. Correcting the entry's actual tradition while retaining its stale key allowed level-5 Apply to reuse the same entry, preserve all 11 original spells, add two distinct spells, and finish with no pending rerun steps. Both temporary equipment settings and the exact fixture were restored/removed successfully.

The exact committed candidate `4d6390ba5c49fc3d2b60488ade97870496315239` passed the full WF-080-51 coordinator in `.wayfinder-smoke/wf51-0101-issue42-candidate`: all 11 children, 55 core executions / 54 unique scenarios, and all 15 aggregate rows. GM/player permissions, both locales, acquisition, Apply recovery, served-script identity, and guarded cleanup passed without candidate drift on Foundry 14.367 / PF2E 8.5.0 / Wayfinder 0.10.1.

Qualified package evidence is preserved in `dist/qualified-0.10.1-issue42`. Independent audit checked all 296 ZIP entries against the immutable candidate, required notices, excluded development files, manifest references, ZIP structure/CRCs, evidence hashes, all child result/log hashes, and served scripts. The ZIP SHA-256 is `fb37d635e5905951519d9722b497031e3cd727ab10fe418a7b7c67124dee92cd`.

Tag `v0.10.1` and [release workflow `36460263532`](https://github.com/bestlux/wayfinder/actions/runs/36460263532) published that exact candidate. All three jobs passed, including the Foundry API dry run and actual registration. Unauthenticated public downloads in `.wayfinder-smoke/issue42-public-release` match the qualified ZIP hash and entry manifest. Versioned, latest, and embedded manifests agree on 0.10.1, its version-specific download, Foundry verified 14.367, and PF2E verified 8.5.0; a fresh public Foundry listing read confirmed the version-specific registration. [Issue #42's resolution comment](https://github.com/bestlux/wayfinder/issues/42#issuecomment-5875459002) and closure followed these checks. The test server was stopped and its on-disk configuration re-read to confirm the original stopped configuration. Master advances only with this documentation record after the immutable release tag.

The reporter's exact Foundry 14.368 / PF2E 8.6.1 combination was not available locally and is not claimed as tested. Relevant Summoner, Dragon, and Angel source data was compared across PF2E 8.4.1, 8.5.0, and 8.5.1; runtime claims above apply specifically to 14.367 / 8.5.0.

## 2026-09-28 Issue 41 feat trait browsing

The 0.10.0 candidate adds searchable Include/Exclude trait controls to class, general, and skill feat pickers, plus a Hide dedications shortcut. It filters the existing admitted option snapshot and preserves the draft and eligibility policy. Player-facing traits remain separate from PF2E internal `otherTags`; custom traits retain readable labels.

Focused Foundry 14.367 / PF2E 8.5.0 / Wayfinder 0.10.0 evidence is in `.wayfinder-smoke/issue41-focused-final`. A disposable level-5 Fighter draft exercised the level-2 class and skill slots and level-3 general slot. The class picker contained 166 choices: including Dedication returned 144 and excluding it retained 22. General and skill panes also matched independently computed expected option sets for inclusion and exclusion. The probe verified active zero-result recovery, the dedicated shortcut, main-search intersection, Include/Exclude state, Escape, button focus after rendering, and focus recovery when removing an active trait hidden by the vocabulary query. Screenshots at 1180 and 760 pixels confirmed that the trait controls remain inside the option-browser column. The existing narrow preview layout is outside this change's scope.

All focused checks passed with zero actor updates, unchanged persisted actor/draft data, no browser page errors, and exact restoration of the original actor IDs after guarded cleanup. Trait-name typing filters the existing DOM without preparing the actor or fetching documents. This is functional evidence, not a statistically qualified performance benchmark.

Independent review found and fixed CSS cascade conflicts and a hidden-row keyboard focus loss. A fresh review confirmed both corrections and found no remaining P0-P2 issue. Automated regressions cover trait normalization and contradictions, AND inclusion/any exclusion, custom traits versus internal tags, facet composition and counts, supported picker lanes, retained prepared selections and suppressed options, view-only action parsing, and the production browser search/focus helper. The static class audit retains the previously documented Necromancer/Runesmith gaps; the physical-grant source gate remains the unchanged exact PF2E 8.4.1 registry pin.

The exact committed candidate `d392301e5d8b91963530c712d6f092a64df1a94d` passed `npm run check`: 202 suites / 2,270 tests, formatting, lint, generated-script synchronization, build, generated policy reports, and both TypeScript projects. The release-only physical-grant source gate passed against the clean pinned PF2E 8.4.1 checkout. The full WF-080-51 coordinator in `.wayfinder-smoke/wf51-0100-issue41-candidate` passed all 11 children, 55 core executions / 54 unique scenarios, and all 15 aggregate rows on Foundry 14.367 / PF2E 8.5.0 / Wayfinder 0.10.0. GM/player permissions, both locales, equipment acquisition, Apply recovery, and guarded cleanup passed without candidate drift.

The same committed candidate also passed the focused three-pane filter probe as a non-GM owner with the Chinese client locale (`.wayfinder-smoke/issue41-player-cn`). All expected option sets, keyboard recovery, zero-result controls, and narrow trait-panel containment passed, with zero actor updates, unchanged persisted actor/draft data, no browser page errors, and exact actor-ID restoration.

Qualified package evidence is preserved in `dist/qualified-0.10.0-issue41`. An independent audit verified all 294 ZIP entries against the committed candidate, required notices, manifest references, excluded development files, child evidence hashes, and the evidence self-hash. The qualified ZIP SHA-256 is `c0a5bb40d8a3e1b6a46d151ef48fe1c40b54486d293ebb396c86a8dd1a67b4ec`.

Tag `v0.10.0` and [release workflow `36457070637`](https://github.com/bestlux/wayfinder/actions/runs/36457070637) published that exact candidate. All three jobs passed, and the Foundry API dry run and actual registration both succeeded. Unauthenticated public downloads in `.wayfinder-smoke/issue41-public-release` match the qualified ZIP hash and entry manifest; versioned, latest, and embedded module manifests agree on 0.10.0, the version-specific download, Foundry verified 14.367, and PF2E verified 8.5.0. A fresh independent HTTP read of the public Foundry listing confirmed 0.10.0 and its version-specific manifest (the web tool's cached page was stale). [Issue #41's resolution comment](https://github.com/bestlux/wayfinder/issues/41#issuecomment-5875047156) and closure followed publication verification. Master advances only with this documentation record after the immutable release tag.

## 2026-09-27 Release 0.9.1 HTTP equipment hotfix

Issue #40 reported `Secure acquisition identity generation is unavailable.` during a blank level-1 Dwarf Fighter's equipment initialization on Wayfinder 0.9.0 / Foundry 14.365 / PF2E 8.5.1. The reporter's browser and connection scheme remain unknown.

An actual Chromium non-secure HTTP origin reproduced the exact error from the unchanged 0.9.0 scripts: `crypto.getRandomValues` was available, while `crypto.randomUUID` and `crypto.subtle` were absent. Direct deterministic identity preparation also failed at `subtle.digest`. The permanent browser regression failed with the reported identity error before rebuilding the fix and passes with the candidate, comparing complete prepared acquisition plans and JSON save/reopen between actual HTTP and HTTPS capability profiles.

The fix centralizes equipment UUID generation, uses 122 cryptographically random bits with UUIDv4 version/variant bits when the native UUID API is absent, and retains a pinned upstream SHA-256 implementation for environments without SubtleCrypto. It preserves canonical JSON, digest prefixes, identity schemas, and native failure propagation. Unit coverage includes absent/throwing entropy, duplicate identity rejection, command initialization without draft mutation on failure, saved identity reuse, native digest rejection, fixed SHA-256 vectors, Unicode, padding boundaries, and differential Node hashes. No weak-random or noncryptographic-digest fallback was introduced.

In the existing testing world on Foundry 14.367 / PF2E 8.5.0, the pre-fix non-GM Dwarf Fighter scenario stalled at equipment initialization over the machine's ordinary HTTP LAN origin (`.wayfinder-smoke/issue40-before-http-live`). The patched HTTP run passed all ten acquisition scenarios (`.wayfinder-smoke/issue40-after-http`): purchases, retain-all, item/currency/final-write recovery, lost acknowledgement, native Dwarf Clan Dagger and Sarangay Head Gem, GM review, post-reload durability, and guarded fixture cleanup. This first patched probe still used the 0.9.0 manifest before the 0.9.1 candidate version bump.

The physical-grant 8.4.1 notice is independent version advice, not the failing crypto path. Its coverage pin and unsupported-route blockers remain unchanged. The reporter's exact Foundry 14.365 / PF2E 8.5.1 combination has not been run locally.

The candidate passed `npm run check`: 200 suites / 2,257 tests, formatting, lint, generated-script synchronization, build, generated policy reports, and both TypeScript projects. The release-only physical-grant source gate passed against the clean pinned PF2E 8.4.1 checkout. `npm run audit:classes` still reports the pre-existing Necromancer/Runesmith coverage gaps (27 of 29 base classes covered); this equipment fix does not expand class support.

The exact candidate `8e086572f4bdc80338fe4117b94243e336715b35` passed the full WF-080-51 coordinator in `.wayfinder-smoke/wf51-091-issue40-candidate`: all 11 children, 55 core executions / 54 unique scenarios, acquisition and equipment suites, both locales, recovery, and all 15 aggregate rows on Foundry 14.367 / PF2E 8.5.0 / Wayfinder 0.9.1. Independent review reported no outstanding P0-P2 findings and verified the pinned SHA-256 implementation, license, generated output, and packaging.

The exact committed 0.9.1 candidate also passed the non-GM Dwarf Clan Dagger recovery and common-purchase retry cases over ordinary HTTP, including post-reload durability and guarded fixture cleanup (`.wayfinder-smoke/issue40-091-http-confirmation`). The first broad HTTP qualification attempt passed 39 baseline cases but failed two rejection checks because the development harness itself calls `crypto.subtle.digest`; that failed result was not used for qualified packaging. The successful full qualification used the browser's secure localhost context, with the separate HTTP probes above covering the compatibility fix directly.

Tag `v0.9.1` and [release workflow `36341073948`](https://github.com/bestlux/wayfinder/actions/runs/36341073948) published that exact candidate. All three jobs passed, including Foundry registration. The unauthenticated public ZIP matches `dist/qualified-0.9.1-issue40` at SHA-256 `6e9e5e8807cafd2d0e940b9144889fa922855415968a19530986bd34f996d9b7`, with 292 entries and the crypto adapter, vendored SHA-256 module, and license included. The versioned, latest, and embedded manifests agree on 0.9.1, the version-specific download, Foundry verified 14.367, and PF2E verified 8.5.0. An independent fresh read of the public Foundry page confirmed 0.9.1 and its version-specific manifest. [Issue #40's resolution comment](https://github.com/bestlux/wayfinder/issues/40#issuecomment-5858638774) and closure followed publication verification. Master advances only with this documentation record after the immutable release tag.

## 2026-09-25 Release 0.9.0 Bloodrager and Vindicator

Issue #7 closed after 0.9.0 shipped Bloodrager and Vindicator through level 5. The other eight PF2E 8.5.0 class-archetype profiles remain in [follow-up #39](https://github.com/bestlux/wayfinder/issues/39) and the [separate expansion backlog](../roadmap.md#parallel-breadth--class-archetypes). Issue #22 was closed after its existing draft-persistence and Apply-readiness behavior passed its six focused suites (189 tests).

On Foundry 14.367 / PF2E 8.5.0 / Wayfinder 0.9.0, `.wayfinder-smoke/issue7-090-direct-incremental-final-20260924` records **12 passing scoped executions**: Standard Barbarian and Ranger; direct and incremental Bloodrager with both traditions; direct and incremental Rising Blood Magic through its level-4 first-rank spell; and direct and incremental Vindicator with both terrain choices. Each successful path verifies forced dedication placement, retained level-4 class feats, training, spell entries and destinations, draft cleanup, no extra native dialogs, and a zero-step rerun. The Vindicator cases additionally verify its deity, focus pool, and persisted terrain.

The same run includes one extra Champion Dedication scenario that times out. An earlier broad run also failed Ancient Elf/Necromancer Dedication with a prepared skill drift. Serving the previous release's unchanged `HEAD` scripts through a local browser route reproduced both failures on PF2E 8.5.0 (`.wayfinder-smoke/issue7-prior-release-extra-probe-20260924`). The candidate initially also rerouted Champion Dedication's deity; that regression was corrected by limiting new generic grant discovery to the exact active profile. The corrected candidate retains the previous release's deity route and timeout. These two extra scenarios remain unresolved compatibility findings and are outside the frozen WF-080-51 matrix; this release does not claim they pass.

Free Archetype probing in `.wayfinder-smoke/issue7-090-free-archetype-ready-20260924` rejected a second level-2 dedication for both profiles. Their forced dedication occupies the native class slot and enforces the ordinary two-follow-up restriction. There is no automatic GM waiver. This is a documented manual-setup boundary, **not successful Free Archetype qualification**; invalid dual-dedication fixtures were removed. Existing unrelated Free Archetype paths remain in the frozen release matrix. Optional Vindicator domain-spell feats and Bloodrager/Vindicator progression beyond level 5 also remain unqualified.

Repository validation passed `npm run check`: 197 suites / 2,214 tests, formatting, lint, generated scripts, both type checks, and generated policy reports. The release-only physical-grant source check passed against the unchanged clean PF2E 8.4.1 pin. Independent review fixed retained Vindicator provenance and level-5 authority failures, verified safe serialization of existing Foundry items, and verified the scoped dedication-route correction. Final review reported no outstanding P0-P2 defects in the scoped implementation.

The exact candidate `2e4672e8ed11202e53b37f9cc01994be8a1bbb84` passed the full WF-080-51 coordinator in `.wayfinder-smoke/wf51-090-issue7-candidate`: all 11 children, 55 character executions / 54 unique scenarios, GM/player authority, English/Chinese flows, recovery, and all 15 aggregate rows on Foundry 14.367 / PF2E 8.5.0 / Wayfinder 0.9.0. Run `19ed1186-46ca-4d5f-a758-784f283d5d43` completed at `2026-09-25T04:52:19.541Z` without candidate drift. The 12 scoped profile passes above supplement this frozen matrix.

Tag `v0.9.0` and [release workflow `36152812046`](https://github.com/bestlux/wayfinder/actions/runs/36152812046) published that exact candidate. All three jobs passed, including Foundry dry-run and registration. The 289-entry public ZIP matches `dist/qualified-0.9.0-issue7` and GitHub's asset digest at SHA-256 `801f999779b27015e51266575847ef6a2ba689a30ea65074aa080802108714fc`. Unauthenticated downloads verified identical versioned/latest manifests, matching archive inventories, and the version-specific download URL; published notes match the qualified notes. The public Foundry page lists 0.9.0 and its version-specific manifest. [Issue #7's resolution comment](https://github.com/bestlux/wayfinder/issues/7#issuecomment-5834835132) and closure followed that verification. Master advances only with this documentation record after the immutable release tag.

## 2026-09-11 0.8.11 Pistolero Picker Hotfix

Issue #38 was reproduced against PF2E 8.5.0: the picker classified Pistolero's skill ChoiceSet as uncovered even though the skill-training workflow supported it. The classifier now recognizes class-feature skill training while preserving suppression of unsupported sibling choices.

- The maintained Gunslinger level-1-to-5 smoke case now requires Pistolero, both skill options, its granted actions, and the persisted Deception choice. It no longer falls back to Sniper. The focused patched-code run passed on Foundry 14.367 / PF2E 8.5.0 in `testing-world`, before the version bump, with no native choice dialogs or pending steps on fresh-plan reconstruction. Artifact: `.wayfinder-smoke/issue-38-focused`.
- A separate level-1 probe on module 0.8.11 selected Intimidation and verified its saved choice, trained rank, granted actions, and zero pending steps. Artifact: `.wayfinder-smoke/issue-38-intimidation-0811`.
- `npm run check` passed all 191 suites / 2,148 tests, including three new picker/coverage regressions. The physical-grant source gate passed against the unchanged clean PF2E 8.4.1 pin.
- The static class audit against PF2E 8.5.0 reports the existing 27 covered class slugs and two unrepresented classes, Necromancer and Runesmith. This hotfix does not add class coverage beyond the maintained matrix.
- Full WF-080-51 qualification passed all 11 children, 55 matrix executions / 54 unique scenarios, both locales, recovery, and all 15 aggregate rows on the exact `4a121b02b95af1742e117ff82702f0b73071dd88` candidate. Artifact: `.wayfinder-smoke/wf51-release-0811`.
- The 280-entry qualified package under `dist/qualified-release-0811` matched the public ZIP SHA-256 `613571c968e93f19741e59998fed59e7ffba2e04895ac22278e216f9a8230357`. Tag `v0.8.11`, release workflow `34629131462`, versioned/latest manifests, and Foundry registration were verified. Issue #38 was closed with a resolution comment after publication.

## 2026-09-08 0.8.10 Owned Spell Rarity Hotfix

Issue #37 reproduced on Wayfinder 0.8.9 / Foundry 14.367 / PF2E 8.5.0 in `testing-world` with a level-1 Elf Witch and Free Archetype enabled. Common-only selections applied and reran cleanly. With unrestricted rarity, both the cantrip and rank-1 choices returned after Apply despite the spells being present on the actor. The written-access-reason route reproduced the same repeat prompts. Owned-spell reconciliation was reapplying the default common-only acquisition filter after the draft was cleared.

The fix removes rarity filtering only from owned-spell matching. Entry, rank, cantrip, tradition, curriculum, completed-slot, and historical-level checks remain; new-pick rarity and attestation policy are unchanged. Permanent regressions cover all four rarities on stamped and legacy Witch actors, repeated reopening, removed cantrips, and spells moved to another entry. The focused suites passed 71 tests, and `npm run check` passed 191 files / 2,145 tests plus formatting, lint, generated output, build, policy artifacts, and strict TypeScript checks.

The version-exact 0.8.10 probe passed all three cases in `.wayfinder-smoke/issue37-0.8.10-exact.json`: common-only, unrestricted rarity, and written access reasons. Restricted cases selected uncommon and rare cantrips (Join Pasts and Invoke True Name) and rank-1 spells (Unbroken Panoply and Scorching Blast). Each case applied through the normal lifecycle, verified draft cleanup and zero pending rerun steps, and deleted its disposable actor. The probe restored rarity and Free Archetype settings. The release-only source gate passed against the clean PF2E 8.4.1 registry pin; the static audit retains the documented Necromancer and Runesmith base-class coverage gaps.

The exact candidate `4d7d2c38cd444b05d54adc10804730fdce26e79f` passed the full coordinator in `.wayfinder-smoke/wf51-0.8.10-issue37-final`: all 11 children, 55 matrix executions / 54 unique scenarios, both locales, recovery, and all 15 release-overlay rows. An earlier coordinator run passed its character matrix but stopped before acquisition because the non-GM account environment variable was omitted; the final run supplied the existing test account and reran the complete qualification without code changes.

Tag `v0.8.10` and release workflow `34300940943` shipped that exact candidate. All three workflow jobs passed, including Foundry dry-run and registration. The 280-entry public ZIP matches the qualified ZIP and GitHub asset digest at SHA-256 `b6d0b3d2fc449e2fcaee8ed1723b5090b21b98e1b4e61e1551dadcb6ad852a19`. Unauthenticated downloads verified identical versioned/latest manifests, matching archive entries, and the embedded version-specific download URL. The public Foundry package page lists 0.8.10. Local and remote master, tag, workflow head, and qualification candidate agreed at publication; master advances only with this evidence record.

## 2026-09-06 0.8.9 PF2E Compatibility Hotfix

PF2E 8.5.0 exposed a creation-time version restriction: the physical-grant registry's exact 8.4.1 pin rejected Starting Equipment initialization, the explicit retain-all decision, and final character Apply even when the build had no unsupported physical grant. The hotfix separates version advice from build blockers. A localized warning identifies the reviewed registry version and running version, explains that the player can continue, and points to **Keep the coin instead** for a cart with no purchases; required class and ancestry grants may remain. Known unsupported routes, source-shape and price drift, inventory admission, equipment policy, and acquisition recovery remain enforced.

`npm run check` passed 191 test files / 2,135 tests, including format, lint, generated-script synchronization, build, the physical-grant report, and both strict TypeScript projects. The focused regressions cover unknown and newer runtime versions, initialization, empty-cart retain-all, production class-grant preparation, warning/readiness separation, and preserved unsupported-route rejection. The release-only source gate passed against the clean PF2E 8.4.1 registry commit `bf1502676d863c73d67fd615af78c73ff908c10f`; that remains the full physical-route review baseline, independently of live 8.5.0 qualification. The static class audit still reports the two previously documented unsupported base-class paths, Necromancer and Runesmith (27 covered classes of 29); this hotfix does not expand class coverage.

The focused Minotaur, Aiuvarin, Cathedral Child, Spirit Barbarian case passed on Wayfinder 0.8.9 / Foundry 14.367 / PF2E 8.5.0 in `testing-world`. Artifact `.wayfinder-smoke/pf850-hotfix-0.8.9-exact` applied all ten planned steps, completed retain-all with 15 gp intact, opened no native choice dialogs, cleaned up its fixture, and returned zero pending steps on rerun.

The first full coordinator attempt exposed a smoke-probe collision: the review announcement selector read the new compatibility banner instead of the equipment status message. The probe now targets the equipment status panel. Fresh artifact `.wayfinder-smoke/wf51-release-0.8.9-3b4e67b` passed all eleven children: 55 character-build executions / 54 unique scenarios, ten acquisition cases, five Wave 3 cases, three Wave 4 cases, English and Chinese keyboard/layout coverage, seven focused cases, and the ordered fifteen-row release overlay. Both locales recorded real review and failure announcement changes. The compatibility banner was also visually checked at 760 px and 1240 px, with Apply available for a completed build. Cleanup removed the guarded fixtures and restored actor counts, policy, judgments, variant settings, packs, and language.

Completion evidence `fd624432-52f6-45a1-b3e1-495e731fec7e` binds run `5ef0deae-c256-4c90-a2c3-0258d7043e0b` to candidate `3b4e67bfbf6dea3c619c775ec057177b9cf1222f`, served-script manifest SHA-256 `4a2b344ae99adc9ab34ca5a0efb8b13309b31d82bf0ee54c80a06c39495d38a2`, and result SHA-256 `42ad86109a3380d71540740fc9da6821311d4681e270c7a71e067d0aea18845b`. Every child recorded no candidate drift. Qualified packaging in `dist/qualified-release-0.8.9` bound that evidence to a 280-entry ZIP with SHA-256 `ab5293ee4c5433cedec5ce062f7dae15edb32694789125f2114b56b9ae9385e0`. The release retains PF2E 8.4.1 as its minimum and advertises the exact tested 8.5.0 runtime as verified; this does not claim a fresh 8.4.1 runtime rerun.

Candidate `3b4e67bfbf6dea3c619c775ec057177b9cf1222f` was published as `v0.8.9` by [workflow 34053548416](https://github.com/bestlux/wayfinder/actions/runs/34053548416). Validation, GitHub publication, and Foundry registration all succeeded, including Foundry API dry-run and actual publication responses. A fresh unauthenticated fetch of the [public package page](https://foundryvtt.com/packages/wayfinder-pf2e) listed 0.8.9 verified for Foundry 14.367. Independent downloads proved the versioned and `latest` manifests byte-identical, the public ZIP identical to the qualified package and GitHub asset digest, and all 280 entries consistent with the package manifest. The embedded manifest identifies the same version and version-pinned download. Local and remote `master`, tag `v0.8.9`, workflow head, and candidate agreed at publication; `master` advances only with this post-release evidence record. Neither release manifest contains marketplace media URLs.

## 2026-08-29 0.8.8 Targeted Patch Qualification

Issue #36 reported the generic Starting Equipment update warning after the exact level-1 Minotaur, Aiuvarin, Cathedral Child, Pantheon Magic, Spirit Instinct, and Raging Intimidation build opened the outfitter on Foundry 14.366 / PF2E 8.4.1 / Wayfinder 0.8.7. That trigger did not reproduce locally: the exact build passed the guarded core lifecycle, and a distinct non-GM owner opened the real Starting Equipment UI from its actual button on the unpatched 0.8.7 module under Foundry 14.367 / PF2E 8.4.1. The eager official-catalogue health read was retained because it is an intentional fail-closed preflight required by the immediately rendered equipment pane. The reporter's original 14.366 or world-specific underlying exception therefore remains unknown.

Source tracing nevertheless confirmed a general failure-presentation defect in the reported shape. Expected class-grant projection, economic-admission, and physical-grant coverage blockers were thrown as ordinary errors and collapsed into the generic update warning, while an unexpected exception was also reduced to that warning without preserving its cause for local diagnosis. The correction introduces one typed public command-blocker boundary, retains the physical-coverage subclass and its existing command-service export identity, walks wrapped causes safely, and preserves only explicitly controlled blocker messages. Unknown exceptions remain private in the player UI and are logged locally with the original error plus operation and step identifiers; actor, draft, user, and world data are not added. The same unexpected-error reporter now covers initialize/update commands, item addition, and Titan Mauler selection.

The exact PF2E 8.4.1 records for Minotaur, Aiuvarin, Cathedral Child, Pantheon Magic, Spirit Instinct, Raging Intimidation, and their relevant grants and size/price helpers are unchanged in the current unreleased PF2E `v14-dev` checkout at `bc10de70823472503210830c6ff2df1cf127a3a7`. None of those selected options grants physical equipment, so no upcoming PF2E data change prepares or supersedes this diagnostics fix.

The exact release-candidate `npm run check` passed all 191 files and 2,129 tests, including format, lint, build, generated-script synchronization, the physical-grant report, and both strict TypeScript projects. The release-only physical-grant source gate also passed against a clean detached PF2E 8.4.1 worktree at the exact registry pin `bf1502676d863c73d67fd615af78c73ff908c10f`; the user's newer unreleased checkout remained clean and unchanged. The version-exact build case ran in `testing-world` against Foundry VTT 14.367, PF2E 8.4.1, and Wayfinder 0.8.8. Guarded artifact `.wayfinder-smoke/issue-36-0.8.8-exact` applied all ten planned steps, completed the retain-all Starting Equipment disposition with 15 gp intact, recorded zero warnings or failures, deleted the disposable actor, restored the equipment policy and judgments, and returned zero pending steps on rerun.

The distinct non-GM owner UI probe in `.wayfinder-smoke/issue-36-0.8.8-diagnostics-ui` then exercised both failure branches through the real Initialize Starting Equipment button. A typed blocker rendered its exact safe detail and emitted no unexpected-error log. A forced unknown `TypeError` rendered only the localized generic warning while the local console retained the original exception and the exact context `{ operation: "initialize", stepId: "starting-equipment-level-1" }`. The disposable actor was deleted, and the original policy and language were restored.

Because this patch changes a shared Starting Equipment command boundary, the exact clean candidate repeated the full WF-080-51 Starting Equipment coordinator. Artifact `.wayfinder-smoke/wf51-release-0.8.8-0bc0820` passed 55 executions / 54 unique scenarios, the ten-case acquisition tracer, five Wave 3 cases, three Wave 4 cases, English and Chinese experience coverage, all seven focused cases, and the ordered fifteen-row release overlay. Completion evidence `d54d36db-e7b7-46c8-b237-c4218cd51b39` binds run `71b09ae1-e141-43ac-b31c-5aadf0df75fd` to candidate `0bc0820f7d5abcec07eb3c815fb1b5f48d21fb4d`, served-script manifest SHA-256 `732ac7224aff7e0cd593c269c84081fcfb26dfc4ca06ad469b9ee207467b5308`, and result SHA-256 `9ddee986dcafc51c9dfc69c3ee390ecaa1b9753826e9d96edbeccbc87dd9430f`. Candidate drift was false for every child, and final recovery removed the guarded fixtures and restored exact actor counts, policy, judgments, PF2E variants, packs, and language. The permanent smoke matrix now includes the reported build as `barbarian-minotaur-aiuvarin-cathedral-child-l1-apply-rerun`; it remains a separate focused run because WF-080-51's fixed baseline does not automatically add newly registered cases.

Qualified packaging bound that evidence to a 280-entry ZIP with SHA-256 `808b674b86006d233c15e5eb04c4c720f505dac5f9985c6f1b7c96d645000b97`. The source, release, and embedded manifests all identify 0.8.8, use version-pinned download and changelog URLs, and advertise Foundry 14.367 / PF2E 8.4.1 compatibility.

Release candidate `0bc0820f7d5abcec07eb3c815fb1b5f48d21fb4d` was published as `v0.8.8` by [workflow 33281961841](https://github.com/bestlux/wayfinder/actions/runs/33281961841). Validation, GitHub publication, and Foundry package registration all completed successfully; the Foundry job recorded both dry-run and actual publish success, and the [public package page](https://foundryvtt.com/packages/wayfinder-pf2e) lists version 0.8.8 verified for Foundry 14.367. Fresh unauthenticated downloads proved the public versioned and `latest` manifests byte-identical and the public ZIP identical to the qualified package hash above. The ZIP contains the same 280 installable entries as its public package manifest. Local and remote `master`, tag `v0.8.8`, workflow head, and release candidate agreed exactly at publication; `master` advances only with this post-release evidence record. Neither release manifest contains marketplace media URLs.

## 2026-08-27 0.8.7 Targeted Patch Qualification

Issue #35 reproduced on a level-1 Animist with the Hermit background. PF2E 8.4.1's Animist class item fixes Religion and exposes two open trained skills, but its Nature-or-Occultism requirement exists only in class journal prose and `system.rules` is empty. Hermit independently encodes the same two options in a native `ChoiceSet`, so Wayfinder surfaced only the background choice and silently omitted the class requirement.

The correction adds a fail-closed initial-class-skill registry keyed to the official Animist source UUID and slug. Its Nature-or-Occultism choice is deliberately non-persistent because PF2E has no class rule to receive a selection; Apply still trains the selected actor skill, while Hermit's independent native selection persists on the background. An equivalent future native class choice automatically supersedes the supplement, unrelated future class choices coexist with it, and third-party documents that merely reuse the Animist slug do not receive it. A class and background corpus scan found Animist to be the only direct restricted initial class skill choice still represented solely in prose; Fighter and the unreleased Runesmith already use native `ChoiceSet` rules. The Animist, Hermit, and relevant class-journal data remain unchanged between tag `pf2e-8.4.1` and the current PF2E `v14-dev` checkout at `bc10de70823472503210830c6ff2df1cf127a3a7`.

Focused discovery, orchestration, actor-application, and smoke-policy coverage passed 35/35 tests. The exact release-candidate `npm run check` passed all 191 files and 2,126 tests, including format, lint, build, generated-script synchronization, the physical-grant report, and both strict TypeScript projects. The release-only physical-grant source gate also passed against its exact clean PF2E 8.4.1 pin `bf1502676d863c73d67fd615af78c73ff908c10f`; the newer unreleased checkout was evaluated separately so its intentional pin mismatch could not weaken that gate.

The version-exact candidate was exercised in `testing-world` as the `smoke` GM against Foundry VTT 14.367, PF2E 8.4.1, and Wayfinder 0.8.7. Guarded artifact `.wayfinder-smoke/issue-35-0.8.7-14.367-pf2e-8.4.1-runtime-exact` proves separately labelled Animist and Hermit Nature-or-Occultism sections, selected Animist Nature and Hermit Occultism, persisted the Hermit rule selection, and applied all 12 planned level-1 steps. Religion, Nature, Occultism, Medicine, Society, and Diplomacy each finished trained; the run recorded zero failures or warnings and returned zero pending steps on rerun. The disposable actor was deleted and the unchanged campaign settings were restored.

This is an intentionally scoped class-training compatibility qualification. The broader character-build and Starting Equipment matrices were not repeated because the patch adds one source-pinned training-choice input to the existing skill pane and application paths; their surrounding contracts remain covered by the full suite and the exact affected Apply/rerun scenario.

Release candidate `3c90c36ab3921a19a7acc97c0746e143c214723d` was published as `v0.8.7` by [workflow 33120231533](https://github.com/bestlux/wayfinder/actions/runs/33120231533). Validation, GitHub publication, and Foundry package registration all completed successfully; the Foundry job recorded both the dry-run and actual publish success responses, and the [public package page](https://foundryvtt.com/packages/wayfinder-pf2e) lists version 0.8.7 verified for Foundry 14.367. The public versioned and `latest` manifests both identify 0.8.7 and resolve to the versioned ZIP. The unauthenticated public ZIP contains the same 279 installable entries as its package manifest and has SHA-256 `a9fbab1ed7716ef292cb473c6241ca5b5acc31624b731c2e8186ff7b3a6c75de`, matching the local package, workflow package manifest, and GitHub asset digest. The local tag, remote tag, workflow head, and release candidate commit agree exactly; `master` advances only with this post-release evidence record. Neither release manifest contains marketplace media URLs.

## 2026-08-26 0.8.6 Targeted Patch Qualification

Issue #34 reproduced on a Cleric actor that already contained Wulgren as a loose deity item while its class-feature deity selector remained unresolved. The option context treated every embedded source UUID as unavailable, so Wulgren was removed before search and the real UI showed zero matching choices with zero active filters. A picker-only exemption then exposed the second half of the defect: Apply refused the loose deity as conflicting provenance because it was not linked to the `Deity (Cleric)` selector.

The correction makes actor-owned adoption an explicit, default-deny grant capability shared by option visibility and class-feature application. Only a non-native deity selector with deity-shaped metadata and selection may expose and adopt one matching ungranted deity. Apply retains that actor item, stamps its Wayfinder slot and `grantedBy` provenance, and links it from the selector's `itemGrants`; duplicate, foreign-granted, malformed, non-deity, native-grant, feat, spell, and other selector matches remain fail-closed. The PF2E `v14-dev` checkout at `7589998635a26a21b7cfefd3c094f311cc6f8590` contains no Wulgren data change from tag `pf2e-8.4.1`.

Focused option and class-feature reconciliation coverage passed 116/116 tests. The exact release-candidate `npm run check` passed all 191 files and 2,118 tests, including lint, build, Character Wealth generation, generated-script synchronization, the physical-grant report, and both strict TypeScript projects. Earlier release-preparation runs intermittently saw the unrelated Starting Equipment browser test `recovers render focus from Foundry's late document-body handoff without overriding the user` miss a late animation-frame focus assertion under full-suite load; the exact four-test browser file also passed independently. The maintainer explicitly accepted that isolated-pass timing exception if it recurred, but the final candidate needed no exception and changes no product focus code.

The fixed source was exercised in `testing-world` against Foundry VTT 14.367 and PF2E 8.4.1. Real GM and non-GM owner UI runs each exposed 481 deity options, kept one Wulgren row before search, and returned exactly one Wulgren result after search with zero active filters. After synchronizing release metadata and reloading the world, guarded Cleric Apply/rerun evidence in `.wayfinder-smoke/issue-34-0.8.6-apply-exact-20260826` recorded the exact 0.8.6 runtime, started with one loose Wulgren, applied all 16 planned level-1 steps, retained exactly one Wulgren linked to exactly one `Deity (Cleric)` selector, cleared the draft, and returned zero pending rerun steps. The disposable actors were deleted and temporary equipment policy state was restored.

This is an intentionally scoped picker-and-reconciliation qualification. The broader character-build and Starting Equipment matrices were not repeated because the patch neither changes their option categories nor their actor mutation routes; existing actor-owned feats and spells remain hidden, and all non-deity selector adoption stays disabled.

Release candidate `254fa6c691f19cc96869364fda99f20d6bed67fb` was published as `v0.8.6` by [workflow 33020497723](https://github.com/bestlux/wayfinder/actions/runs/33020497723). Validation, GitHub publication, and Foundry package registration all completed successfully; the Foundry job recorded both the dry-run and actual publish success responses, and the [public package page](https://foundryvtt.com/packages/wayfinder-pf2e) lists version 0.8.6 verified for Foundry 14.367. The public versioned and `latest` manifests both identify 0.8.6 and resolve to the versioned ZIP. The unauthenticated public ZIP contains the same 278 installable entries as its package manifest and has SHA-256 `8370b6be9a0d7520f0a1bb76b88c9da49aa29d87a0bdd6e2f8a0191bbd6cbcab`, matching the local package, workflow package manifest, and GitHub asset digest. The local tag, remote tag, and workflow head all resolve to the exact candidate commit; `master` advances only with this post-release evidence record. Neither release manifest contains marketplace media URLs.

## 2026-08-24 0.8.5 Targeted Patch Qualification

Issue #33 reproduced against PF2E 8.4.1 when School of Quantic Control's curriculum used paragraph-wrapped list rows (`li > p > strong`). The same parser omission affected Keen Inquiry, Mentalism, and Nexian Spaces; Magical Technologies used standalone curriculum paragraphs and failed with the same empty-curriculum symptom. The ordered parser now accepts direct list rows, paragraph-wrapped list rows, and standalone rank paragraphs inside explicit Curriculum, Additional Curriculum, or Sin Spells sections. Supplemental class-feature merging is additionally restricted to wizard-trait contributors so Oracle Granted Spells and Animist Apparition Spells cannot leak into multiclass wizard curricula.

The exact PF2E 8.4.1 class-feature corpus audit scanned 876 documents. Six intended curricula were newly parsed, all 29 wizard curriculum contributors produced the expected 290 rank rows and 513 spell references, and no previously parsed curriculum regressed. All 25 Oracle and Animist lookalikes were excluded by the emitted wizard-builder path, including the paragraph-wrapped Lamentation of Sinister Deals false-positive found during adversarial review. Focused parser and builder tests passed 38/38, and `npm run check` passed 2,116 tests across 191 files with generated scripts current.

Two complete wizard Apply/rerun cases then passed in `testing-world` as the `smoke` GM against Foundry VTT 14.366 / PF2E 8.4.1 / Wayfinder 0.8.5. `.wayfinder-smoke/issue-33-0.8.5-quantic-20260824` selected Quantic Control and exposed Cradle Aloft, Gentle Landing, and Pummeling Rubble at rank 1; `.wayfinder-smoke/issue-33-0.8.5-magical-technologies-20260824` selected Magical Technologies and exposed Mending, Runic Weapon, and Summon Construct. Each run planned and applied 30 steps, cleaned its fixture, and returned zero pending steps on rerun. The served parser and wizard-builder scripts have SHA-256 `0188fa9ecc3e76cc2510f55eb0d203c0515908c97a5cef85b0e727395a875e3c` and `ebc0f2a9a3622314b04e1fb7a28d62438db01b383bf35824c2fb43a097b74d5f` respectively.

This is an intentionally scoped parser-compatibility qualification. The unchanged 55-execution character-build coordinator was not repeated because the patch is confined to extracting and merging wizard curriculum metadata; the two affected markup families instead received complete live wizard Apply/rerun coverage, while the exhaustive PF2E corpus differential covered every contributor and adjacent lookalike. The reporter's Foundry 14.367 failure supplies the pre-fix reproduction, but the local post-fix runtime remains the module's advertised 14.366 build; no post-fix 14.367 run is claimed.

Release candidate `df4c92490bbcbfeeec48043be3067721df525ef9` was published as `v0.8.5` by [workflow 32770223787](https://github.com/bestlux/wayfinder/actions/runs/32770223787). Validation, GitHub publication, and Foundry package registration all completed successfully. The public versioned and `latest` manifests both identify 0.8.5 and resolve to the versioned ZIP; the unauthenticated public ZIP SHA-256 is `3d6fff9d1d06aba707ec4587ebd8d2beb0d585ca7190acc81148350b58e95498`, matching the local package, workflow package manifest, and GitHub asset digest. The release tag and workflow head both resolve to the exact candidate commit; `master` advances only with this post-release evidence record. The release manifest contains no marketplace media URLs.

## 2026-08-23 0.8.4 Targeted Patch Qualification

The hosted `Player Character` draft reproduced a final-ledger disagreement after 0.8.3: **Confirm this kit** was enabled on a valid 14 gp 4 sp cart with 6 sp remaining, including two Healing Potions (Minor), but the command returned the generic Starting Equipment update warning. Source tracing showed that catalogue visibility, picker affordability, and prepared acquisition used the shared recipe-aware level boundary while `evaluateAcquisitionLedger` still called the older strictly-below-level predicate.

Two focused regressions reproduce the exact boundary. The ledger test proves a level-1 currency line at item level 1 is valid and reviewable; the command-service test confirms a level-1 kit containing two live-UUID Healing Potions (Minor). Both failed before the fix and pass afterward. The focused item-boundary, ledger, command, and runtime set passed 167/167 tests, and `npm run check` passed 2,082 tests across 189 files with generated scripts current.

This is an intentionally scoped patch qualification. The 55-execution / 54-scenario character-build coordinator was not rerun because the change replaces one final-ledger level predicate with the already-qualified shared boundary and does not alter character planning, source resolution, actor mutation, catalogue virtualization, or higher-level limits.

Release candidate `616cc25b1367c4eba3eff78b26a8f8c70a669e21` was published as `v0.8.4` by [workflow 32659022239](https://github.com/bestlux/wayfinder/actions/runs/32659022239). Packaging, GitHub publication, and Foundry package registration all completed successfully. The public versioned and `latest` manifests both identify 0.8.4 and resolve to the versioned ZIP; the downloaded ZIP SHA-256 is `267a9378b26e0accb7fe4dc2f96b47c427efb86981a5dcf462c2f46fdb51ab38`, matching the workflow package manifest and GitHub asset digest.

## 2026-08-23 Release 0.8.3

The exact 0.8.3 candidate `11ca9d63b7102377be335b69dd214c383c1bb36b` passed the release coordinator against Foundry VTT 14.366 / PF2E 8.4.1 in `testing-world`. Coordinator root `.wayfinder-smoke/wf51-release-coordinator-c71fafb8-b7b9-4bff-baf5-d5c356a0918c` records 55 executions / 54 unique scenarios, the ten acquisition cases, five Wave 3 cases, three Wave 4 cases, English and Chinese experience coverage, seven focused release cases, and the ordered fifteen-row overlay with no failures, candidate drift, or restoration failure.

Completion evidence `c71fafb8-b7b9-4bff-baf5-d5c356a0918c` binds run `b3935960-9326-4776-b3a0-7ab02953bbfb` to served-script manifest SHA-256 `40394aac5e6ef069c720030ff775bbbf40f4b405ae92aec0bc2ef4741ac22fca`, result SHA-256 `f030b85bda81a1d3d2b5ce4de5074eb69f702b505416be3a1b833769a0017d0a`, and summary SHA-256 `4aa8ca4e3579d6804ca2ed3d1afca041b0551e1bceaa4b71567e22b2cd4c4691`.

The release-specific live probe resolved `Compendium.pf2e.equipment-srd.Item.2RuepCemJhrpKKao` as Healing Potion (Minor): Common, level 1, 4 gp / 400 cp. It proved that catalogue, prepared currency-line, and acquisition boundaries all admit item level 1 for a level-1 character. This distinguishes the level-1 15 gp starting-money rule from the higher-level below-target-level residual and lump-sum restrictions.

`npm run check` passed 2,080 tests across 189 files. GitHub Actions run [32655458112](https://github.com/bestlux/wayfinder/actions/runs/32655458112) validated and published [v0.8.3](https://github.com/bestlux/wayfinder/releases/tag/v0.8.3), and Foundry's dry-run validation and package registration succeeded. The public ZIP and qualified local ZIP both have SHA-256 `b1aa772a7bde56707172e0ad94f75dd17e2e4a65ad8b2b99f87f76c23cfbad44`; the latest and version-pinned manifests both report 0.8.3.

## 2026-08-23 Release 0.8.2

The exact 0.8.2 candidate `2495078a752522688e1bbc54e642ae742c092475` completed release qualification at `.wayfinder-smoke/wf51-release-0.8.2-2495078`. Completion evidence `9528c7ed-5928-43cc-a602-469db4d6e1ea` binds served-script manifest SHA-256 `bf3c2536f1cfe4411f669361f5b56d60cb6840b5189563147ecddde7550d09de` and result SHA-256 `d6b549c24543ef0d7e64e1a7ea64f0d756156afcd1fd452eb60d4de32855261a` to that candidate.

Two 840-sample catalogue profiles at production commit `b5e51e7e473193144783b4bde3278a046c6d8ee7` passed with zero failed samples and zero long tasks. Their overall p95 values were 52.8 ms and 53.3 ms; worst action/width p95 values were 66.9 ms and 64.8 ms. The 1,138-row default shelf mounted 29, 35, and 40 rows at 820, 1,200, and 1,500 px, with no visible gaps. Rapid full-screen jumps caused no equipment/full renders or document reads, and forced preview-read recovery performed exactly two reads while preserving focus and avoiding a full render.

GitHub Actions run [32635096529](https://github.com/bestlux/wayfinder/actions/runs/32635096529) published [v0.8.2](https://github.com/bestlux/wayfinder/releases/tag/v0.8.2). The public ZIP SHA-256 is `3a4bf49dd9506896e6c611c6829f2d781373511cfb31d9ee820a2f69583a464e`.

## 2026-08-22 Release 0.8.1

The final built 0.8.1 bundle passed the focused `fighter-l1-l5-apply-rerun` lifecycle against Foundry VTT 14.366 / PF2E 8.4.1 in `testing-world` as the `smoke` GM. Artifact `.wayfinder-smoke/release-0.8.1-final-focused` records successful level-5 Apply, fixture cleanup, and a zero-step rerun using the permanent-items policy with the explicit retain-all disposition.

The release-specific Starting Equipment paths were also exercised live in the same world:

- A GM declined request `qa-request-1787433920788`; the actor flag and world judgment store both retained the attributed decline. The player then submitted the same facts as fresh request `qa-rerequest-1787434114395`, which exposed a new Approve/Decline decision rather than reviving the closed request. Declining it produced two immutable decisions and no remaining action buttons. The disposable actor and both QA decisions were removed afterward; unrelated world judgments were preserved.
- Adding Alcohol to quantity four and then buying two more produced one currency-funded cart line at quantity six and 6 cp. Actor draft inspection agreed with the rendered cart, and the disposable actor was removed afterward.

The final authority design additionally passed 132 focused unit tests across command, coordinator, policy, pane, action, and search-isolation boundaries. These cover active-GM election drift while queued, bounded accepted-but-unfinished socket work, post-write readback after authority changes, semantic retry identities for direct GM judgments, request approval/decline conflicts, same-item re-request, and proposed-versus-durable judgment ID mismatches for higher-level start, custom lump sum, and extra allowance commands.

## 2026-08-22 Release 0.8.0

The required Starting Equipment behavior through Wave 4 is live-proven against Foundry VTT 14.366 / PF2E 8.4.1 in `testing-world`:

- Wave 2 acquisition run `6a8d72f7-0008-4451-8ca4-4ecf1ef34272` passed all ten cases, including forced retry boundaries, lost final acknowledgement, separate-session GM review, and non-GM native Dwarf Clan Dagger and Sarangay Head Gem grants with zero acquisition item-create writes. The pinned source scan at commit `bf1502676d863c73d67fd615af78c73ff908c10f` matched the checked-in physical-grant registry with no missing or unexpected routes.
- Wave 3 rerun `.wayfinder-smoke/wave3-equipment-294f38f0-9443-48ab-9641-b18209caa075` reconfirmed higher-level recipes, GM authority, configured equipment, ABP boundaries, and zero-write handoff. The earlier implementation-gate artifact `37822635-f308-4f9e-80a3-2dd8ef13ec8f` remains the focused original proof.
- Wave 4 functional artifact `.wayfinder-smoke/wave4-equipment-cd91505f-004b-4e57-be7c-fd21c5e75c79` passed price, stack, actor-size, Adventurer's Pack, retry, and source-isolation cases.
- Experience artifact `.wayfinder-smoke/wf43-experience-4a9289b8-95b3-4da8-a31b-6d25aeb77f2b` passed English and Chinese through GM and player provider paths, all 12 states at four widths each, exact keyboard Apply/retry and focus behavior, and cleanup.
- Two independent full catalogue profiles each passed 840/840 samples with zero long tasks. `.wayfinder-interaction/equipment-2026-08-21T14-52-41-226Z-8a239870-0ad2-4e88-ba8d-73b1d32130b6` recorded overall p95 60.3 ms and a worst-width cold-open p95 of 70.2 ms; `.wayfinder-interaction/equipment-2026-08-21T15-31-56-723Z-36ef9d7f-d05a-435a-953c-4052130b270c` recorded overall p95 58.8 ms and a worst-width cold-open p95 of 67.1 ms.
- The candidate contract now includes an exact existing-character import lane: imported history suppresses the creation-only equipment pane, clears stale cart/request intent, preserves unrelated choices and actor flags, and performs no item, currency, or manifest writes. Its draft-replacement lane exercises choose, save, clear, replace, save, and reload through production controls. Skill projection is compiled from ordered actor/source/draft facts so fixed training and later increases agree across the pane and Apply.
- Physical-grant support is source-owned by one executable 51-route registry. All 162 scanner discoveries have an explicit disposition, and a changed or new scanner key cannot pass without a supported route, a typed handoff route, or an explicit reviewed non-physical classification. Unsupported higher-level grant routes are rejected before acquisition identity, policy, or GM judgment mutation.
- Adjacent 0.8.0 player-trust coverage includes PF2E-prepared fixed ancestry flaws: Lizardfolk Intelligence and Elf Constitution affect projected abilities and downstream choices, while alternate ancestry boosts exclude the printed flaw set. This is contract coverage for issue #32 alongside, rather than inside, the equipment-wave definitions.
- The final WF-080-51 coordinator artifact `.wayfinder-smoke/wf51-release-c29c3f9-final` at candidate `c29c3f95c8cc6a805c4e45ea7065d5d8de6f39f6` passed all eleven fresh child lanes: 55 executions / 54 unique scenarios, the ten-case acquisition tracer, five Wave 3 cases, three Wave 4 cases, English and Chinese experience coverage, all seven focused cases, and the ordered fifteen-row release overlay. Candidate drift was false for every child; final cleanup deleted all nine focused fixtures and restored exact actor IDs/count, Equipment Policy, judgments, and PF2E ABP state. Completion evidence ID `df5ccef3-94ab-4f32-b567-74fb7da96bd3` has result SHA-256 `a577f2244ea037418982703553c41a03813c75fb25f86f8c6ce88b577f001e2b` and served-script manifest SHA-256 `a52cc54a8ec43ad55fdb72c22975ccfa81c63f90320fd640946f39c84f4e0122`.

WF-080-52 bound the exact candidate and live evidence to the published ZIP SHA-256 `92ddf1effd48dd92d9b5de05cc3bf22c00c68b8f17c60d2192ae103fcce8270a`. GitHub Actions run `32596264328` validated the repository, published tag and release `v0.8.0`, and completed both Foundry's dry-run validation and package registration. Independent download verification matched the public ZIP to the qualified local hash; the latest and version-pinned manifests both report 0.8.0 and point to the version-pinned ZIP.

## 2026-08-18 Release 0.7.5 Focused Matrix

The exact `v0.7.5` candidate passed three focused live cases against Foundry VTT 14.366 / PF2E 8.4.0 in `testing-world`, with zero classified/manual cases and zero failures:

- `fighter-l1-l5-apply-rerun` — representative level-5 creation, Apply, cleanup, and zero-step rerun;
- `fighter-ancient-elf-necromancer-l1-apply-rerun` — grant-choice ancestry and prose-backed dedication follow-ons; and
- `fighter-apply-safety-failure-retry` — deliberate late Apply failure followed by an idempotent retry.

The artifact `.wayfinder-smoke/v0.7.5-release` reports Wayfinder 0.7.5, Foundry 14.366, PF2E 8.4.0, three passes, and a schema-v3 qualification with zero findings. A separate live source-corpus audit exercised every enabled official and Battlezoo ancestry pack: all 78 reviewed player roots remained visible, including unusual aberration, beast, construct, ooze, outsider, object, and untyped ancestries, while synthetic Companion Compendia fixtures proved minion, eidolon, companion-flag, and direct creature-statblock exclusions. This is focused change coverage; the broader 0.7.3 matrix remains the current full-regression live baseline.

## 2026-08-14 Release 0.7.3 Full Matrix

The exact `v0.7.3` candidate passed 55 live executions representing 54 unique scenarios against Foundry VTT 14.366 / PF2E 8.4.0 in `testing-world`, with zero classified/manual cases and zero failures:

- `.wayfinder-smoke/release-0.7.3-rc-baseline`: 41 direct baseline and depth scenarios.
- `.wayfinder-smoke/release-0.7.3-rc-incremental`: eight executions—one repeated Fighter control plus seven unique existing-character upgrades.
- `.wayfinder-smoke/release-0.7.3-rc-free-archetype`: three Free Archetype paths with the variant enabled.
- `.wayfinder-smoke/release-0.7.3-rc-ancestry-paragon`: one Ancestry Paragon campaign-section path.
- `.wayfinder-smoke/release-0.7.3-rc-gradual-boosts`: one Gradual Ability Boosts path.
- `.wayfinder-smoke/release-0.7.3-rc-apply-safety`: one deliberate late-phase Apply failure and retry.

Every artifact reports Wayfinder 0.7.3, Foundry 14.366, and PF2E 8.4.0. The Apply-safety probe failed intentionally at `source-flag-restoration`, confirmed that the draft remained saved and the actor remained level 1, then retried the same draft successfully to level 5 with no duplicate slot IDs, duplicate source IDs, repeated skill increases, or remaining steps.

## 2026-08-14 Release 0.7.2 Full Matrix

The exact `v0.7.2` candidate passed 55 live executions representing 54 unique scenarios against Foundry VTT 14.364 / PF2E 8.4.0 in `testing-world`, with zero classified/manual cases and zero failures:

- `.wayfinder-smoke/release-0.7.2-rc-baseline-green`: 41 direct baseline and depth scenarios.
- `.wayfinder-smoke/release-0.7.2-rc-incremental`: eight executions—one repeated Fighter control plus seven unique existing-character upgrades.
- `.wayfinder-smoke/release-0.7.2-rc-free-archetype`: three Free Archetype paths with the variant enabled.
- `.wayfinder-smoke/release-0.7.2-rc-ancestry-paragon`: one Ancestry Paragon campaign-section path.
- `.wayfinder-smoke/release-0.7.2-rc-gradual-boosts`: one Gradual Ability Boosts path.
- `.wayfinder-smoke/release-0.7.2-rc-apply-safety`: one deliberate late-phase Apply failure and retry.

Every artifact reports Wayfinder 0.7.2, Foundry 14.364, and PF2E 8.4.0. The Apply-safety probe failed intentionally at `source-flag-restoration`, confirmed that the draft remained saved and the actor remained level 1, then retried the same draft successfully to level 5 with no duplicate slot IDs, duplicate source IDs, or repeated skill increases.

## 2026-08-14 Release 0.7.1 Full Matrix

The exact `v0.7.1` candidate passed 54 live apply/rerun executions representing 53 unique scenarios against Foundry VTT 14.364 / PF2E 8.4.0 in `testing-world`, with zero classified/manual cases and zero failures:

- `.wayfinder-smoke/release-0.7.1-rc-baseline`: 41 direct baseline and depth scenarios.
- `.wayfinder-smoke/release-0.7.1-rc-incremental`: eight executions—one repeated Fighter control plus seven unique existing-character upgrades.
- `.wayfinder-smoke/release-0.7.1-rc-free-archetype`: three Free Archetype paths with the variant enabled.
- `.wayfinder-smoke/release-0.7.1-rc-ancestry-paragon`: one Ancestry Paragon campaign-section path.
- `.wayfinder-smoke/release-0.7.1-rc-gradual-boosts`: one Gradual Ability Boosts path.

Every artifact reports Wayfinder 0.7.1, Foundry 14.364, and PF2E 8.4.0. The candidate also received focused live checks for the Night Watch contextual Lore choice, the compact bonus-language approval disclosure, feedback links from the app and Foundry settings, and safe singleton replacement failure behavior.

## 2026-08-10 Release 0.7.0 Full Matrix

The `v0.7.0` candidate passed 53 live apply/rerun executions against Foundry VTT 14.364 / PF2E 8.4.0 in `testing-world`, with zero classified/manual cases and zero failures:

- 41 direct baseline and depth cases, including five classes through level 10 and Fighter through level 20.
- Seven existing-character incremental upgrades.
- Three Free Archetype paths with the variant enabled.
- One Ancestry Paragon campaign-section path.
- One Gradual Ability Boosts path.

Artifacts: `.wayfinder-smoke/release-0.7.0-baseline`, `.wayfinder-smoke/release-0.7.0-free-archetype-final`, `.wayfinder-smoke/release-0.7.0-ancestry-paragon`, and `.wayfinder-smoke/release-0.7.0-gradual-boosts`.

## 2026-07-27 Depth Verification Past Level 5

First live evidence above level 5, run against Foundry VTT 14.364 / PF2E 8.3.0 in `testing-world`.

Result: **6 pass, 0 classified/manual, 0 fail** for the depth matrix, with branch-heavy baselines rerun alongside it.

| Case | Target | Proves |
| --- | ---: | --- |
| `fighter-depth-l1-l10-apply-rerun` | 10 | martial path, boosts at 10, skill increases to 7/9 |
| `wizard-depth-l1-l10-apply-rerun` | 10 | prepared caster, arcane school curriculum through rank 5 |
| `bard-depth-l1-l10-apply-rerun` | 10 | spontaneous repertoire through rank 5 |
| `magus-depth-l1-l10-apply-rerun` | 10 | bounded spellcasting |
| `investigator-depth-l1-l10-apply-rerun` | 10 | skill-heavy cadence |
| `fighter-depth-l1-l20-apply-rerun` | 20 | all five boost batches, skill increases through 19 |

Beyond the standard apply/rerun checks, these cases assert that each boost milestone at 10/15/20 spends four boosts into `system.build.attributes.boosts`, that skill increases resolve to expected final ranks, and that caster pickers expose the spell ranks their progression allows. The level-20 fighter finished with boosts recorded in all five batches (1/5/10/15/20) and three skills at rank 4, with zero duplicate source IDs.

`wizard-depth` initially failed with every curriculum step reporting zero options. That was a harness defect, not a product defect: filling continued against the plan built before the arcane school was drafted, so ordinary spellbook steps consumed the curriculum spells first and duplicate filtering emptied the curriculum steps. The harness now replans immediately after a class-branch selection. The same curriculum step was confirmed working in the live UI for both School of Battle Magic and Red Mantis Magic School while diagnosing this.

Known gap: the level-20 proof is a martial class. Spell ranks 6 through 9 and caster-specific level-19/20 milestones remain unverified.

## 2026-07-11 Release 0.5.0 Free Archetype Matrix

The `v0.5.0` candidate ran as module version 0.5.0 against Foundry VTT 14.364 / PF2E 8.3.0 in `testing-world`. The existing 42-case matrix was forced to Free Archetype off; the focused overlay temporarily enabled it and restored the original setting afterward.

Result: **46 pass, 0 classified/manual, 0 fail** across two artifacts:

- `.wayfinder-smoke/release-0.5.0-baseline-final`: 35 direct and seven incremental existing-character cases with Free Archetype explicitly off.
- `.wayfinder-smoke/release-0.5.0-free-archetype-final`: Archer Dedication → Quick Shot and Acrobat Dedication → Contortionist, each run as both a direct level-1-to-5 build and an incremental existing-character build with Free Archetype on.

All four focused cases rendered independent `class-feat-level-2`/`class-feat-level-4` and `archetype-feat-level-2`/`archetype-feat-level-4` steps, wrote the archetype choices to `archetype-2` and `archetype-4`, applied without native dialogs or duplicate source IDs, cleared the draft, and reran with zero pending steps. This proves the separate slot mechanism and native pool handoff, not exhaustive archetype legality.

## 2026-07-11 Release 0.4.0 Full Matrix

The `v0.4.0` candidate ran as module version 0.4.0 against Foundry VTT 14.364 / PF2E 8.3.0 in `testing-world`:

```powershell
node tools/foundry-smoke/run-foundry-smoke.mjs --out .wayfinder-smoke/release-0.4.0-full-4 --incremental-case fighter-l1-l5-apply-rerun --incremental-case cleric-l1-l5-apply-rerun --incremental-case sorcerer-l1-l5-apply-rerun --incremental-case kineticist-l1-l5-apply-rerun --incremental-case cleric-battle-creed-l1-l5-apply-rerun --incremental-case gunslinger-spellshot-l1-l5-apply-rerun --incremental-case investigator-palatine-detective-l1-l5-apply-rerun
```

Result: **42 pass, 0 classified/manual, 0 fail** — 35 direct level-1-to-5 cases and seven incremental existing-character cases. Every case applied to level 5, cleared its draft, produced no invalid duplicate source IDs or native dialog increase, and reran with zero pending steps.

The direct matrix covers every PF2E class plus maintained variant/fallback cases. The incremental matrix covers Fighter, Cleric, Sorcerer, Kineticist, Battle Creed, Way of the Spellshot, and Palatine Detective. Profile-specific assertions include:

- Battle Creed's Doctrine replacement, level-2 dedication, exact alternate prepared slots, Battle Font, and skill/static-grant fallbacks;
- Spellshot's way replacement, level-2 dedication, granted actions, Arcana-aware training, Intelligence-based arcane spellbook, four cantrips, and exactly two open cantrip preparation positions;
- Palatine Detective's Methodology replacement, persisted Occultism choice, level-2 dedication and Mystic Aegis, separate divine/occult Intelligence-based innate entries, and the same Guidance cantrip represented legally in both entries.

Artifact: `.wayfinder-smoke/release-0.4.0-full-4`.

## 2026-05-11 All-Class Matrix

Command:

```powershell
$env:FOUNDRY_USER = "<local Foundry user>"
$env:FOUNDRY_PASSWORD = "<local only>"
$env:FOUNDRY_SMOKE_ALLOW_DESTRUCTIVE = "1"
$env:FOUNDRY_SMOKE_WORLD_ID = "testing-world"
node tools/foundry-smoke/run-foundry-smoke.mjs --out .wayfinder-smoke/beta-green-0.1.2-final-3 --incremental-case fighter-l1-l5-apply-rerun --incremental-case cleric-l1-l5-apply-rerun --incremental-case sorcerer-l1-l5-apply-rerun --incremental-case kineticist-l1-l5-apply-rerun
```

Environment:

- Foundry VTT: 14.360
- PF2E system: 8.1.1
- World: `testing-world`
- Module: `wayfinder-pf2e`, active

The upstream target checked on 2026-07-04 was Foundry VTT 14.364 and PF2E 8.2.0. The 0.1.6 hotfix passed the full live smoke matrix against that pair in `.wayfinder-smoke/2026-07-04T18-00-52Z`, with 27 class cases passing and no classified/manual failures. This adds live coverage for Natural Ambition visibility, Scholar/Assurance preselection, Animist base spellcasting counts, and selected feat-owned grant choices such as Druid Order Explorer.

Artifact: `.wayfinder-smoke/beta-green-0.1.2-final-3`.

Result: 31 pass, 0 fail, 0 classified/manual. This includes the all-class matrix below plus the targeted incremental existing-character reruns.

| Case | Result | Target level | Planned steps | Rerun steps | Evidence |
| --- | --- | ---: | ---: | ---: | --- |
| Alchemist | Pass | 5 | 19 | 0 | Research field, formulas, feats, skills, boosts, apply cleanup |
| Animist | Pass | 5 | 20 | 0 | Apparition/caster profile, feats, skills, boosts, apply cleanup |
| Barbarian | Pass | 5 | 20 | 0 | Instinct branch, feats, skills, boosts, apply cleanup |
| Bard | Pass | 5 | 24 | 0 | Muse branch, occult repertoire/cantrips, feats, skills, boosts, apply cleanup |
| Champion | Pass | 5 | 22 | 0 | Deity, sanctification, cause, blessing, feats, skills, boosts, apply cleanup |
| Cleric | Pass | 5 | 23 | 0 | Deity, sanctification, doctrine, divine font, prepared spells, feats, skills, boosts, apply cleanup |
| Commander | Pass | 5 | 23 | 0 | Multi-tactic branch choices, feats, skills, boosts, apply cleanup |
| Druid | Pass | 5 | 21 | 0 | Order branch, primal prepared spells, feats, skills, boosts, apply cleanup |
| Exemplar | Pass | 5 | 22 | 0 | Multiple ikon choices, feats, skills, boosts, apply cleanup |
| Fighter | Pass | 5 | 19 | 0 | Weapon mastery, feats, skills, boosts, apply cleanup |
| Guardian | Pass | 5 | 18 | 0 | Class cadence, feats, skills, boosts, apply cleanup |
| Gunslinger | Pass | 5 | 20 | 0 | Way branch, feats, skills, boosts, apply cleanup |
| Inventor | Pass | 5 | 21 | 0 | Innovation branch, nested armor choices, class-feature grant, equipment grant, apply cleanup |
| Investigator | Pass | 5 | 21 | 0 | Skill-heavy cadence, methodology branch, feats, skills, boosts, apply cleanup |
| Kineticist | Pass | 5 | 29 | 0 | Dual gate, second element, threshold fork, impulse grants, feats, skills, boosts, apply cleanup |
| Magus | Pass | 5 | 24 | 0 | Hybrid study, bounded spellbook/cantrips, feats, skills, boosts, apply cleanup |
| Monk | Pass | 5 | 18 | 0 | Class cadence, feats, skills, boosts, apply cleanup |
| Oracle | Pass | 5 | 24 | 0 | Mystery branch, divine repertoire/cantrips, feats, skills, boosts, apply cleanup |
| Psychic | Pass | 5 | 25 | 0 | Conscious/subconscious minds, occult repertoire/cantrips, feats, skills, boosts, apply cleanup |
| Ranger | Pass | 5 | 19 | 0 | Hunter's edge, feats, skills, boosts, apply cleanup |
| Rogue | Pass | 5 | 22 | 0 | Racket branch, level-1 skill feat cadence, feats, skills, boosts, apply cleanup |
| Sorcerer | Pass | 5 | 24 | 0 | Bloodline branch, spontaneous repertoire/cantrips, feats, skills, boosts, apply cleanup |
| Summoner | Pass | 5 | 25 | 0 | Eidolon branch, bounded spontaneous casting, feats, skills, boosts, apply cleanup |
| Swashbuckler | Pass | 5 | 20 | 0 | Style branch, feats, skills, boosts, apply cleanup |
| Thaumaturge | Pass | 5 | 21 | 0 | Implement choices, nested static class-feature choice, feats, skills, boosts, apply cleanup |
| Witch | Pass | 5 | 20 | 0 | Patron branch, prepared spells/cantrips, feats, skills, boosts, apply cleanup |
| Wizard | Pass | 5 | 29 | 0 | Arcane school, arcane thesis, spellbook/curriculum choices, feats, skills, boosts, apply cleanup |

Selector pairs such as Doctrine plus Cloistered Cleric, Deity plus Deity (Cleric), Arcane School plus the selected school, and grant-choice source plus granted item intentionally share a Wayfinder slot ID. The harness treats duplicate source IDs as failures, while allowing those selector/granted pairs when rerun produces no pending steps.

## 2026-07-04 Post-Embedded-ChoiceSet Full Matrix

After the embedded-`ChoiceSet` coverage work (per-rule classifier, feat config-string choices, widened static UUID packs, predicate-backed branch policy fix), the full matrix reran green against Foundry VTT 14.364 / PF2E 8.2.0: 28 cases passing — all 27 class cases plus the new `fighter-samsaran-weapon-memory-l1-l5-apply-rerun` variant, which drafts Samsaran Weapon Memory through its two `baseWeaponTypes` config choices and verifies the singleton follow-up steps render, apply, and rerun cleanly. The animist and commander paths now organically draft Additional Lore through a direct skill-feat slot, exercising a feat-sourced embedded lore choice at apply. Artifacts: `.wayfinder-smoke/full-matrix-final-a` and `.wayfinder-smoke/full-matrix-final-b`.

## 2026-07-04 Release 0.2.0 Full Matrix

Before tagging `v0.2.0`, the release code passed the full live matrix against Foundry VTT 14.364 / PF2E 8.2.0 in world `testing-world`: 28 cases passing, 0 classified/manual, 0 failed. The run used two 14-case chunks, including `fighter-samsaran-weapon-memory-l1-l5-apply-rerun`; every case applied to level 5 and reran with 0 pending steps. Artifacts: `.wayfinder-smoke/release-0.2.0-a` and `.wayfinder-smoke/release-0.2.0-b`.

## 2026-07-05 Post-Flag-Choice Full Matrix

After the standalone filtered flag-choice lane and same-item class-choice option-predicate work (plus the flag-choice prompt localization fix), the full matrix ran green against Foundry VTT 14.364 / PF2E 8.2.0 in world `testing-world`: 29 cases passing, 0 classified/manual, 0 failed, in two chunks (15 + 14). This includes the new `bard-multifarious-muse-l1-l5-apply-rerun` variant, which drafts Multifarious Muse at level 2, selects a second muse through the flag-choice step, selects the granted level-1 bard feat through the grant-choice step, applies to level 5, and reruns with 0 pending steps. Artifacts: `.wayfinder-smoke/slice5-matrix-a`, `.wayfinder-smoke/slice5-matrix-b`, and `.wayfinder-smoke/slice5-bard-localize` (post-fix bard re-verification).

## 2026-07-11 Initial Battle Creed Class-Archetype Lane

The dedicated class-archetype lane ran against Foundry VTT 14.364 / PF2E 8.3.0 in world `testing-world`. All six maintained cases passed with no native choice dialogs, no duplicate source IDs, successful draft cleanup, and zero pending rerun steps.

| Case | Result | Evidence |
| --- | --- | --- |
| Standard Cleric level 1 to 5 | Pass | Explicit Standard choice retained Doctrine, standard prepared slots, and normal Divine Font behavior |
| Battle Creed level 1 to 5 | Pass | Doctrine replacement, Battle Harbinger Dedication, exact prepared slots, Battle Font, Bane/Bless, and class-feat cadence verified |
| Incremental Battle Creed level 1 to 5 | Pass | Actor-owned profile was recovered; obsolete lower-rank prepared slots were removed and no profile items duplicated |
| Battle Creed with Acrobatics and Athletics already trained | Pass | Society was appended to the native skill ChoiceSet, persisted on the dedication, and applied without a native dialog |
| Battle Creed with actor-owned Toughness | Pass | Dedication's static grant used the drafted fallback feat without duplicating Toughness or consuming the ordinary general-feat slot |
| Battle Creed with drafted Shielded Fortune | Pass | Pending background Toughness was projected before apply; Fleet remained nested under the dedication and Incredible Initiative independently occupied the level-3 general-feat slot |

Artifact: `.wayfinder-smoke/class-archetype-final-2`.

## 2026-05-11 Incremental Existing-Character Reruns

These cases first applied a level 1 actor, reopened Wayfinder against that existing actor, advanced to level 5, applied, and reran at level 5. They are targeted safety checks for actor-owned class-feature replay, prepared spellcasting entry expansion, branch-derived spontaneous spell choices, predicate-gated grants, duplicate prevention, native popup suppression, and draft cleanup.

| Case | Result | Initial steps | Incremental steps | Rerun steps | Evidence |
| --- | --- | ---: | ---: | ---: | --- |
| Fighter | Pass | 9 | 9 | 0 | Martial existing-character rerun; Weapon Mastery surfaced from actor state and no duplicate source IDs |
| Cleric | Pass | 14 | 9 | 0 | Prepared caster rerun; existing prepared entry expanded through level 5 without duplicate PF2E-native dialogs |
| Sorcerer | Pass | 11 | 13 | 0 | Branch-derived spontaneous caster rerun; level-2 rank-1 repertoire choice stayed visible and bloodline-derived repertoire choices stayed connected |
| Kineticist | Pass | 16 | 13 | 0 | Class-choice-dependent branch rerun; Gate's Threshold predicate kept stale Gate Junction choices out |

## Beta Caveats

- The all-class matrix is one deterministic legal path per PF2E class through level 5. It does not exhaustively prove every subclass, racket, muse, patron, order, mystery, eidolon, implement, or future high-level branch.
- The matrix proves plan/fill/apply/rerun behavior for the maintained blank level-1-to-level-5 smoke cases. It is not exhaustive path coverage and should not be described as proving every legal build for every class.
- Direct feat options and tag-based class-branch options with embedded `ChoiceSet` rules are shown only when every embedded choice is covered by a guided follow-up lane; predicate-backed branch steps keep their curated options visible. Supported feat-owned and selected class-feature follow-ups are preselected before PF2E native rules run.
- Standalone filtered no-grant `ChoiceSet` rules are guided through flag-choice steps when filters resolve to supported item types and required actor placeholders are known from draft context. Same-item class-choice option predicates are guided when later choices depend on earlier same-source class-choice roll options.
- Remaining embedded-`ChoiceSet` caveats are selected-item and equipment predicates, dynamic flags-path choices, and cross-item dependency graphs.
- Battle Creed, Way of the Spellshot, Palatine Detective, Bloodrager, and Vindicator are guided through the dedicated class-archetype lane through level 5. Bloodrager/Vindicator Free Archetype combinations require manual GM setup. Other class-archetype branch options stay filtered until a complete profile is registered.
- Free Archetype uses PF2E's separate `archetype` feat group. Wayfinder checks duplicate and own-class dedications, the ordinary two-feat dedication lockout, resolved archetype-family membership, and supported skill-rank prerequisites against projected draft state. Access entries, prose prerequisites, unresolved families, campaign permission, and feats whose text rewrites the lockout remain visible GM-confirmation boundaries.
- Daily preparations, ongoing purchasing, selling, crafting, rune transfer, retraining, and table-specific campaign systems remain PF2E-native/manual. Starting acquisition is guided only for an economically eligible new or GM-authorized replacement character; foreign or unresolved wealth produces a zero-write handoff.
