import { describe, expect, it, vi } from "vitest";
import { createEmptyDraft } from "../src/draft-service";
import type { ClassChoiceStep, PendingStep, SelectionRef } from "../src/types";
import {
  chooseSelectionOption,
  type SelectionCommandState,
  selectClassArchetypeValue,
  selectClassChoiceValue,
  selectSingletonChoiceValue,
  setSpellChoiceSelection,
  toggleLanguageChoiceValue,
} from "../src/wayfinder/application/selection-command-service";
import { SemanticCommandQueue } from "../src/wayfinder/application/semantic-command-queue";
import { createPlannedClassGrant } from "../src/wayfinder/domain/class-grant-reconciliation";
import { supportedPhysicalGrantRoute } from "../src/wayfinder/domain/physical-grant-route-registry";
import { SLOT_IDS, SLOT_PREFIXES } from "../src/wayfinder/slot-ids";
import { acquisitionFixture, acquisitionLine, acquisitionPrice } from "./fixtures/acquisition-fixture";

describe("wayfinder selection command service", () => {
  it("stores an explicit class-archetype path and invalidates its downstream class policy", async () => {
    const draft = createEmptyDraft(5);
    draft.classArchetypeChoices["class-archetype-doctrine-level-1"] = "standard";
    const state = commandState(draft);
    const invalidatedPrefixes: string[] = [];

    const result = await selectClassArchetypeValue(state, classArchetypeStep(), "battle-creed", {
      invalidateSelectionsByPrefix: (prefix) => {
        invalidatedPrefixes.push(prefix);
        return [prefix];
      },
      invalidateSelection: () => [],
      invalidateGrantSelectionsBySource: async () => ["grant-choice"],
      invalidateFlagChoicesBySource: async () => ["flag-choice"],
    });

    expect(result).toMatchObject({
      kind: "changed",
      shouldAdvance: true,
      statusNote: "New class path. The choices, training, feats, and spells it fed into all need another look.",
    });
    expect(draft.classArchetypeChoices["class-archetype-doctrine-level-1"]).toBe("battle-creed");
    expect(invalidatedPrefixes).toEqual([
      SLOT_PREFIXES.classBranch,
      SLOT_PREFIXES.classChoice,
      SLOT_PREFIXES.skillTraining,
      SLOT_PREFIXES.spellChoice,
      SLOT_PREFIXES.classFeat,
      SLOT_PREFIXES.archetypeFeat,
    ]);
    expect(
      await selectClassArchetypeValue(state, classArchetypeStep(), "battle-creed", {
        invalidateSelection: () => [],
        invalidateSelectionsByPrefix: () => [],
        invalidateGrantSelectionsBySource: async () => [],
        invalidateFlagChoicesBySource: async () => [],
      })
    ).toMatchObject({ kind: "noop" });
  });

  it("clears a drafted static grant conflict when Battle Creed is selected", async () => {
    const draft = createEmptyDraft(5);
    draft.classArchetypeChoices["class-archetype-doctrine-level-1"] = "standard";
    draft.selections["general-feat-level-3"] = {
      ...selection("general-feat-level-3", "feat", "AmP0qu7c5dlBSath", "Toughness"),
      packId: "pf2e.feats-srd",
      uuid: "Compendium.pf2e.feats-srd.Item.AmP0qu7c5dlBSath",
      featType: "general",
    };
    draft.selections["ancestry-feat-level-1"] = selection(
      "ancestry-feat-level-1",
      "feat",
      "cooperative-nature",
      "Cooperative Nature"
    );
    const state = commandState(draft);
    const invalidated: string[] = [];

    await selectClassArchetypeValue(state, classArchetypeStep(), "battle-creed", {
      invalidateSelection: (slotId) => {
        delete draft.selections[slotId];
        invalidated.push(slotId);
        return [slotId];
      },
      invalidateSelectionsByPrefix: () => [],
      invalidateGrantSelectionsBySource: async () => [],
      invalidateFlagChoicesBySource: async () => [],
    });

    expect(invalidated).toEqual(["general-feat-level-3"]);
    expect(draft.selections["general-feat-level-3"]).toBeUndefined();
    expect(draft.selections["ancestry-feat-level-1"]?.name).toBe("Cooperative Nature");
  });

  it("invalidates dependent class draft state when the chosen class changes", async () => {
    const draft = createEmptyDraft(1);
    draft.selections["class-level-1"] = selection("class-level-1", "class", "fighter", "Fighter");
    draft.boosts.class.keyAbility = "str";
    const state = commandState(draft, { invalidatedSlotIds: ["class-level-1"] });
    const step: PendingStep = {
      id: "class-level-1",
      level: 1,
      kind: "pick-item",
      slotKind: "class",
      title: "Class",
      description: "",
      required: true,
      slotId: "class-level-1",
      filters: { itemType: "class" },
    };

    const result = await chooseSelectionOption(state, step, "test.pack:champion", {
      resolveSelection: async () => selection("class-level-1", "class", "champion", "Champion"),
      hasDuplicateDraftSelection: () => false,
      resolveSelectionTraits: async () => [],
      resolveSelectionSlug: async (selectionRef) => selectionRef?.documentId ?? null,
      resolveSelectionClassHasSpellcasting: async () => false,
      invalidateSelection: () => [],
      invalidateSelectionsByPrefix: (prefix) => {
        const invalidatedPrefixes = new Set<string>([
          SLOT_PREFIXES.classFeat,
          SLOT_PREFIXES.archetypeFeat,
          SLOT_PREFIXES.deity,
          SLOT_PREFIXES.classBranch,
          SLOT_PREFIXES.classChoice,
          SLOT_PREFIXES.skillTraining,
          SLOT_PREFIXES.spellChoice,
        ]);
        return invalidatedPrefixes.has(prefix) ? [prefix] : [];
      },
      invalidateSingletonChoicesBySource: async () => [],
      invalidateGrantSelectionsBySource: async () => [],
      invalidateGrantSelectionsByDependency: async () => [],
      invalidateFlagChoicesBySource: async () => [],
      invalidateFlagChoicesByDependency: async () => [],
      invalidateCampaignFeatSelectionsByFeatType: async () => [],
      invalidateClassChoicesByDependency: async () => [],
      invalidateBranchSelectionsByDependency: async () => [],
      invalidateSpellChoicesByDependency: async () => [],
      resetAncestryBoostDraft: () => false,
      resetBackgroundBoostDraft: () => false,
      resetClassBoostDraft: () => {
        const hadValues = !!draft.boosts.class.keyAbility;
        draft.boosts.class.keyAbility = null;
        return hadValues;
      },
    });

    expect(result).toMatchObject({
      kind: "changed",
      shouldAdvance: true,
      shouldRender: false,
      warning: null,
      statusNote:
        "New class, so your key ability is cleared. Your deity, class training, class path, and spells need another look, along with your class feats and Free Archetype feats.",
    });
    expect(draft.selections["class-level-1"]?.documentId).toBe("champion");
    expect(draft.boosts.class.keyAbility).toBeNull();
    expect(state.previewValueByStepId.get(step.id)).toBe("test.pack:champion");
    expect(state.recentlyInvalidatedStepIds.has("class-level-1")).toBe(false);
    expect(state.recentlyInvalidatedStepIds.has(SLOT_IDS.abilityBoostsLevel1)).toBe(true);
  });

  it("invalidates class-feature grant choices when the chosen class changes", async () => {
    const draft = createEmptyDraft(1);
    draft.selections["class-level-1"] = selection("class-level-1", "class", "wizard", "Wizard");
    draft.selections["grant-choice-none-classfeature-school-of-unified-magical-theory-feat-level-1"] = selection(
      "grant-choice-none-classfeature-school-of-unified-magical-theory-feat-level-1",
      "feat",
      "counterspell",
      "Counterspell"
    );
    const state = commandState(draft);
    const grantSourceCalls: string[] = [];
    const step: PendingStep = {
      id: "class-level-1",
      level: 1,
      kind: "pick-item",
      slotKind: "class",
      title: "Class",
      description: "",
      required: true,
      slotId: "class-level-1",
      filters: { itemType: "class" },
    };

    const result = await chooseSelectionOption(state, step, "test.pack:fighter", {
      resolveSelection: async () => selection("class-level-1", "class", "fighter", "Fighter"),
      hasDuplicateDraftSelection: () => false,
      resolveSelectionTraits: async () => [],
      resolveSelectionSlug: async (selectionRef) => selectionRef?.documentId ?? null,
      resolveSelectionClassHasSpellcasting: async (selectionRef) => selectionRef?.documentId === "wizard",
      invalidateSelection: () => [],
      invalidateSelectionsByPrefix: () => [],
      invalidateSingletonChoicesBySource: async () => [],
      invalidateGrantSelectionsBySource: async (sourceItemType) => {
        grantSourceCalls.push(sourceItemType);
        if (sourceItemType !== "classfeature") {
          return [];
        }

        delete draft.selections["grant-choice-none-classfeature-school-of-unified-magical-theory-feat-level-1"];
        return ["grant-choice-none-classfeature-school-of-unified-magical-theory-feat-level-1"];
      },
      invalidateGrantSelectionsByDependency: async () => [],
      invalidateFlagChoicesBySource: async () => [],
      invalidateFlagChoicesByDependency: async () => [],
      invalidateCampaignFeatSelectionsByFeatType: async () => [],
      invalidateClassChoicesByDependency: async () => [],
      invalidateBranchSelectionsByDependency: async () => [],
      invalidateSpellChoicesByDependency: async () => [],
      resetAncestryBoostDraft: () => false,
      resetBackgroundBoostDraft: () => false,
      resetClassBoostDraft: () => false,
    });

    expect(result).toMatchObject({
      kind: "changed",
      statusNote:
        "New class. Your deity, class training, class path, and spells need another look, along with your class feats and Free Archetype feats.",
    });
    expect(grantSourceCalls).toContain("classfeature");
    expect(
      draft.selections["grant-choice-none-classfeature-school-of-unified-magical-theory-feat-level-1"]
    ).toBeUndefined();
  });

  it("removes feat-derived spell state when an ancestry replacement removes its source feat", async () => {
    const derivedSpellSlotId = "spell-choice-feat-adapted-cantrip-level-1";
    const draft = createEmptyDraft(1);
    draft.selections[SLOT_IDS.ancestry] = selection(SLOT_IDS.ancestry, "ancestry", "human", "Human");
    draft.selections["ancestry-feat-level-1"] = {
      ...selection("ancestry-feat-level-1", "feat", "adapted-cantrip", "Adapted Cantrip"),
      featType: "ancestry",
    };
    draft.spellChoices[derivedSpellSlotId] = [selection(derivedSpellSlotId, "spell", "detect-magic", "Detect Magic")];
    draft.spellRarityAttestations[derivedSpellSlotId] = {
      version: 1,
      kind: "spell-rarity-access",
      trust: "player-attestation",
      status: "unresolved",
      slotId: derivedSpellSlotId,
      migratedFrom: "legacy-boolean",
    };
    const invalidateOrphanedSpellChoices = vi.fn(async () => {
      expect(draft.selections["ancestry-feat-level-1"]).toBeUndefined();
      delete draft.spellChoices[derivedSpellSlotId];
      delete draft.spellRarityAttestations[derivedSpellSlotId];
      return [derivedSpellSlotId];
    });

    await chooseSelectionOption(commandState(draft), ancestryStep(), "test.pack:dwarf", {
      resolveSelection: async () => selection(SLOT_IDS.ancestry, "ancestry", "dwarf", "Dwarf"),
      hasDuplicateDraftSelection: () => false,
      resolveSelectionTraits: async () => [],
      resolveSelectionSlug: async () => null,
      resolveSelectionClassHasSpellcasting: async () => false,
      invalidateSelection: () => [],
      invalidateSelectionsByPrefix: (prefix) => {
        if (prefix !== SLOT_PREFIXES.ancestryFeat) return [];
        delete draft.selections["ancestry-feat-level-1"];
        return ["ancestry-feat-level-1"];
      },
      invalidateSingletonChoicesBySource: async () => [],
      invalidateGrantSelectionsBySource: async () => [],
      invalidateGrantSelectionsByDependency: async () => [],
      invalidateFlagChoicesBySource: async () => [],
      invalidateFlagChoicesByDependency: async () => [],
      invalidateCampaignFeatSelectionsByFeatType: async () => [],
      invalidateClassChoicesByDependency: async () => [],
      invalidateBranchSelectionsByDependency: async () => [],
      invalidateSpellChoicesByDependency: async () => [],
      invalidateOrphanedSpellChoices,
      resetAncestryBoostDraft: () => false,
      resetBackgroundBoostDraft: () => false,
      resetClassBoostDraft: () => false,
    });

    expect(invalidateOrphanedSpellChoices).toHaveBeenCalledOnce();
    expect(draft.spellChoices[derivedSpellSlotId]).toBeUndefined();
    expect(draft.spellRarityAttestations[derivedSpellSlotId]).toBeUndefined();
  });

  it("keeps the previous class when transition metadata cannot be resolved", async () => {
    const draft = createEmptyDraft(1);
    draft.selections[SLOT_IDS.class] = selection(SLOT_IDS.class, "class", "wizard", "Wizard");
    const step: PendingStep = {
      id: SLOT_IDS.class,
      level: 1,
      kind: "pick-item",
      slotKind: "class",
      title: "Class",
      description: "",
      required: true,
      slotId: SLOT_IDS.class,
      filters: { itemType: "class" },
    };
    const invalidateSelectionsByPrefix = vi.fn(() => []);

    await expect(
      chooseSelectionOption(commandState(draft), step, "test.pack:fighter", {
        resolveSelection: async () => selection(SLOT_IDS.class, "class", "fighter", "Fighter"),
        hasDuplicateDraftSelection: () => false,
        resolveSelectionTraits: async () => [],
        resolveSelectionSlug: async () => {
          throw new Error("Transient pack failure");
        },
        resolveSelectionClassHasSpellcasting: async () => false,
        invalidateSelection: () => [],
        invalidateSelectionsByPrefix,
        invalidateSingletonChoicesBySource: async () => [],
        invalidateGrantSelectionsBySource: async () => [],
        invalidateGrantSelectionsByDependency: async () => [],
        invalidateFlagChoicesBySource: async () => [],
        invalidateFlagChoicesByDependency: async () => [],
        invalidateCampaignFeatSelectionsByFeatType: async () => [],
        invalidateClassChoicesByDependency: async () => [],
        invalidateBranchSelectionsByDependency: async () => [],
        invalidateSpellChoicesByDependency: async () => [],
        resetAncestryBoostDraft: () => false,
        resetBackgroundBoostDraft: () => false,
        resetClassBoostDraft: () => false,
      })
    ).rejects.toThrow("Transient pack failure");

    expect(draft.selections[SLOT_IDS.class]?.documentId).toBe("wizard");
    expect(invalidateSelectionsByPrefix).not.toHaveBeenCalled();
  });

  it("invalidates native and campaign ancestry feats when class spellcasting capability changes", async () => {
    const draft = createEmptyDraft(1);
    draft.selections[SLOT_IDS.class] = selection(SLOT_IDS.class, "class", "wizard", "Wizard");
    draft.selections["ancestry-feat-level-1"] = {
      ...selection("ancestry-feat-level-1", "feat", "adapted-cantrip", "Adapted Cantrip"),
      featType: "ancestry",
    };
    draft.selections["campaign-feat-ancestry-paragon-level-1"] = {
      ...selection("campaign-feat-ancestry-paragon-level-1", "feat", "adapted-cantrip", "Adapted Cantrip"),
      featType: "ancestry",
    };
    draft.selections["campaign-feat-dual-class-level-1"] = {
      ...selection("campaign-feat-dual-class-level-1", "feat", "reactive-shield", "Reactive Shield"),
      featType: "class",
    };
    const state = commandState(draft);
    const step: PendingStep = {
      id: SLOT_IDS.class,
      level: 1,
      kind: "pick-item",
      slotKind: "class",
      title: "Class",
      description: "",
      required: true,
      slotId: SLOT_IDS.class,
      filters: { itemType: "class" },
    };

    const result = await chooseSelectionOption(state, step, "test.pack:fighter", {
      resolveSelection: async () => selection(SLOT_IDS.class, "class", "fighter", "Fighter"),
      hasDuplicateDraftSelection: () => false,
      resolveSelectionTraits: async () => [],
      resolveSelectionSlug: async () => "same-class-slug",
      resolveSelectionClassHasSpellcasting: async (selectionRef) => selectionRef?.documentId === "wizard",
      invalidateSelection: () => [],
      invalidateSelectionsByPrefix: (prefix) => {
        if (prefix !== SLOT_PREFIXES.ancestryFeat) {
          return [];
        }
        delete draft.selections["ancestry-feat-level-1"];
        return ["ancestry-feat-level-1"];
      },
      invalidateSingletonChoicesBySource: async () => [],
      invalidateGrantSelectionsBySource: async () => [],
      invalidateGrantSelectionsByDependency: async () => [],
      invalidateFlagChoicesBySource: async () => [],
      invalidateFlagChoicesByDependency: async () => [],
      invalidateCampaignFeatSelectionsByFeatType: async (featType) => {
        if (featType !== "ancestry") {
          return [];
        }
        delete draft.selections["campaign-feat-ancestry-paragon-level-1"];
        return ["campaign-feat-ancestry-paragon-level-1"];
      },
      invalidateClassChoicesByDependency: async () => [],
      invalidateBranchSelectionsByDependency: async () => [],
      invalidateSpellChoicesByDependency: async () => [],
      resetAncestryBoostDraft: () => false,
      resetBackgroundBoostDraft: () => false,
      resetClassBoostDraft: () => false,
    });

    expect(result.statusNote).toContain("your ancestry feats, class feats, and Free Archetype feats");
    expect(draft.selections["ancestry-feat-level-1"]).toBeUndefined();
    expect(draft.selections["campaign-feat-ancestry-paragon-level-1"]).toBeUndefined();
    expect(draft.selections["campaign-feat-dual-class-level-1"]).toBeDefined();
  });

  it("invalidates Free Archetype follow-ups when their drafted dedication changes", async () => {
    const draft = createEmptyDraft(4);
    draft.selections["class-feat-level-2"] = selection(
      "class-feat-level-2",
      "feat",
      "wizard-dedication",
      "Wizard Dedication"
    );
    draft.selections["archetype-feat-level-2"] = selection(
      "archetype-feat-level-2",
      "feat",
      "basic-wizard-spellcasting",
      "Basic Wizard Spellcasting"
    );
    const state = commandState(draft);
    const step: PendingStep = {
      id: "class-feat-level-2",
      level: 2,
      kind: "pick-item",
      slotKind: "class-feat",
      title: "Level 2 class feat",
      description: "",
      required: true,
      slotId: "class-feat-level-2",
      filters: { itemType: "feat", featTypes: ["class"], maxLevel: 2 },
    };

    const result = await chooseSelectionOption(state, step, "test.pack:sudden-charge", {
      resolveSelection: async () => selection("class-feat-level-2", "feat", "sudden-charge", "Sudden Charge"),
      hasDuplicateDraftSelection: () => false,
      resolveSelectionTraits: async (selectionRef) =>
        selectionRef?.documentId === "wizard-dedication" ? ["archetype", "dedication"] : [],
      resolveSelectionSlug: async () => null,
      resolveSelectionClassHasSpellcasting: async () => false,
      invalidateSelection: () => [],
      invalidateSelectionsByPrefix: (prefix) => {
        const invalidated = Object.keys(draft.selections).filter((slotId) => slotId.startsWith(prefix));
        for (const slotId of invalidated) {
          delete draft.selections[slotId];
        }
        return invalidated;
      },
      invalidateSingletonChoicesBySource: async () => [],
      invalidateGrantSelectionsBySource: async () => [],
      invalidateGrantSelectionsByDependency: async () => [],
      invalidateFlagChoicesBySource: async () => [],
      invalidateFlagChoicesByDependency: async () => [],
      invalidateCampaignFeatSelectionsByFeatType: async () => [],
      invalidateClassChoicesByDependency: async () => [],
      invalidateBranchSelectionsByDependency: async () => [],
      invalidateSpellChoicesByDependency: async () => [],
      resetAncestryBoostDraft: () => false,
      resetBackgroundBoostDraft: () => false,
      resetClassBoostDraft: () => false,
    });

    expect(result.statusNote).toBe("Different dedication. Your Free Archetype feats need another look.");
    expect(draft.selections["class-feat-level-2"]?.name).toBe("Sudden Charge");
    expect(draft.selections["archetype-feat-level-2"]).toBeUndefined();
  });

  it("invalidates dependent class choices and branches when the deity changes", async () => {
    const draft = createEmptyDraft(1);
    draft.selections["deity-level-1"] = selection("deity-level-1", "deity", "iomedae", "Iomedae");
    const state = commandState(draft);
    const step: PendingStep = {
      id: "deity-level-1",
      level: 1,
      kind: "pick-item",
      slotKind: "deity",
      title: "Deity",
      description: "",
      required: true,
      slotId: "deity-level-1",
      filters: { itemType: "deity" },
    };

    const result = await chooseSelectionOption(state, step, "test.pack:sarenrae", {
      resolveSelection: async () => selection("deity-level-1", "deity", "sarenrae", "Sarenrae"),
      hasDuplicateDraftSelection: () => false,
      resolveSelectionTraits: async () => [],
      resolveSelectionSlug: async () => null,
      resolveSelectionClassHasSpellcasting: async () => false,
      invalidateSelection: () => [],
      invalidateSelectionsByPrefix: () => [],
      invalidateSingletonChoicesBySource: async () => [],
      invalidateGrantSelectionsBySource: async () => [],
      invalidateGrantSelectionsByDependency: async () => [],
      invalidateFlagChoicesBySource: async () => [],
      invalidateFlagChoicesByDependency: async () => [],
      invalidateCampaignFeatSelectionsByFeatType: async () => [],
      invalidateClassChoicesByDependency: async () => ["class-choice-champion-sanctification-level-1"],
      invalidateBranchSelectionsByDependency: async () => ["class-branch-cause-level-1"],
      invalidateSpellChoicesByDependency: async () => [],
      resetAncestryBoostDraft: () => false,
      resetBackgroundBoostDraft: () => false,
      resetClassBoostDraft: () => false,
    });

    expect(result).toMatchObject({
      kind: "changed",
      shouldAdvance: true,
      statusNote: "New deity. Your class path and anything else your deity shapes need another look.",
    });
    expect(draft.selections["deity-level-1"]?.documentId).toBe("sarenrae");
  });

  it("invalidates heritage-driven singleton choices even when heritage traits stay the same", async () => {
    const draft = createEmptyDraft(1);
    draft.selections["heritage-level-1"] = selection("heritage-level-1", "heritage", "wintertouched", "Wintertouched");
    const state = commandState(draft);
    const step: PendingStep = {
      id: "heritage-level-1",
      level: 1,
      kind: "pick-item",
      slotKind: "heritage",
      title: "Heritage",
      description: "",
      required: true,
      slotId: "heritage-level-1",
      filters: { itemType: "heritage" },
    };

    const result = await chooseSelectionOption(state, step, "test.pack:arctic-elf", {
      resolveSelection: async () => selection("heritage-level-1", "heritage", "arctic-elf", "Arctic Elf"),
      hasDuplicateDraftSelection: () => false,
      resolveSelectionTraits: async () => ["cold"],
      resolveSelectionSlug: async () => null,
      resolveSelectionClassHasSpellcasting: async () => false,
      invalidateSelection: () => [],
      invalidateSelectionsByPrefix: () => [],
      invalidateSingletonChoicesBySource: async (sourceItemType) =>
        sourceItemType === "heritage" ? ["singleton-choice-heritage-arctic-elf-language-level-1"] : [],
      invalidateGrantSelectionsBySource: async () => [],
      invalidateGrantSelectionsByDependency: async () => [],
      invalidateFlagChoicesBySource: async () => [],
      invalidateFlagChoicesByDependency: async () => [],
      invalidateCampaignFeatSelectionsByFeatType: async () => [],
      invalidateClassChoicesByDependency: async () => [],
      invalidateBranchSelectionsByDependency: async () => [],
      invalidateSpellChoicesByDependency: async () => [],
      resetAncestryBoostDraft: () => false,
      resetBackgroundBoostDraft: () => false,
      resetClassBoostDraft: () => false,
    });

    expect(result).toMatchObject({
      kind: "changed",
      shouldAdvance: true,
      statusNote: "New heritage. Anything it granted, plus your ancestry feats, needs another look.",
    });
    expect(draft.selections["heritage-level-1"]?.documentId).toBe("arctic-elf");
  });

  it("toggles a singleton choice value in the draft", async () => {
    const draft = createEmptyDraft(1);
    const state = commandState(draft, {
      invalidatedSlotIds: ["singleton-choice-background-sponsored-by-family-academySkill-level-1"],
    });
    const step: PendingStep = {
      id: "singleton-choice-background-sponsored-by-family-academySkill-level-1",
      level: 1,
      kind: "singleton-choice",
      slotKind: "singleton-choice",
      title: "Academy Skill",
      description: "",
      required: true,
      slotId: "singleton-choice-background-sponsored-by-family-academySkill-level-1",
      singletonChoice: {
        slotId: "singleton-choice-background-sponsored-by-family-academySkill-level-1",
        sourceItemType: "background",
        sourcePackId: "pf2e.backgrounds",
        sourceDocumentId: "sponsored-by-family",
        sourceUuid: "Compendium.pf2e.backgrounds.Item.sponsored-by-family",
        sourceName: "Sponsored by Family",
        sourceRuleIndex: 0,
        flag: "academySkill",
        prompt: "Choose your trained skill",
        predicate: [],
        rollOption: null,
        options: [
          { value: "diplomacy", label: "Diplomacy", img: null, detail: null },
          { value: "society", label: "Society", img: null, detail: null },
        ],
      },
    };

    const selected = await selectSingletonChoiceValue(state, step, "society");
    expect(selected).toMatchObject({
      kind: "changed",
      shouldAdvance: true,
      shouldRender: false,
    });
    expect(draft.singletonChoices[step.slotId]).toBe("society");

    const cleared = await selectSingletonChoiceValue(state, step, "society");
    expect(cleared).toMatchObject({
      kind: "changed",
      shouldAdvance: false,
      shouldRender: true,
    });
    expect(draft.singletonChoices[step.slotId]).toBeUndefined();
  });

  it("clears singleton follow-up choices that are no longer visible after an upstream singleton choice changes", async () => {
    const draft = createEmptyDraft(1);
    draft.singletonChoices["singleton-choice-background-magical-experiment-magicalExperiment-level-1"] =
      "resistant-skin";
    draft.singletonChoices["singleton-choice-background-magical-experiment-energy1-level-1"] = "acid";
    draft.singletonChoices["singleton-choice-background-other-source-detail-level-1"] = "keep-me";
    const state = commandState(draft);
    const step = magicalExperimentChoiceStep();

    const result = await selectSingletonChoiceValue(state, step, "enhanced-senses", {
      buildPlan: async () => ({
        steps: [step, magicalExperimentSenseStep()],
      }),
    });

    expect(result).toMatchObject({
      kind: "changed",
      shouldAdvance: true,
    });
    expect(draft.singletonChoices["singleton-choice-background-magical-experiment-magicalExperiment-level-1"]).toBe(
      "enhanced-senses"
    );
    expect(draft.singletonChoices["singleton-choice-background-magical-experiment-energy1-level-1"]).toBeUndefined();
    expect(draft.singletonChoices["singleton-choice-background-other-source-detail-level-1"]).toBe("keep-me");
    expect(state.recentlyInvalidatedStepIds.has("singleton-choice-background-magical-experiment-energy1-level-1")).toBe(
      true
    );
  });

  it("toggles language choices and warns when the step is full", async () => {
    const draft = createEmptyDraft(1);
    const state = commandState(draft);
    const step: PendingStep = {
      id: "language-choice-level-1",
      level: 1,
      kind: "language-choice",
      slotKind: "language-choice",
      title: "Bonus languages",
      description: "",
      required: true,
      slotId: "language-choice-level-1",
      languageChoice: {
        slotId: "language-choice-level-1",
        sourceItemType: "ancestry",
        sourceName: "Human",
        grantedLanguages: ["common"],
        count: 1,
        options: [
          { value: "draconic", label: "Draconic", requiresGmApproval: false },
          { value: "dwarven", label: "Dwarven", requiresGmApproval: false },
        ],
      },
    };

    const selected = await toggleLanguageChoiceValue(state, step, "draconic");
    expect(selected).toMatchObject({
      kind: "changed",
      shouldAdvance: true,
      shouldRender: false,
    });
    expect(draft.languageChoices[step.slotId]).toEqual(["draconic"]);

    const warning = await toggleLanguageChoiceValue(state, step, "dwarven");
    expect(warning).toMatchObject({
      kind: "warning",
      warning: "language-choice-full",
    });

    const cleared = await toggleLanguageChoiceValue(state, step, "draconic");
    expect(cleared).toMatchObject({
      kind: "changed",
      shouldAdvance: false,
      shouldRender: true,
    });
    expect(draft.languageChoices[step.slotId]).toBeUndefined();
  });

  it("invalidates deity-dependent branches when sanctification changes", async () => {
    const draft = createEmptyDraft(1);
    draft.classChoices["class-choice-champion-sanctification-level-1"] = "holy";
    const state = commandState(draft, { invalidatedSlotIds: ["class-choice-champion-sanctification-level-1"] });
    const step: PendingStep = {
      id: "class-choice-champion-sanctification-level-1",
      level: 1,
      kind: "class-choice",
      slotKind: "class-choice",
      title: "Sanctification",
      description: "",
      required: true,
      slotId: "class-choice-champion-sanctification-level-1",
      classChoice: {
        slotId: "class-choice-champion-sanctification-level-1",
        sourcePackId: "pf2e.classfeatures",
        sourceDocumentId: "champion-deity",
        sourceUuid: "Compendium.pf2e.classfeatures.Item.champion-deity",
        sourceName: "Champion Deity",
        sourceRuleIndex: 0,
        flag: "sanctification",
        classSlug: "champion",
        dependsOn: "deity",
        options: [],
      },
    };

    const result = await selectClassChoiceValue(state, step, "unholy", {
      invalidateSelectionsByPrefix: () => [],
      invalidateBranchSelectionsByDependency: async () => ["class-branch-cause-level-1"],
      invalidateClassChoicesBySourceChoice: async () => [],
      invalidateGrantSelectionsBySource: async () => [],
      invalidateFlagChoicesBySource: async () => [],
      invalidateSpellChoicesByDependency: async () => [],
    });

    expect(result).toMatchObject({
      kind: "changed",
      shouldAdvance: true,
      shouldRender: false,
      statusNote: "Sanctification changed. Your class path needs another look.",
    });
    expect(draft.classChoices[step.slotId]).toBe("unholy");
    expect(state.recentlyInvalidatedStepIds.has(step.slotId)).toBe(false);
  });

  it("clears stale branch, grant, and spell choices when a class choice changes", async () => {
    const gateChoiceSlotId = "class-choice-kineticist-kinetic-gate-level-1";
    const elementTwoSlotId = "class-branch-kineticist-element-two-level-1";
    const grantSlotId = "grant-choice-none-classfeature-air-gate-impulse-level-1";
    const spellSlotId = "spell-choice-summoner-repertoire-rank-1-level-1";
    const draft = createEmptyDraft(1);
    draft.classChoices[gateChoiceSlotId] = "dual-gate";
    draft.branchSelections[elementTwoSlotId] = selection(elementTwoSlotId, "feat", "air-gate", "Air Gate");
    draft.selections[grantSlotId] = selection(grantSlotId, "feat", "air-impulse", "Air Impulse");
    draft.spellChoices[spellSlotId] = [selection(spellSlotId, "spell", "summon-spell", "Summon Spell")];
    const state = commandState(draft, { invalidatedSlotIds: [gateChoiceSlotId] });
    const invalidatedPrefixes: string[] = [];
    const invalidatedGrantSources: string[] = [];
    const invalidatedSpellDependencies: string[] = [];
    const step: PendingStep = {
      id: gateChoiceSlotId,
      level: 1,
      kind: "class-choice",
      slotKind: "class-choice",
      title: "Kinetic Gate",
      description: "",
      required: true,
      slotId: gateChoiceSlotId,
      classChoice: {
        slotId: gateChoiceSlotId,
        sourcePackId: "pf2e.classfeatures",
        sourceDocumentId: "kinetic-gate",
        sourceUuid: "Compendium.pf2e.classfeatures.Item.kinetic-gate",
        sourceName: "Kinetic Gate",
        sourceRuleIndex: 0,
        flag: "kineticGate",
        rollOption: "kinetic-gate",
        classSlug: "kineticist",
        dependsOn: "class",
        options: [],
      },
    };

    const result = await selectClassChoiceValue(state, step, "single-gate", {
      invalidateSelectionsByPrefix: (prefix) => {
        invalidatedPrefixes.push(prefix);
        if (prefix === SLOT_PREFIXES.classBranch) {
          delete draft.branchSelections[elementTwoSlotId];
          return [elementTwoSlotId];
        }
        return [];
      },
      invalidateBranchSelectionsByDependency: async () => [],
      invalidateClassChoicesBySourceChoice: async () => [],
      invalidateGrantSelectionsBySource: async (sourceItemType) => {
        invalidatedGrantSources.push(sourceItemType);
        if (sourceItemType === "classfeature") {
          delete draft.selections[grantSlotId];
          return [grantSlotId];
        }
        return [];
      },
      invalidateFlagChoicesBySource: async () => [],
      invalidateSpellChoicesByDependency: async (dependency) => {
        invalidatedSpellDependencies.push(dependency);
        if (dependency === "class-branch") {
          delete draft.spellChoices[spellSlotId];
          return [spellSlotId];
        }
        return [];
      },
    } as any);

    expect(result).toMatchObject({
      kind: "changed",
      shouldAdvance: true,
      statusNote: "That choice changed. Your class path, class features, and spells need another look.",
    });
    expect(draft.classChoices[gateChoiceSlotId]).toBe("single-gate");
    expect(draft.branchSelections[elementTwoSlotId]).toBeUndefined();
    expect(draft.selections[grantSlotId]).toBeUndefined();
    expect(draft.spellChoices[spellSlotId]).toBeUndefined();
    expect(invalidatedPrefixes).toContain(SLOT_PREFIXES.classBranch);
    expect(invalidatedGrantSources).toContain("classfeature");
    expect(invalidatedSpellDependencies).toContain("class-branch");
    expect(state.recentlyInvalidatedStepIds.has(gateChoiceSlotId)).toBe(false);
  });

  it("clears stale same-item dependent class choices when a prerequisite class choice changes", async () => {
    const elementSlotId = "class-choice-elemental-instinct-elementalInstinctElement-level-1";
    const damageSlotId = "class-choice-elemental-instinct-elementalInstinctDamage-level-1";
    const sourceUuid = "Compendium.pf2e.classfeatures.Item.0jSS6pgNXsC8k4o7";
    const draft = createEmptyDraft(1);
    draft.classChoices[elementSlotId] = "water";
    draft.classChoices[damageSlotId] = "cold";
    const state = commandState(draft, { invalidatedSlotIds: [elementSlotId] });
    const invalidatedSourceChoices: Array<{ sourceUuid: string; flag: string }> = [];
    const step: PendingStep = {
      id: elementSlotId,
      level: 1,
      kind: "class-choice",
      slotKind: "class-choice",
      title: "Element",
      description: "",
      required: true,
      slotId: elementSlotId,
      classChoice: {
        slotId: elementSlotId,
        sourcePackId: "pf2e.classfeatures",
        sourceDocumentId: "elemental-instinct",
        sourceUuid,
        sourceName: "Elemental Instinct",
        sourceRuleIndex: 0,
        flag: "elementalInstinctElement",
        rollOption: "elemental-instinct",
        classSlug: "barbarian",
        dependsOn: "class",
        options: [],
      },
    };

    const result = await selectClassChoiceValue(state, step, "air", {
      invalidateSelectionsByPrefix: () => [],
      invalidateBranchSelectionsByDependency: async () => [],
      invalidateClassChoicesBySourceChoice: async (dependencySourceUuid, flag) => {
        invalidatedSourceChoices.push({ sourceUuid: dependencySourceUuid, flag });
        if (dependencySourceUuid === sourceUuid && flag === "elementalInstinctElement") {
          delete draft.classChoices[damageSlotId];
          return [damageSlotId];
        }
        return [];
      },
      invalidateGrantSelectionsBySource: async () => [],
      invalidateFlagChoicesBySource: async () => [],
      invalidateSpellChoicesByDependency: async () => [],
    });

    expect(result).toMatchObject({
      kind: "changed",
      shouldAdvance: true,
      statusNote: "That choice changed. Your class path, class features, and spells need another look.",
    });
    expect(draft.classChoices[elementSlotId]).toBe("air");
    expect(draft.classChoices[damageSlotId]).toBeUndefined();
    expect(invalidatedSourceChoices).toEqual([{ sourceUuid, flag: "elementalInstinctElement" }]);
  });

  describe.each([1, 5] as const)("reviewed Wand damage choice at level %i", (level) => {
    it.each([
      ["cold", "electricity"],
      ["cold", "fire"],
      ["electricity", "cold"],
      ["electricity", "fire"],
      ["fire", "cold"],
      ["fire", "electricity"],
    ])("switches %s to %s without clearing implement ancestors or native equipment", async (previous, next) => {
      const step = wandDamageChoiceStep(level);
      const { draft, state, deps } = wandDamageCommandFixture(step);
      draft.classChoices[step.slotId] = previous;
      const implementSelections = { ...draft.branchSelections };
      const nativeAcquisition = draft.acquisition;
      const acquisitionSnapshot = structuredClone(nativeAcquisition);

      const result = await selectClassChoiceValue(state, step, next, deps);

      expect(result).toMatchObject({ kind: "changed", shouldAdvance: true });
      expect(draft.classChoices[step.slotId]).toBe(next);
      expect(draft.classChoices[WAND_DEPENDENT_SLOT]).toBeUndefined();
      expect(draft.classChoices[UNRELATED_CLASS_CHOICE_SLOT]).toBe("keep-me");
      expect(draft.branchSelections).toEqual(implementSelections);
      for (const [slotId, implement] of Object.entries(implementSelections)) {
        expect(draft.branchSelections[slotId]).toBe(implement);
      }
      expect(draft.acquisition).toBe(nativeAcquisition);
      expect(draft.acquisition).toEqual(acquisitionSnapshot);
      expect(state.recentlyInvalidatedStepIds.has(step.slotId)).toBe(false);
      expect(deps.invalidateClassChoicesBySourceChoice).toHaveBeenCalledExactlyOnceWith(
        step.classChoice.sourceUuid,
        "initiateBenefitWand"
      );
      expectNoBroadClassChoiceInvalidation(deps);
    });

    it.each([
      "cold",
      "electricity",
      "fire",
    ])("toggles off %s without clearing implement ancestors or native equipment", async (value) => {
      const step = wandDamageChoiceStep(level);
      const { draft, state, deps } = wandDamageCommandFixture(step);
      draft.classChoices[step.slotId] = value;
      const implementSelections = { ...draft.branchSelections };
      const nativeAcquisition = draft.acquisition;
      const acquisitionSnapshot = structuredClone(nativeAcquisition);

      const result = await selectClassChoiceValue(state, step, value, deps);

      expect(result).toMatchObject({ kind: "changed", shouldAdvance: false, shouldRender: true });
      expect(draft.classChoices[step.slotId]).toBeUndefined();
      expect(draft.classChoices[WAND_DEPENDENT_SLOT]).toBeUndefined();
      expect(draft.classChoices[UNRELATED_CLASS_CHOICE_SLOT]).toBe("keep-me");
      expect(draft.branchSelections).toEqual(implementSelections);
      for (const [slotId, implement] of Object.entries(implementSelections)) {
        expect(draft.branchSelections[slotId]).toBe(implement);
      }
      expect(draft.acquisition).toBe(nativeAcquisition);
      expect(draft.acquisition).toEqual(acquisitionSnapshot);
      expect(state.recentlyInvalidatedStepIds.has(step.slotId)).toBe(false);
      expect(deps.invalidateClassChoicesBySourceChoice).toHaveBeenCalledExactlyOnceWith(
        step.classChoice.sourceUuid,
        "initiateBenefitWand"
      );
      expectNoBroadClassChoiceInvalidation(deps);
    });

    it("ignores an unrecognized damage value without changing the draft or invalidating dependents", async () => {
      const step = wandDamageChoiceStep(level);
      const { draft, state, deps } = wandDamageCommandFixture(step);
      draft.classChoices[step.slotId] = "cold";
      const snapshot = structuredClone(draft);

      const result = await selectClassChoiceValue(state, step, "acid", deps);

      expect(result).toMatchObject({ kind: "noop", shouldAdvance: false, shouldRender: false });
      expect(draft).toEqual(snapshot);
      expect(state.recentlyInvalidatedStepIds.has(step.slotId)).toBe(true);
      expect(deps.invalidateClassChoicesBySourceChoice).not.toHaveBeenCalled();
      expectNoBroadClassChoiceInvalidation(deps);
    });
  });

  it.each<[string, (step: ClassChoiceStep) => void]>([
    [
      "unrecognized source UUID",
      (step) => {
        step.classChoice.sourceUuid = "Compendium.pf2e.classfeatures.Item.unknown";
      },
    ],
    [
      "unrecognized source pack",
      (step) => {
        step.classChoice.sourcePackId = "custom.classfeatures";
      },
    ],
    [
      "unrecognized source document",
      (step) => {
        step.classChoice.sourceDocumentId = "unknown";
      },
    ],
    [
      "unrecognized source rule",
      (step) => {
        step.classChoice.sourceRuleIndex = 0;
      },
    ],
    [
      "unrecognized step ID",
      (step) => {
        step.id = "class-choice-other-level-1";
      },
    ],
    [
      "unrecognized step slot",
      (step) => {
        step.slotId = "class-choice-other-level-1";
      },
    ],
    [
      "unrecognized choice slot",
      (step) => {
        step.classChoice.slotId = "class-choice-other-level-1";
      },
    ],
    [
      "unrecognized flag",
      (step) => {
        step.classChoice.flag = "otherWandDamage";
      },
    ],
    [
      "unrecognized roll option",
      (step) => {
        step.classChoice.rollOption = "other-wand-damage";
      },
    ],
    [
      "unrecognized class",
      (step) => {
        step.classChoice.classSlug = "wizard";
      },
    ],
    [
      "unrecognized dependency",
      (step) => {
        step.classChoice.dependsOn = "deity";
      },
    ],
    [
      "missing damage option",
      (step) => {
        step.classChoice.options.pop();
      },
    ],
    [
      "additional damage option",
      (step) => {
        step.classChoice.options.push({ value: "acid", label: "Acid", img: null, detail: null });
      },
    ],
    [
      "duplicate damage options",
      (step) => {
        step.classChoice.options[1] = { ...step.classChoice.options[0] };
      },
    ],
    [
      "unrecognized damage option",
      (step) => {
        step.classChoice.options[1].value = "acid";
      },
    ],
    [
      "unqualified step kind",
      (step) => {
        Object.assign(step, { kind: "pick-item" });
      },
    ],
    [
      "unqualified level",
      (step) => {
        Object.assign(step, { level: 9 });
      },
    ],
  ])("keeps conservative class-choice invalidation for a Wand-like choice with %s", async (_name, mutate) => {
    const step = wandDamageChoiceStep(1);
    mutate(step);
    const { draft, state, deps } = wandDamageCommandFixture(step);
    draft.classChoices[step.slotId] = "cold";

    const result = await selectClassChoiceValue(state, step, "fire", deps);

    expect(result).toMatchObject({ kind: "changed", shouldAdvance: true });
    expect(draft.classChoices[step.slotId]).toBe("fire");
    expect(draft.branchSelections).toEqual({});
    expect(deps.invalidateSelectionsByPrefix).toHaveBeenCalledExactlyOnceWith(SLOT_PREFIXES.classBranch);
    expect(deps.invalidateGrantSelectionsBySource).toHaveBeenCalledExactlyOnceWith("classfeature");
    expect(deps.invalidateFlagChoicesBySource).toHaveBeenCalledExactlyOnceWith("classfeature");
    expect(deps.invalidateSpellChoicesByDependency).toHaveBeenCalledExactlyOnceWith("class-branch");
  });

  it("rejects duplicate spell selections already chosen elsewhere", async () => {
    const draft = createEmptyDraft(1);
    draft.spellChoices["spell-choice-wizard-rank-1-level-1"] = [
      selection("spell-choice-wizard-rank-1-level-1", "spell", "magic-missile", "Magic Missile"),
    ];
    const state = commandState(draft);
    const step: PendingStep = {
      id: "spell-choice-wizard-cantrip-level-1",
      level: 1,
      kind: "spell-choice",
      slotKind: "spell-choice",
      title: "Arcane cantrip",
      description: "",
      required: true,
      slotId: "spell-choice-wizard-cantrip-level-1",
      filters: { itemType: "spell" },
      spellChoice: {
        slotId: "spell-choice-wizard-cantrip-level-1",
        sourcePackId: "pf2e.classfeatures",
        sourceDocumentId: "wizard-spellcasting",
        sourceUuid: "Compendium.pf2e.classfeatures.Item.wizard-spellcasting",
        sourceName: "Wizard Spellcasting",
        classSlug: "wizard",
        dependsOn: "class",
        destination: {
          type: "spellbook",
          key: "wizard-arcane-known",
          label: "Arcane spells",
          entryName: "Arcane Spells",
          tradition: "arcane",
          ability: "int",
          prepared: "prepared",
        },
        count: 1,
        minRank: 0,
        maxRank: 0,
        cantrip: true,
        curriculumSpellNames: [],
        additionalAllowedSpellNames: [],
        restrictToCommon: true,
      },
    };

    const result = await setSpellChoiceSelection(state, step, "test.pack:magic-missile", "add", {
      resolveSelection: async () =>
        selection("spell-choice-wizard-cantrip-level-1", "spell", "magic-missile", "Magic Missile"),
      selectionExistsOnActor: () => false,
      destinationKeyForSlotId: () => "wizard-arcane-known",
    });

    expect(result).toMatchObject({
      kind: "warning",
      warning: "duplicate-selection",
      shouldAdvance: false,
      shouldRender: false,
    });
    expect(draft.spellChoices[step.slotId]).toEqual([]);
  });

  it("allows the same spell selection in a different spellcasting destination", async () => {
    const draft = createEmptyDraft(1);
    draft.spellChoices["spell-choice-palatine-divine"] = [
      selection("spell-choice-palatine-divine", "spell", "guidance", "Guidance"),
    ];
    const state = commandState(draft);
    const step = spellChoiceStep("spell-choice-palatine-occult", "palatine-detective-occult-innate", "occult");

    const result = await setSpellChoiceSelection(state, step, "test.pack:guidance", "add", {
      resolveSelection: async () => selection(step.slotId, "spell", "guidance", "Guidance"),
      selectionExistsOnActor: () => false,
      destinationKeyForSlotId: () => "palatine-detective-divine-innate",
    });

    expect(result).toMatchObject({ kind: "changed", shouldAdvance: true });
    expect(draft.spellChoices[step.slotId]?.map((entry) => entry.documentId)).toEqual(["guidance"]);
  });

  it("keeps repeated add and remove requests idempotent until the new buttons render", async () => {
    const draft = createEmptyDraft(1);
    const state = commandState(draft);
    const step = spellChoiceStep("spell-choice-palatine-occult", "palatine-detective-occult-innate", "occult");
    const queue = new SemanticCommandQueue();
    const resolveSelection = vi.fn(async () => selection(step.slotId, "spell", "guidance", "Guidance"));
    const request = (intent: "add" | "remove") =>
      queue.enqueue(() =>
        setSpellChoiceSelection(state, step, "test.pack:guidance", intent, {
          resolveSelection,
          selectionExistsOnActor: () => false,
        })
      );

    expect(await Promise.all([request("add"), request("add")])).toMatchObject([
      { kind: "changed", shouldAdvance: true },
      { kind: "noop", shouldAdvance: false },
    ]);
    expect(draft.spellChoices[step.slotId]?.map((entry) => entry.documentId)).toEqual(["guidance"]);
    expect(await Promise.all([request("remove"), request("remove")])).toMatchObject([
      { kind: "changed", shouldAdvance: false },
      { kind: "noop", shouldAdvance: false },
    ]);
    expect(draft.spellChoices[step.slotId]).toBeUndefined();
    expect(resolveSelection).toHaveBeenCalledTimes(1);
    expect(await request("add")).toMatchObject({ kind: "changed", shouldAdvance: true });
  });

  it("removes a selected spell directly even when it is no longer in the option catalog", async () => {
    const draft = createEmptyDraft(1);
    const step = spellChoiceStep("spell-choice-palatine-occult", "palatine-detective-occult-innate", "occult");
    draft.spellChoices[step.slotId] = [selection(step.slotId, "spell", "guidance", "Guidance")];
    const state = commandState(draft, { invalidatedSlotIds: [step.slotId] });
    let attemptedResolution = false;

    const result = await setSpellChoiceSelection(state, step, "test.pack:guidance", "remove", {
      resolveSelection: async () => {
        attemptedResolution = true;
        return null;
      },
      selectionExistsOnActor: () => false,
    });

    expect(result).toMatchObject({
      kind: "changed",
      shouldRender: true,
      shouldAdvance: false,
      warning: null,
    });
    expect(attemptedResolution).toBe(false);
    expect(draft.spellChoices[step.slotId]).toBeUndefined();
    expect(state.recentlyInvalidatedStepIds.has(step.slotId)).toBe(false);
  });

  it("adds a spell choice and advances when the slot becomes full", async () => {
    const draft = createEmptyDraft(1);
    draft.spellChoices["spell-choice-cleric-rank-1-level-1"] = [
      selection("spell-choice-cleric-rank-1-level-1", "spell", "heal", "Heal"),
    ];
    const state = commandState(draft, { invalidatedSlotIds: ["spell-choice-cleric-rank-1-level-1"] });
    const step: PendingStep = {
      id: "spell-choice-cleric-rank-1-level-1",
      level: 1,
      kind: "spell-choice",
      slotKind: "spell-choice",
      title: "Divine spells",
      description: "",
      required: true,
      slotId: "spell-choice-cleric-rank-1-level-1",
      filters: { itemType: "spell" },
      spellChoice: {
        slotId: "spell-choice-cleric-rank-1-level-1",
        sourcePackId: "pf2e.classfeatures",
        sourceDocumentId: "cleric-spellcasting",
        sourceUuid: "Compendium.pf2e.classfeatures.Item.cleric-spellcasting",
        sourceName: "Cleric Spellcasting",
        classSlug: "cleric",
        dependsOn: "class",
        destination: {
          type: "prepared",
          key: "cleric-divine-prepared",
          label: "Divine prepared spells",
          entryName: "Divine Prepared Spells",
          tradition: "divine",
          ability: "wis",
          prepared: "prepared",
        },
        count: 2,
        minRank: 1,
        maxRank: 1,
        cantrip: false,
        curriculumSpellNames: [],
        additionalAllowedSpellNames: [],
        restrictToCommon: true,
      },
    };

    const result = await setSpellChoiceSelection(state, step, "test.pack:bless", "add", {
      resolveSelection: async () => selection(step.slotId, "spell", "bless", "Bless"),
      selectionExistsOnActor: () => false,
    });

    expect(result).toMatchObject({
      kind: "changed",
      shouldAdvance: true,
      shouldRender: false,
      warning: null,
    });
    expect(draft.spellChoices[step.slotId]?.map((entry) => entry.documentId)).toEqual(["heal", "bless"]);
    expect(state.recentlyInvalidatedStepIds.has(step.slotId)).toBe(false);
  });

  it("allows a spell choice to become temporarily over-selected without advancing again", async () => {
    const step = spellChoiceStep("spell-choice-palatine-occult", "palatine-detective-occult-innate", "occult");
    const draft = createEmptyDraft(1);
    draft.spellChoices[step.slotId] = [selection(step.slotId, "spell", "guidance", "Guidance")];
    const state = commandState(draft);

    const added = await setSpellChoiceSelection(state, step, "test.pack:bless", "add", {
      resolveSelection: async () => selection(step.slotId, "spell", "bless", "Bless"),
      selectionExistsOnActor: () => false,
    });

    expect(added).toMatchObject({
      kind: "changed",
      shouldAdvance: false,
      shouldRender: true,
      warning: null,
    });
    expect(draft.spellChoices[step.slotId]?.map((entry) => entry.documentId)).toEqual(["guidance", "bless"]);

    const corrected = await setSpellChoiceSelection(state, step, "test.pack:bless", "remove", {
      resolveSelection: async () => null,
      selectionExistsOnActor: () => false,
    });

    expect(corrected).toMatchObject({ kind: "changed", shouldAdvance: false, shouldRender: true });
    expect(draft.spellChoices[step.slotId]?.map((entry) => entry.documentId)).toEqual(["guidance"]);
  });
});

