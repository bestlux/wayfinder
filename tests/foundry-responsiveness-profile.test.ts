import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { profileOptions, summarize } from "../tools/foundry-interaction/run-responsiveness-profile.mjs";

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
    actors: new Map([[actor.id, actor]]),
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
      ["--width", "320"],
    ]) {
      expect(() => profileOptions(invalid, env)).toThrow();
    }
    expect(profileOptions(["--mode", "boot"], env)).toMatchObject({ mode: "boot", samples: 1 });
    expect(profileOptions(["--samples", "12", "--width", "760"], env)).toMatchObject({
      mode: "spell",
      samples: 12,
      width: 760,
    });
  });

  it("checks world and GM access before creating the actor or cleaning up", async () => {
    const { driver, game, actor, create } = harness();
    await expect(driver.create({ ...args, world: "different" })).rejects.toThrow(/world/);
    game.user.isGM = false;
    await expect(driver.create(args)).rejects.toThrow(/user/);
    await expect(driver.cleanup(args)).rejects.toThrow(/user/);
    expect(create).not.toHaveBeenCalled();
    expect(actor.delete).not.toHaveBeenCalled();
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
