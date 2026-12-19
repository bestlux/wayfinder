import { describe, expect, it } from "vitest";
import { buildRemainingDecisions } from "../src/wayfinder/application/remaining-decisions";
import type { WayfinderStepIssue } from "../src/wayfinder/domain/step-evaluation";
import { createManualStep, createPickItemStep, type PendingStep } from "../src/wayfinder/domain/step-types";

const issue = (step: PendingStep): WayfinderStepIssue => ({
  code: "missing-choice",
  stepId: step.id,
  slotId: step.slotId,
  title: step.title,
  message: `${step.title} needs your attention.`,
});

describe("remaining decisions", () => {
  it("groups dependent choices in first-blocker order and leaves finished steps out", () => {
    const ancestry = createPickItemStep("ancestry", 1, "Ancestry", "", { itemType: "ancestry" });
    const background = createManualStep("background", 1, "Background", "");
    const deity = createManualStep("deity", 1, "Deity", "");
    const heritage = createManualStep("heritage", 1, "Heritage", "");
    const boon = createPickItemStep(
      "grant-choice",
      4,
      "Boon",
      "",
      { itemType: "feat" },
      {
        grantSelection: {
          slotId: "boon",
          sourceItemType: "classfeature",
          selectorPackId: "pack",
          selectorDocumentId: "doc",
          selectorUuid: "uuid",
          selectorName: "Boon",
          selectorRuleIndex: 0,
          grantRuleIndex: 1,
          flag: "boon",
          itemType: "feat",
          classSlug: "cleric",
          dependsOn: "deity",
          filters: { itemType: "feat" },
        },
      }
    );
    const blockers = [ancestry, deity, heritage, boon].map(issue);
    const view = buildRemainingDecisions("actor", [ancestry, background, deity, heritage, boon], blockers);
    expect(view.first).toBe(blockers[0]);
    expect(view.count).toBe(4);
    expect([...view.groups.keys()]).toEqual(["Ancestry", "Deity"]);
    expect(view.groups.get("Ancestry")?.map(({ issue }) => issue.title)).toEqual(["Ancestry", "Heritage"]);
    expect(view.groups.get("Deity")?.map(({ issue }) => issue.title)).toEqual(["Deity", "Boon"]);
  });

  it("preserves focus, resolves coverage issues by slot and never invents links to removed steps", () => {
    const equipment = { ...createManualStep("starting-equipment", 5, "Gear", ""), id: "gear-step" };
    const coverage = { ...issue(equipment), stepId: equipment.slotId, focusId: "starting-equipment-line:1" };
    const decisions = buildRemainingDecisions("actor", [equipment], [coverage]);
    expect(decisions.first).toEqual({ ...coverage, stepId: "gear-step" });
    expect(decisions.groups.get("Equipment")?.[0]?.level).toBe(5);
    const removed = buildRemainingDecisions("actor", [], [coverage]);
    expect(removed.first?.stepId).toBe("");
    expect(removed.first?.message).toBe(coverage.message);
    expect(buildRemainingDecisions("actor", [equipment], [])).toMatchObject({ first: null, count: 0 });
  });
});