const WAND_DAMAGE_SOURCE_UUID = "Compendium.pf2e.classfeatures.Item.YbRVsHfmhPXLfCTB";
const WAND_DEPENDENT_SLOT = "class-choice-wand-dependent-level-5";
const UNRELATED_CLASS_CHOICE_SLOT = "class-choice-unrelated-level-1";

function wandDamageChoiceStep(level: 1 | 5): ClassChoiceStep {
  const slotId = `class-choice-initiate-benefit-wand-initiateBenefitWand-level-${level}`;
  return {
    id: slotId,
    level,
    kind: "class-choice",
    slotKind: "class-choice",
    title: "Wand damage type",
    description: "",
    required: true,
    slotId,
    classChoice: {
      slotId,
      sourcePackId: "pf2e.classfeatures",
      sourceDocumentId: "YbRVsHfmhPXLfCTB",
      sourceUuid: WAND_DAMAGE_SOURCE_UUID,
      sourceName: "Initiate Benefit (Wand)",
      sourceRuleIndex: 1,
      flag: "initiateBenefitWand",
      rollOption: "wand-initiate-damage-type",
      classSlug: "thaumaturge",
      dependsOn: "class",
      options: ["cold", "electricity", "fire"].map((value) => ({ value, label: value, img: null, detail: null })),
    },
  };
}

