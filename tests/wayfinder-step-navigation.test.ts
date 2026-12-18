import { describe, expect, it, vi } from "vitest";
import { SemanticCommandQueue } from "../src/wayfinder/application/semantic-command-queue";
import { StepNavigation } from "../src/wayfinder/application/step-navigation";

describe("Wayfinder step navigation", () => {
  it.each(["manual", "automatic"])("ignores a delayed %s move after a rail jump", async (mode) => {
    const { navigation, activeStepId, resume } = delayedNavigation();
    const move =
      mode === "manual" ? navigation.arrow("cantrips", 1) : navigation.advance(navigation.capture("cantrips"));

    navigation.select("skills");
    resume();
    expect(await move).toBe(false);
    expect(activeStepId()).toBe("skills");
  });

  it("honors a later explicit jump back to the same step during a queued selection", async () => {
    const { navigation, activeStepId, buildPlan, resume } = delayedNavigation();
    const queue = new SemanticCommandQueue();
    const origin = navigation.capture("cantrips");
    const edit = vi.fn();
    const queued = queue.enqueue(async () => {
      edit();
      return navigation.advance(origin);
    });
    navigation.select("skills");
    navigation.select("cantrips");
    resume();
    expect(await queued).toBe(false);
    expect(activeStepId()).toBe("cantrips");
    expect(edit).toHaveBeenCalledOnce();
    expect(buildPlan).not.toHaveBeenCalled();
  });

  it("lets an explicit arrow supersede pending auto-advance, including when both plans resolve together", async () => {
    const { navigation, activeStepId, resume } = delayedNavigation();
    navigation.select("rank-one");
    const advancing = navigation.advance(navigation.capture("rank-one"));
    const manual = navigation.arrow("rank-one", -1);
    resume();
    expect(await advancing).toBe(false);
    expect(await manual).toBe(true);
    expect(activeStepId()).toBe("cantrips");
  });

  it("does not skip a step on two pending Next clicks or a third click on the old control", async () => {
    const { navigation, activeStepId, resume } = delayedNavigation();
    const first = navigation.arrow("cantrips", 1);
    const second = navigation.arrow("cantrips", 1);
    resume();
    expect(await first).toBe(false);
    expect(await second).toBe(true);
    expect(await navigation.arrow("cantrips", 1)).toBe(false);
    expect(activeStepId()).toBe("rank-one");
    expect(await navigation.arrow("rank-one", 1)).toBe(true);
    expect(activeStepId()).toBe("skills");
  });

  it("advances once from the original step and stays on the final step", async () => {
    const { navigation, activeStepId, resume } = delayedNavigation();
    const origin = navigation.capture("cantrips");
    const pending = navigation.advance(origin);
    resume();
    expect(await pending).toBe(true);
    expect(await navigation.advance(origin)).toBe(false);
    expect(activeStepId()).toBe("rank-one");
    navigation.select("equipment");
    expect(await navigation.advance(navigation.capture("equipment"))).toBe(false);
    expect(activeStepId()).toBe("equipment");
  });
});

function delayedNavigation() {
  let stepId = "cantrips";
  let resume!: () => void;
  const gate = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const activeStepId = () => stepId;
  const buildPlan = vi.fn(async () => {
    await gate;
    return { steps: ["cantrips", "rank-one", "skills", "equipment"].map((id) => ({ id })) };
  });
  const navigation = new StepNavigation({
    activeStepId,
    buildPlan,
    activate: (id) => {
      stepId = id;
    },
  });
  return { navigation, activeStepId, buildPlan, resume };
}
