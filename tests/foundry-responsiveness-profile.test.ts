import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import {
  instrumentScripts,
  profileOptions,
  summarize,
} from "../tools/foundry-interaction/run-responsiveness-profile.mjs";

const env = {
  FOUNDRY_INTERACTION_ALLOW_DESTRUCTIVE: "true",
  FOUNDRY_INTERACTION_WORLD_ID: "test",
  FOUNDRY_USER: "fixture",
};
const args = {
  world: "test",
  moduleId: "wayfinder-pf2e",
  actorId: "created",
  marker: "WF Speed fixture",
  mode: "level",
};
const script = readFileSync("tools/foundry-interaction/browser-responsiveness-profile.js", "utf8");

function harness() {
  const actor = {
    id: args.actorId,
    name: args.marker,
    getFlag: vi.fn(() => args.marker),
    delete: vi.fn(),
    apps: { open: { close: vi.fn() } },
  };
  const game = {
    world: { id: "test" },
    user: { isGM: true },
    system: { id: "pf2e" },
    modules: new Map([[args.moduleId, { active: true }]]),
    actors: Object.assign(new Map([[actor.id, actor]]), { some: () => false }),
    i18n: { lang: "en" },
    settings: { get: vi.fn(() => ({ higherLevelStartAuthority: "disabled" })) },
  };
  const create = vi.fn();
  const driver = runInNewContext(script, { game, Actor: { create } });
  return { actor, game, driver, create };
}