function wandDamageCommandFixture(step: ClassChoiceStep) {
  const draft = createEmptyDraft(5);
  const grants = (["first", "second"] as const).map((origin) => {
    const wandOrigin = step.level === 5 ? "second" : "first";
    const implement = origin === wandOrigin ? "wand" : "bell";
    const profileId = `thaumaturge-${implement}-implement-${origin}` as const;
    const route = supportedPhysicalGrantRoute(profileId)!;
    const slotId = route.grant.originSourceSlotId!;
    draft.branchSelections[slotId] = {
      ...selection(slotId, "feat", route.grant.originSourceUuid.split(".").at(-1)!, implement),
      packId: "pf2e.classfeatures",
      uuid: route.grant.originSourceUuid,
      level: origin === "first" ? 1 : 5,
    };
    return createPlannedClassGrant({
      profileId,
      grantId: route.grant.grantId!,
      origin: { sourceSlotId: slotId, sourceUuid: route.grant.originSourceUuid },
      granterSourceUuid: route.grant.granterSourceUuid,
      expected: { sourceUuid: route.grant.expectedSourceUuid!, quantity: 1, itemType: "equipment" },
      nativeGrantChainSourceUuids: route.grant.nativeGrantChainSourceUuids,
      materializer: "pf2e-native",
      eligibilityKind: "fixed-class-grant",
      resaleRule: "normal",
      eligibilityEvidence: { kind: "fixed-native-profile" },
    });
  });
  draft.acquisition = acquisitionFixture({
    plannedClassGrants: grants,
    lines: [
      ...grants.map((grant) =>
        acquisitionLine({
          lineId: `native:${grant.grantId}`,
          sourceUuid: grant.expected.sourceUuid,
          itemLevel: 0,
          funding: { lane: "class-grant", grant: { plannedGrantId: grant.grantId } },
          stackingIntent: "separate",
          price: acquisitionPrice({ basePrice: { kind: "priced", value: {} }, sizeSensitive: false }),
        })
      ),
      acquisitionLine({ lineId: "currency-purchase" }),
    ],
  }).draft;
  draft.classChoices[WAND_DEPENDENT_SLOT] = "clear-me";
  draft.classChoices[UNRELATED_CLASS_CHOICE_SLOT] = "keep-me";
  const state = commandState(draft, { invalidatedSlotIds: [step.slotId] });
  const deps = {
    invalidateSelectionsByPrefix: vi.fn((prefix: string) => {
      const invalidated = Object.keys(draft.branchSelections).filter((slotId) => slotId.startsWith(prefix));
      for (const slotId of invalidated) delete draft.branchSelections[slotId];
      return invalidated;
    }),
    invalidateBranchSelectionsByDependency: vi.fn(async (_dependency: "class" | "deity") => []),
    invalidateClassChoicesBySourceChoice: vi.fn(async (sourceUuid: string, flag: string) => {
      if (sourceUuid !== WAND_DAMAGE_SOURCE_UUID || flag !== "initiateBenefitWand") return [];
      delete draft.classChoices[WAND_DEPENDENT_SLOT];
      return [WAND_DEPENDENT_SLOT];
    }),
    invalidateGrantSelectionsBySource: vi.fn(async (_sourceItemType: "classfeature") => []),
    invalidateFlagChoicesBySource: vi.fn(async (_sourceItemType: "classfeature") => []),
    invalidateSpellChoicesByDependency: vi.fn(async (_dependency: "class-branch") => []),
  };
  return { draft, state, deps };
}

