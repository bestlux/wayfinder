import { describe, expect, it, vi } from "vitest";
import { inspectActor } from "../src/actor-inspector";
import { getEffectiveBuildState } from "../src/build-state";
import { MODULE_ID } from "../src/constants";
import { createEmptyDraft } from "../src/draft-service";
import { getPackSourceGeneration, invalidatePackSourceCaches } from "../src/pack/access";
import { buildProgressionPlan } from "../src/progression";
import type { DraftState } from "../src/types";
import {
  ActorRenderFoundationCache,
  actorRenderFoundationCache,
  buildActorRenderFoundationKey,
  buildActorRenderFoundationLanguageSettings,
  resolveActorPlanRevision,
} from "../src/wayfinder/application/actor-render-foundation-service";
import { StepNavigation } from "../src/wayfinder/application/step-navigation";
import { compileSkillProgression } from "../src/wayfinder/domain/skill-progression";
import { acquisitionFixture } from "./fixtures/acquisition-fixture";

describe("editing plan revisions", () => {
  it("shares skills and option context within a step but discards them on a new revision", async () => {
    const { input, resolve } = editingFixture();
    const { plan, projection } = await resolve();
    const [first, again, next] = await Promise.all([
      projection.optionContext(plan.steps[0]!),
      projection.optionContext(plan.steps[0]!),
      projection.optionContext(plan.steps[1]!),
    ]);
    expect(again).toBe(first);
    expect(next).not.toBe(first);
    expect(await projection.skillProgression()).toBe(await projection.skillProgression());
    input.draft.targetLevel = 5;
    const changed = await resolve();
    expect(await changed.projection.optionContext(changed.plan.steps[0]!)).not.toBe(first);
    expect(await changed.projection.skillProgression()).not.toBe(await projection.skillProgression());
  });

  it("shares a plan across navigation, dependent checks and rendering until an edit changes the inputs", async () => {
    const { input, build, resolve } = editingFixture();
    const initial = await resolve();
    let active = initial.plan.steps[0]!.id;
    const navigation = new StepNavigation({
      activeStepId: () => active,
      buildPlan: async () => (await resolve()).plan,
      activate: (id) => {
        active = id;
      },
    });
    expect(await navigation.arrow(active, 1)).toBe(true);
    expect(await navigation.arrow(active, -1)).toBe(true);
    expect(build).toHaveBeenCalledOnce();

    const origin = navigation.capture(active);
    input.draft.boosts.class.keyAbility = "str";
    const after = await resolve();
    expect(await navigation.advance(origin)).toBe(true);
    const render = await resolve();
    expect(render).toBe(after);
    expect(build).toHaveBeenCalledTimes(2);
    expect(initial.draft.boosts.class.keyAbility).toBeNull();

    const assemble = vi.fn(async () => ({
      plan: after.plan,
      projection: after.projection,
      effectiveBuildState: await getEffectiveBuildState({ items: [] }, after.draft),
      skillProgression: compileSkillProgression({
        draft: after.draft,
        steps: after.plan.steps,
        baselineRanks: {},
        validSkillSlugs: new Set(),
        mode: "editing",
      }),
      nonEquipmentEvaluations: new Map(),
    }));
    const [first, second] = await Promise.all([after.resolveFoundation(assemble), render.resolveFoundation(assemble)]);
    expect(first).toBe(second);
    expect(assemble).toHaveBeenCalledOnce();
    expect(build).toHaveBeenCalledTimes(2);
  });

  it("retries an unavailable foundation without evicting a newer successful revision", async () => {
    const { input, resolve } = editingFixture();
    const first = await resolve();
    const reject = async (): Promise<never> => {
      throw new Error("source unavailable");
    };
    await expect(first.resolveFoundation(reject)).rejects.toThrow("source unavailable");
    expect(first.isCurrent(input)).toBe(false);
    const second = await resolve();
    expect(second.projection).not.toBe(first.projection);
    const gate = deferred<void>();
    const stale = second.resolveFoundation(async () => {
      await gate.promise;
      return reject();
    });
    input.sourceGeneration++;
    expect(second.isCurrent(input)).toBe(false);
    const third = await resolve();
    gate.resolve();
    await expect(stale).rejects.toThrow("source unavailable");
    expect(await resolve()).toBe(third);
    expect(third.isCurrent(input)).toBe(true);
  });

  it("checks prepared actor data, in-place changes and pack generation before reconciliation", async () => {
    const { input, resolve } = editingFixture();
    const initial = await resolve();
    input.actor.system.details.languages.value.push("elven");
    expect(initial.isCurrent(input)).toBe(false);
    const languages = await resolve();
    input.actor.system.build.attributes.boosts = { 1: ["str"] };
    expect(languages.isCurrent(input)).toBe(false);
    const boosts = await resolve();
    input.draft.boosts.class.keyAbility = "cha";
    expect(boosts.isCurrent(input)).toBe(false);
    const choices = await resolve();
    input.sourceGeneration++;
    expect(choices.isCurrent(input)).toBe(false);
  });

  it("captures the draft before the first await and isolates edits while the old build is pending", async () => {
    const { input, resolve } = editingFixture();
    const gate = deferred<void>();
    const first = resolveActorPlanRevision(input, async (draft) => {
      await gate.promise;
      return { plan: buildProgressionPlan(input.snapshot, draft.targetLevel) };
    });
    input.draft.targetLevel = 5;
    input.recentlyInvalidatedStepIds.add("ability-boosts-level-1");
    const current = await resolve();
    gate.resolve();
    const old = await first;
    expect(old.plan.targetLevel).toBe(1);
    expect(old.recentlyInvalidatedStepIds.size).toBe(0);
    expect(current.plan.targetLevel).toBe(5);
    expect(await resolve()).toBe(current);
    input.recentlyInvalidatedStepIds.clear();
    expect(await resolve()).not.toBe(current);
  });

  it("honors explicit reload, actor item edits, gradual boosts, pack changes and recovery boundaries", async () => {
    const { input, resolve } = editingFixture();
    const previous = await resolve();
    actorRenderFoundationCache.invalidate(input.actor);
    const reset = await resolve();
    expect(reset).not.toBe(previous);
    input.actor.items.contents.push({ _source: { _id: "new" } });
    const withItem = await resolve();
    expect(withItem).not.toBe(reset);
    input.snapshot.gradualBoostsEnabled = !input.snapshot.gradualBoostsEnabled;
    const gradual = await resolve();
    expect(gradual).not.toBe(withItem);
    input.sourceGeneration++;
    const editing = await resolve();
    expect(editing).not.toBe(gradual);
    input.draft.applyAttemptStepIds.push("ability-boosts-level-1");
    expect(await resolve()).not.toBe(await resolve());
    input.draft.applyAttemptStepIds = [];
    expect(await resolve()).not.toBe(editing);
  });
});