describe("Foundry responsiveness profile", () => {
  it("requires explicit guards, valid samples and a supported width", () => {
    for (const key of Object.keys(env)) expect(() => profileOptions([], { ...env, [key]: "" })).toThrow();
    expect(() => profileOptions([], { ...env, FOUNDRY_INTERACTION_ALLOW_DESTRUCTIVE: "1" })).toThrow();
    for (const invalid of [
      ["--samples", "0"],
      ["--samples", "1.5"],
      ["--mode", "unknown"],
      ["--mode", "compact", "--samples", "2"],
      ["--width", "320"],
    ]) {
      expect(() => profileOptions(invalid, env)).toThrow();
    }
    expect(profileOptions(["--mode", "boot"], env)).toMatchObject({ mode: "boot", samples: 1 });
    expect(profileOptions(["--mode", "compact"], env)).toMatchObject({ samples: 1, width: 760, instrumentDev: false });
    for (const mode of [
      "navigate",
      "ancestry",
      "gearBrowse",
      "gearTyping",
      "gearCart",
      "gearPreview",
      "gearPreviewSaved",
    ]) {
      expect(profileOptions(["--mode", mode, "--instrument-dev"], env)).toMatchObject({ mode, instrumentDev: true });
    }
    expect(profileOptions(["--samples", "12", "--width", "760"], env)).toMatchObject({
      mode: "spell",
      samples: 12,
      width: 760,
    });
  });

  it("adds a single counter to each development function in memory", async () => {
    const scripts = await instrumentScripts(".");
    expect(scripts.size).toBe(3);
    for (const [file, body] of scripts) {
      const source = body.toString();
      const probe =
        / globalThis\.__wfProfileCalls\.(buildWayfinderAppPlan|getEffectiveBuildState|toPlainDocument)\+\+;/gu;
      expect(source.match(probe)).toHaveLength(1);
      expect(source.replace(probe, "")).toBe(readFileSync(file, "utf8"));
    }
  });

  it("separates call medians, long-task totals and one-shot layout from action timing", () => {
    const layout = { width: 760, fullyVisible: 3, budgetVisible: true, reviewVisible: false };
    const result = summarize([
      { name: "next", longTasks: 1, calls: { getDocument: 3, render: 1 } },
      { name: "next", longTasks: 2, calls: { getDocument: 1, render: 2 } },
      { name: "showAll", layout, longTasks: 0 },
    ]);
    expect(result.next).toMatchObject({ calls50: { getDocument: 1, render: 1 }, longTasks: 3 });
    expect(result.showAll).toMatchObject({ layout, longTasks: 0 });
    expect(result.showAll).not.toHaveProperty("calls50");
  });

  it("separates purchase preparation through the render call from the finished cart", () => {
    const result = summarize([
      { name: "addFromPreview", beforeRender: 0, ready: 14, present: 25 },
      { name: "addFromPreview", beforeRender: 8, ready: 15, present: 26 },
      { name: "removeWithPreview", ready: 4, present: 17 },
    ]);
    expect(result.addFromPreview).toMatchObject({ beforeRender50: 0, beforeRender95: 8, ready50: 14, frame95: 26 });
    expect(result.removeWithPreview).not.toHaveProperty("beforeRender50");
  });

  it("keeps whole burst and last input timings separate and counts all renders", () => {
    const result = summarize([
      { name: "burst", ready: 72, present: 85, lastReady: 31, lastPresent: 44, renders: 1 },
      { name: "burst", ready: 79, present: 90, lastReady: 35, lastPresent: 46, renders: 2 },
      { name: "edit", ready: 33, present: 49 },
    ]);
    expect(result.burst).toMatchObject({
      n: 2,
      ready50: 72,
      frame95: 90,
      lastReady50: 31,
      lastReady95: 35,
      lastFrame50: 44,
      lastFrame95: 46,
      renders: 3,
    });
    expect(result.edit).not.toHaveProperty("lastFrame50");
  });

  it("checks world and GM access before creating the actor or cleaning up", async () => {
    const { driver, game, actor, create } = harness();
    await expect(driver.create({ ...args, world: "different" })).rejects.toThrow(/world/);
    await expect(driver.create({ ...args, instrumentDev: true })).rejects.toThrow(/counters/);
    game.user.isGM = false;
    await expect(driver.create(args)).rejects.toThrow(/user/);
    await expect(driver.cleanup(args)).rejects.toThrow(/user/);
    expect(create).not.toHaveBeenCalled();
    expect(actor.delete).not.toHaveBeenCalled();
  });

  it.each([
    "gearBrowse",
    "gearTyping",
    "gearCart",
    "gearPreview",
    "gearPreviewSaved",
  ])("checks equipment policy before creating a %s fixture", async (mode) => {
    const { driver, game, create } = harness();
    await expect(driver.create({ ...args, mode })).rejects.toThrow(/equipment policy/);
    expect(game.settings.get).toHaveBeenCalledWith(args.moduleId, "equipmentPolicy");
    expect(create).not.toHaveBeenCalled();
  });

  it("deletes only the recorded actor when name, marker and ID still match after close", async () => {
    const { driver, actor } = harness();
    await expect(driver.cleanup({ ...args, actorId: "other" })).rejects.toThrow(/fixture/);
    await expect(driver.cleanup({ ...args, marker: "other" })).rejects.toThrow(/fixture/);
    actor.apps.open.close.mockImplementationOnce(() => actor.getFlag.mockReturnValue("changed"));
    await expect(driver.cleanup(args)).rejects.toThrow(/fixture/);
    expect(actor.delete).not.toHaveBeenCalled();
    actor.getFlag.mockReturnValue(args.marker);
    await driver.cleanup(args);
    expect(actor.delete).toHaveBeenCalledOnce();
  });

  it("reports DOM-ready and frame times separately, counting shell replacements by action", () => {
    expect(
      summarize([
        { name: "raise", ready: 8, present: 22, rows: 30, shell: true },
        { name: "raise", ready: 7, present: 17, rows: 28, shell: false },
        { name: "oneToFive", present: 60 },
      ])
    ).toEqual({
      raise: { n: 2, ready50: 7, ready95: 8, frame50: 17, frame95: 22, mounted: 30, shells: 1 },
      oneToFive: { n: 1, ready50: null, ready95: null, frame50: 60, frame95: 60, mounted: null, shells: 0 },
    });
  });
});