function expectNoBroadClassChoiceInvalidation(deps: ReturnType<typeof wandDamageCommandFixture>["deps"]): void {
  expect(deps.invalidateSelectionsByPrefix).not.toHaveBeenCalled();
  expect(deps.invalidateBranchSelectionsByDependency).not.toHaveBeenCalled();
  expect(deps.invalidateGrantSelectionsBySource).not.toHaveBeenCalled();
  expect(deps.invalidateFlagChoicesBySource).not.toHaveBeenCalled();
  expect(deps.invalidateSpellChoicesByDependency).not.toHaveBeenCalled();
}

function commandState(
  draft = createEmptyDraft(1),
  options: {
    invalidatedSlotIds?: string[];
  } = {}
): SelectionCommandState {
  return {
    draft,
    previewValueByStepId: new Map(),
    recentlyInvalidatedStepIds: new Set(options.invalidatedSlotIds ?? []),
  };
}

function spellChoiceStep(slotId: string, destinationKey: string, tradition: string): PendingStep {
  return {
    id: slotId,
    level: 1,
    kind: "spell-choice",
    slotKind: "spell-choice",
    title: slotId,
    description: "",
    required: true,
    slotId,
    filters: { itemType: "spell" },
    spellChoice: {
      slotId,
      sourcePackId: "pf2e.classfeatures",
      sourceDocumentId: "palatine-detective",
      sourceUuid: "Compendium.pf2e.classfeatures.Item.palatine-detective",
      sourceName: "Palatine Detective",
      classSlug: "investigator",
      dependsOn: "class-branch",
      destination: {
        type: "innate",
        key: destinationKey,
        label: destinationKey,
        entryName: destinationKey,
        tradition,
        ability: "int",
        prepared: "innate",
      },
      count: 1,
      minRank: 0,
      maxRank: 0,
      cantrip: true,
      curriculumSpellNames: [],
      requiresCurriculum: false,
      additionalAllowedSpellNames: [],
      restrictToCommon: true,
    },
  };
}