function editingFixture() {
  const actor = actorFixture();
  const input = {
    actor,
    snapshot: inspectActor(actor),
    draft: createEmptyDraft(1),
    recentlyInvalidatedStepIds: new Set<string>(),
    settings: {},
    sourceGeneration: 0,
  };
  const build = vi.fn(async (draft: DraftState) => ({ plan: buildProgressionPlan(input.snapshot, draft.targetLevel) }));
  return { input, build, resolve: () => resolveActorPlanRevision(input, build) };
}

describe("actor render foundation cache", () => {
  it("reuses one actor-bound foundation across close, reopen, and equipment-only draft changes", async () => {
    const actor = actorFixture();
    const initial = equipmentDraft();
    const quantity = withQuantity(initial, 2);
    const awaitingRecipe = createEmptyDraft(5);
    awaitingRecipe.acquisition = null;
    const cache = new ActorRenderFoundationCache<string>();
    const counters = { plan: 0, effectiveBuildState: 0, nonEquipmentEvaluations: 0 };
    const build = vi.fn(async () => {
      counters.plan += 1;
      counters.effectiveBuildState += 1;
      counters.nonEquipmentEvaluations += 1;
      return "foundation";
    });

    await expect(cache.resolve(actor, key(actor, initial), build)).resolves.toBe("foundation");
    await expect(cache.resolve(actor, key(actor, initial), build)).resolves.toBe("foundation");
    await expect(cache.resolve(actor, key(actor, quantity), build)).resolves.toBe("foundation");
    await expect(cache.resolve(actor, key(actor, awaitingRecipe), build)).resolves.toBe("foundation");

    expect(build).toHaveBeenCalledOnce();
    expect(counters).toEqual({ plan: 1, effectiveBuildState: 1, nonEquipmentEvaluations: 1 });
  });

  it("separates imported history suppression and recovery without keying equipment quantity", () => {
    const actor = actorFixture();
    const snapshot = { ...inspectActor(actor), hasImportedExistingCharacterHistory: true };
    const importedKey = (draft: DraftState) =>
      buildActorRenderFoundationKey({
        actor,
        snapshot,
        draft,
        recentlyInvalidatedStepIds: new Set(),
        settings: {},
        sourceGeneration: 1,
      });
    const suppressed = createEmptyDraft(5);
    const equipment = equipmentDraft();
    expect(importedKey(suppressed)).not.toBe(importedKey({ ...suppressed, acquisitionCorrupt: true }));
    expect(importedKey(suppressed)).not.toBe(importedKey(equipment));
    expect(importedKey(equipment)).toBe(importedKey(withQuantity(equipment, 2)));
    expect(key(actor, equipment)).not.toBe(key(actor, { ...equipment, applyAttemptStepIds: ["ancestry-level-1"] }));
  });

  it("coalesces same-key in-flight work", async () => {
    const cache = new ActorRenderFoundationCache<string>();
    const actor = {};
    const pending = deferred<string>();
    const build = vi.fn(() => pending.promise);

    const first = cache.resolve(actor, "same", build);
    const second = cache.resolve(actor, "same", build);
    await Promise.resolve();
    expect(build).toHaveBeenCalledOnce();
    pending.resolve("shared");

    await expect(Promise.all([first, second])).resolves.toEqual(["shared", "shared"]);
  });

  it("does not let stale in-flight work replace a newer actor foundation", async () => {
    const cache = new ActorRenderFoundationCache<string>();
    const actor = {};
    const stale = deferred<string>();
    const current = deferred<string>();
    const staleResult = cache.resolve(actor, "stale", () => stale.promise);
    const currentResult = cache.resolve(actor, "current", () => current.promise);

    current.resolve("current-value");
    await expect(currentResult).resolves.toBe("current-value");
    stale.resolve("stale-value");
    await expect(staleResult).resolves.toBe("stale-value");

    const rebuildCurrent = vi.fn(async () => "wrong");
    await expect(cache.resolve(actor, "current", rebuildCurrent)).resolves.toBe("current-value");
    expect(rebuildCurrent).not.toHaveBeenCalled();
  });

  it("does not cache failed foundation work", async () => {
    const cache = new ActorRenderFoundationCache<string>();
    const actor = {};
    await expect(cache.resolve(actor, "key", async () => Promise.reject(new Error("failed")))).rejects.toThrow(
      "failed"
    );
    await expect(cache.resolve(actor, "key", async () => "recovered")).resolves.toBe("recovered");
  });

  it("misses exact actor, draft, target, settings, source, and schema drift", () => {
    const actor = actorFixture();
    const draft = equipmentDraft();
    const base = key(actor, draft);

    const selected = structuredClone(draft);
    selected.manual["manual-level-2"] = true;
    expect(key(actor, selected)).not.toBe(base);

    const target = structuredClone(draft);
    target.targetLevel = 6;
    expect(key(actor, target)).not.toBe(base);

    actor._source.system.details.level.value = 2;
    expect(key(actor, draft)).not.toBe(base);
    actor._source.system.details.level.value = 1;

    expect(key(actor, draft, { spellRarityCeiling: "rare" })).not.toBe(base);
    expect(key(actor, draft, { unavailableCampaignLanguages: ["draconic"] })).not.toBe(base);
    expect(key(actor, draft, {}, getPackSourceGeneration() + 1)).not.toBe(base);
    expect(key(actor, draft, {}, 0, "next-plan-schema")).not.toBe(base);
  });

  it("keys the exact language labels and case-sensitive campaign exclusions used by plan building", () => {
    const actor = actorFixture();
    const draft = equipmentDraft();
    const settings = (languages: Record<string, string>, unavailable: string[]) => ({
      ...buildActorRenderFoundationLanguageSettings(languages, new Set(unavailable)),
    });
    const base = key(actor, draft, settings({ draconic: "PF2E.Language.Draconic" }, ["draconic"]));

    expect(key(actor, draft, settings({ draconic: "MODULE.Language.Draconic" }, ["draconic"]))).not.toBe(base);
    expect(key(actor, draft, settings({ draconic: "PF2E.Language.Draconic" }, ["Draconic"]))).not.toBe(base);
  });

  it("keeps catalogue-only cache work stable but misses real compendium source changes", () => {
    const actor = actorFixture();
    const draft = equipmentDraft();
    const before = key(actor, draft);
    expect(key(actor, withQuantity(draft, 2))).toBe(before);
    invalidatePackSourceCaches("pf2e.feats-srd");
    expect(key(actor, draft)).not.toBe(before);
  });
});

