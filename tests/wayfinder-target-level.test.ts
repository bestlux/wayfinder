import { describe, expect, it, vi } from "vitest";
import { createEmptyDraft } from "../src/draft-service";
import { bindWayfinderInteractions, isDraftMutationAction, parseWayfinderAction } from "../src/wayfinder/actions";
import { isDraftTargetLocked, requestDraftTargetLevel } from "../src/wayfinder/application/draft-adjustment-service";
import { createSelectionInvalidationService } from "../src/wayfinder/application/selection-invalidation-service";
import { buildWayfinderContext } from "../src/wayfinder/application/wayfinder-context-service";
import { migrateLegacySpellRarityAccess } from "../src/wayfinder/spell-choice/rarity-attestation";
import { acquisitionFixture } from "./fixtures/acquisition-fixture";
import { selection, spellChoiceStep, wizardSpellChoice } from "./support/actor-updater-fixtures";

describe("target level controls", () => {
  it("binds one select change and classifies its action as a draft mutation", () => {
    const listeners: string[] = [];
    const select = {
      dataset: { wayfinderAction: "set-target-level" },
      value: "20",
      addEventListener: (event: string) => listeners.push(event),
    } as unknown as HTMLSelectElement;
    const root = {
      matches: () => false,
      querySelector: () => null,
      querySelectorAll: (selector: string) => (selector === "[data-wayfinder-action]" ? [select] : []),
    } as unknown as HTMLElement;
    const noop = () => undefined;
    bindWayfinderInteractions(
      root,
      {
        onActionClick: noop,
        onSearchInput: noop,
        onEquipmentSearchInput: noop,
        onEquipmentSourceSearchInput: noop,
        onEquipmentQuantityCommit: noop,
        onScrollableScroll: noop,
        onManualChange: noop,
        onLoreInputChange: noop,
      },
      new Map(),
      null
    );
    expect(listeners).toEqual(["change"]);
    const action = parseWayfinderAction(select);
    expect(action).toEqual({ type: "set-target-level", level: 20 });
    expect(isDraftMutationAction(action!)).toBe(true);
    for (const value of ["", "0", "-1", "5.5", "21", "invalid"]) {
      select.value = value;
      expect(parseWayfinderAction(select)).toBeNull();
    }
  });

  it.each([
    [17, false, false, true],
    [19, false, true, true],
    [20, false, true, false],
    [18, true, false, false],
  ] as const)("limits target %i to valid levels and respects locks (%s)", async (targetLevel, locked, down, up) => {
    const context = await buildWayfinderContext({
      actorId: "actor-1",
      actorName: "Valeros",
      currentLevel: 17,
      targetLevel,
      targetLevelLocked: locked,
      steps: [],
      activeStep: null,
      activePane: null,
      statusNote: null,
      summaryDocuments: { ancestry: null, heritage: null, background: null, classDocument: null, deity: null },
      readiness: { evaluations: [], blockers: [], firstBlocker: null, ready: false },
    });
    expect(context.targetLevels).toEqual([17, 18, 19, 20]);
    expect(context.canLowerTarget).toBe(down);
    expect(context.canRaiseTarget).toBe(up);
  });

  it("jumps from level 1 to 20 without building intermediate plans or prompting on an empty draft", async () => {
    const draft = createEmptyDraft(1);
    const deps = { buildPlan: vi.fn(), confirm: vi.fn(), isCurrent: () => true, invalidate: vi.fn() };
    expect(await requestDraftTargetLevel(draft, 1, 19, deps)).toBe("changed");
    expect(draft.targetLevel).toBe(20);
    expect(await requestDraftTargetLevel(draft, 1, 0, deps)).toBe("unchanged");
    draft.applyAttemptStepIds = ["starting-equipment-level-20"];
    expect(isDraftTargetLocked(draft)).toBe(true);
    expect(await requestDraftTargetLevel(draft, 1, -19, deps)).toBe("unchanged");
    expect(draft.targetLevel).toBe(20);
    expect(deps.buildPlan).not.toHaveBeenCalled();
    expect(deps.confirm).not.toHaveBeenCalled();
    expect(deps.invalidate).not.toHaveBeenCalled();
  });

  it("keeps retained slots and skips repeated prompts for an already invalidated equipment review", async () => {
    const draft = createEmptyDraft(5);
    draft.acquisition = acquisitionFixture().draft;
    const retained = "spell-choice-wizard-spellbook-level-2";
    draft.spellChoices[retained] = [selection(retained, "pf2e.spells-srd", "force-barrage", "spell", "Force Barrage")];
    const step = spellChoiceStep(retained, wizardSpellChoice(retained, 2, 1, 1, false));
    const deps = {
      buildPlan: vi.fn(async () => ({ steps: [step] })),
      confirm: vi.fn(async () => true),
      isCurrent: () => true,
      invalidate: vi.fn(),
    };
    expect(await requestDraftTargetLevel(draft, 1, -1, deps)).toBe("changed");
    expect(await requestDraftTargetLevel(draft, 1, -1, deps)).toBe("changed");
    expect(deps.confirm).toHaveBeenCalledExactlyOnceWith({ level: 4, removesSpells: false, resetsEquipment: true });
    expect(deps.invalidate).not.toHaveBeenCalled();
    expect(draft.targetLevel).toBe(3);
  });

  it.each([
    "cancel",
    "confirm",
    "stale",
  ])("previews only lost choices and keeps equipment lines on %s", async (mode) => {
    const draft = createEmptyDraft(5);
    draft.acquisition = acquisitionFixture().draft;
    const kept = "spell-choice-wizard-spellbook-level-2";
    const removed = "spell-choice-wizard-spellbook-level-5";
    const note = "spell-choice-wizard-spellbook-level-4";
    draft.spellChoices[kept] = [selection(kept, "pf2e.spells-srd", "shield", "spell", "Shield")];
    draft.spellChoices[removed] = [selection(removed, "pf2e.spells-srd", "fireball", "spell", "Fireball")];
    draft.spellRarityAttestations[note] = migrateLegacySpellRarityAccess(note);
    const before = structuredClone(draft);
    const retained = spellChoiceStep(kept, wizardSpellChoice(kept, 2, 1, 1, false));
    const buildPlan = vi.fn(async () => ({ steps: [retained] }));
    const confirm = vi.fn(async () => {
      expect(draft).toEqual(before);
      return mode !== "cancel";
    });
    const invalidated = new Set<string>();
    const service = createSelectionInvalidationService(
      {
        draft,
        recentlyInvalidatedStepIds: invalidated,
        previewValueByStepId: new Map(),
        pickerFiltersByStepId: new Map(),
        scrollById: new Map(),
      },
      {
        buildPlan,
        resetAncestryBoostDraft: () => false,
        resetBackgroundBoostDraft: () => false,
        resetClassBoostDraft: () => false,
      }
    );
    const result = await requestDraftTargetLevel(draft, 1, -3, {
      buildPlan,
      confirm,
      isCurrent: () => mode !== "stale",
      invalidate: service.invalidateSelection,
    });
    expect(buildPlan).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ targetLevel: 2 }));
    expect(confirm).toHaveBeenCalledExactlyOnceWith({ level: 2, removesSpells: true, resetsEquipment: true });
    if (mode !== "confirm") {
      expect(result).toBe("unchanged");
      expect(draft).toEqual(before);
      expect(invalidated.size).toBe(0);
      return;
    }
    expect(result).toBe("removed-spells");
    expect(draft.targetLevel).toBe(2);
    expect(draft.acquisition).toMatchObject({
      targetLevel: 2,
      policySnapshot: null,
      lines: before.acquisition?.lines,
      disposition: { kind: "unreviewed" },
    });
    expect(invalidated).toEqual(new Set([removed, note]));
    expect(draft.spellChoices).toEqual({ [kept]: before.spellChoices[kept] });
    expect(draft.spellRarityAttestations).toEqual({});
  });
});