function ancestryStep(): PendingStep {
  return {
    id: SLOT_IDS.ancestry,
    level: 1,
    kind: "pick-item",
    slotKind: "ancestry",
    title: "Ancestry",
    description: "",
    required: true,
    slotId: SLOT_IDS.ancestry,
    filters: { itemType: "ancestry" },
  };
}

function selection(slotId: string, itemType: string, documentId: string, name = documentId): SelectionRef {
  return {
    slotId,
    packId: "test.pack",
    documentId,
    uuid: `Compendium.test.pack.Item.${documentId}`,
    itemType,
    featType: itemType === "feat" ? "class" : null,
    name,
    level: 1,
  };
}

function magicalExperimentChoiceStep(): PendingStep {
  return {
    id: "singleton-choice-background-magical-experiment-magicalExperiment-level-1",
    level: 1,
    kind: "singleton-choice",
    slotKind: "singleton-choice",
    title: "Magical Experiment",
    description: "",
    required: true,
    slotId: "singleton-choice-background-magical-experiment-magicalExperiment-level-1",
    singletonChoice: {
      slotId: "singleton-choice-background-magical-experiment-magicalExperiment-level-1",
      sourceItemType: "background",
      sourcePackId: "pf2e.backgrounds",
      sourceDocumentId: "magical-experiment",
      sourceUuid: "Compendium.pf2e.backgrounds.Item.magical-experiment",
      sourceName: "Magical Experiment",
      sourceRuleIndex: 0,
      flag: "magicalExperiment",
      prompt: null,
      predicate: [],
      rollOption: "background:magical-experiment",
      options: [
        { value: "enhanced-senses", label: "Enhanced Senses", img: null, detail: null },
        { value: "resistant-skin", label: "Resistant Skin", img: null, detail: null },
      ],
    },
  };
}