function key(
  actor: ReturnType<typeof actorFixture>,
  draft: DraftState,
  settings: Record<string, unknown> = {},
  sourceGeneration = getPackSourceGeneration(),
  planSchema?: string
): string {
  return buildActorRenderFoundationKey({
    actor,
    snapshot: inspectActor(actor),
    draft,
    recentlyInvalidatedStepIds: new Set(),
    settings: { extraPacks: "", spellRarityCeiling: "common", locale: "en", ...settings },
    sourceGeneration,
    ...(planSchema ? { planSchema } : {}),
  });
}

function actorFixture() {
  return {
    id: "actor-1",
    system: {
      details: { level: { value: 1 }, languages: { value: ["common"] } },
      skills: { arcana: { rank: 1 } },
      build: { attributes: { boosts: {} } },
    },
    _source: {
      system: {
        details: { level: { value: 1 }, languages: { value: ["common"] } },
        skills: { arcana: { rank: 1 } },
        build: { attributes: { boosts: {} } },
      },
      flags: { [MODULE_ID]: { draft: { ignored: true }, state: { completedStepIds: [] } } },
    },
    flags: { [MODULE_ID]: { state: { completedStepIds: [] } } },
    items: { contents: [] as unknown[] },
    feats: { get: () => null },
  };
}

function equipmentDraft(): DraftState {
  const draft = createEmptyDraft(5);
  draft.acquisition = acquisitionFixture({ disposition: "unreviewed" }).draft;
  return draft;
}

function withQuantity(draft: DraftState, quantity: number): DraftState {
  const candidate = structuredClone(draft);
  const line = candidate.acquisition!.lines[0]!;
  candidate.acquisition = {
    ...candidate.acquisition!,
    lines: [{ ...line, price: { ...line.price, requestedQuantity: quantity } }],
  };
  return candidate;
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}