function classArchetypeStep(): PendingStep {
  return {
    id: "class-archetype-doctrine-level-1",
    level: 1,
    kind: "class-archetype",
    slotKind: "class-archetype",
    title: "Doctrine: standard or archetype",
    description: "",
    required: true,
    slotId: "class-archetype-doctrine-level-1",
    classArchetype: {
      slotId: "class-archetype-doctrine-level-1",
      standardValue: "standard",
      sourceName: "Doctrine",
      selector: {
        slotId: "class-branch-doctrine-level-1",
        selectorPackId: "pf2e.classfeatures",
        selectorDocumentId: "doctrine",
        selectorUuid: "Compendium.pf2e.classfeatures.Item.doctrine",
        selectorName: "Doctrine",
        selectorRuleIndex: 0,
        flag: "doctrine",
        optionTag: "cleric-doctrine",
        classSlug: "cleric",
        dependsOn: "class",
      },
      options: [
        { value: "standard", label: "Standard class path", img: null, detail: null },
        { value: "battle-creed", label: "Battle Creed", img: null, detail: null },
      ],
    },
  };
}

function magicalExperimentSenseStep(): PendingStep {
  return {
    id: "singleton-choice-background-magical-experiment-background:magical-experiment:enhanced-senses-level-1",
    level: 1,
    kind: "singleton-choice",
    slotKind: "singleton-choice",
    title: "Sense",
    description: "",
    required: true,
    slotId: "singleton-choice-background-magical-experiment-background:magical-experiment:enhanced-senses-level-1",
    singletonChoice: {
      slotId: "singleton-choice-background-magical-experiment-background:magical-experiment:enhanced-senses-level-1",
      sourceItemType: "background",
      sourcePackId: "pf2e.backgrounds",
      sourceDocumentId: "magical-experiment",
      sourceUuid: "Compendium.pf2e.backgrounds.Item.magical-experiment",
      sourceName: "Magical Experiment",
      sourceRuleIndex: 3,
      flag: "background:magical-experiment:enhanced-senses",
      prompt: null,
      predicate: ["background:magical-experiment:enhanced-senses"],
      rollOption: "background:magical-experiment:enhanced-senses",
      options: [{ value: "scent", label: "Scent", img: null, detail: null }],
    },
  };
}
