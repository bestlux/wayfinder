import type { EffectiveBuildState } from "../../build-state.js";
import { MODULE_ID } from "../../constants.js";
import { cloneData } from "../../shared/cloning.js";
import type { ActorSnapshot, DraftState, ProgressionPlan } from "../../types.js";
import type { SkillProgression } from "../domain/skill-progression.js";
import type { WayfinderStepEvaluation } from "../domain/step-evaluation.js";
import { importedHistorySuppressesEquipment } from "../plan-service.js";
import {
  type CharacterProjection,
  createCharacterProjection,
  createEditingProjection,
  type EditingProjection,
} from "./character-projection.js";
import { hasApplyRecoveryState } from "./draft-lifecycle-service.js";

export const ACTOR_RENDER_FOUNDATION_SCHEMA = "wayfinder-actor-render-foundation-v1";

export interface ActorRenderFoundation {
  readonly projection: EditingProjection;
  readonly plan: ProgressionPlan;
  readonly effectiveBuildState: EffectiveBuildState;
  readonly skillProgression: SkillProgression;
  readonly nonEquipmentEvaluations: ReadonlyMap<string, WayfinderStepEvaluation>;
}

export interface ActorRenderFoundationKeyInput {
  readonly actor: object;
  readonly snapshot: ActorSnapshot;
  readonly draft: DraftState;
  readonly recentlyInvalidatedStepIds: ReadonlySet<string>;
  readonly settings: Readonly<Record<string, unknown>>;
  readonly sourceGeneration: number;
  readonly planSchema?: string;
}

export interface ActorRenderFoundationLanguageSettings {
  readonly languageConfiguration: Readonly<Record<string, unknown>> | null;
  readonly unavailableCampaignLanguages: readonly string[];
}

interface CacheEntry<Value> {
  readonly key: string;
  readonly revision: number;
  readonly pending: Promise<Value> | null;
  readonly value: Value | null;
}

export class ActorRenderFoundationCache<Value> {
  readonly #entries = new WeakMap<object, CacheEntry<Value>>();

  resolve(actor: object, key: string, build: () => Promise<Value>): Promise<Value> {
    const current = this.#entries.get(actor);
    if (current?.key === key) {
      if (current.value !== null) return Promise.resolve(current.value);
      if (current.pending !== null) return current.pending;
    }

    const revision = (current?.revision ?? 0) + 1;
    // Capture the inputs for this key synchronously, before a queued edit can mutate them.
    const pending: Promise<Value> = build().then(
      (value) => {
        const latest = this.#entries.get(actor);
        if (latest?.key === key && latest.revision === revision && latest.pending === pending) {
          this.#entries.set(actor, { key, revision, pending: null, value });
        }
        return value;
      },
      (error: unknown) => {
        const latest = this.#entries.get(actor);
        if (latest?.key === key && latest.revision === revision && latest.pending === pending) {
          this.#entries.delete(actor);
        }
        throw error;
      }
    );
    this.#entries.set(actor, { key, revision, pending, value: null });
    return pending;
  }

  holds(actor: object, value: Value): boolean {
    return this.#entries.get(actor)?.value === value;
  }

  invalidate(actor: object): void {
    this.#entries.delete(actor);
  }
}

interface ActorEditingPlan {
  readonly plan: ProgressionPlan;
}

interface ActorPlanRevision extends ActorEditingPlan {
  isCurrent(input: ActorRenderFoundationKeyInput): boolean;
  readonly projection: EditingProjection;
  readonly draft: DraftState;
  readonly recentlyInvalidatedStepIds: ReadonlySet<string>;
  resolveFoundation(build: () => Promise<ActorRenderFoundation>): Promise<ActorRenderFoundation>;
}

export const actorRenderFoundationCache = new ActorRenderFoundationCache<ActorPlanRevision>();

/** Commands need the plan before they need pane readiness. Share both only within the same projection. */
export function resolveActorPlanRevision(
  input: ActorRenderFoundationKeyInput,
  build: (draft: DraftState, projection: CharacterProjection) => Promise<ActorEditingPlan>
): Promise<ActorPlanRevision> {
  const key = buildActorRenderFoundationKey(input);
  const recovery = hasApplyRecoveryState(input.draft);
  const start = async (): Promise<ActorPlanRevision> => {
    const draft = cloneData(input.draft);
    const recentlyInvalidatedStepIds = new Set(input.recentlyInvalidatedStepIds);
    const documents = createCharacterProjection(input.actor, draft);
    const editing = await build(draft, documents);
    let foundation: Promise<ActorRenderFoundation> | undefined;
    return {
      ...editing,
      projection: createEditingProjection(input.actor, draft, editing.plan.steps, input.snapshot.skillRanks, documents),
      draft,
      recentlyInvalidatedStepIds,
      isCurrent(this: ActorPlanRevision, current) {
        return (
          current.actor === input.actor &&
          (recovery || actorRenderFoundationCache.holds(input.actor, this)) &&
          key === buildActorRenderFoundationKey(current)
        );
      },
      resolveFoundation(this: ActorPlanRevision, assemble) {
        foundation ??= assemble().catch((error: unknown) => {
          // A failed assembly may have cached a missing source. Retry with fresh documents.
          if (actorRenderFoundationCache.holds(input.actor, this)) actorRenderFoundationCache.invalidate(input.actor);
          foundation = undefined;
          throw error;
        });
        return foundation;
      },
    };
  };
  if (recovery) {
    actorRenderFoundationCache.invalidate(input.actor);
    return start();
  }
  return actorRenderFoundationCache.resolve(input.actor, key, start);
}

export function buildActorRenderFoundationKey(input: ActorRenderFoundationKeyInput): string {
  return stableJson({
    schema: input.planSchema ?? ACTOR_RENDER_FOUNDATION_SCHEMA,
    targetLevel: input.draft.targetLevel,
    actor: actorBuildMaterial(input.actor, input.snapshot),
    draft: buildRelevantDraft(input.draft),
    suppressEquipment: importedHistorySuppressesEquipment(input.snapshot, input.draft),
    recovering: hasApplyRecoveryState(input.draft),
    invalidatedStepIds: [...input.recentlyInvalidatedStepIds].sort(),
    settings: input.settings,
    sourceGeneration: input.sourceGeneration,
  });
}

export function buildActorRenderFoundationLanguageSettings(
  languageConfiguration: unknown,
  unavailableCampaignLanguages: unknown
): ActorRenderFoundationLanguageSettings {
  const unavailable =
    unavailableCampaignLanguages instanceof Set
      ? [...unavailableCampaignLanguages]
      : Array.isArray(unavailableCampaignLanguages)
        ? unavailableCampaignLanguages
        : [];
  return {
    languageConfiguration: isRecord(languageConfiguration) ? { ...languageConfiguration } : null,
    unavailableCampaignLanguages: Array.from(
      new Set(unavailable.filter((entry): entry is string => typeof entry === "string"))
    ).sort(),
  };
}

function actorBuildMaterial(actor: object, snapshot: ActorSnapshot): unknown {
  const candidate = actor as {
    _source?: { system?: unknown; flags?: unknown };
    system?: {
      details?: { languages?: { value?: unknown } };
      build?: { attributes?: { boosts?: unknown } };
    };
    flags?: unknown;
    items?: unknown;
  };
  return {
    snapshot,
    system: candidate._source?.system ?? candidate.system ?? null,
    preparedLanguages: candidate.system?.details?.languages?.value,
    preparedBoosts: candidate.system?.build?.attributes?.boosts,
    flags: buildRelevantActorFlags(candidate._source?.flags ?? candidate.flags),
    items: actorItemSources(candidate.items),
  };
}

function buildRelevantActorFlags(value: unknown): unknown {
  if (!isRecord(value)) return value ?? null;
  const flags = { ...value };
  const wayfinder = flags[MODULE_ID];
  if (isRecord(wayfinder)) {
    const moduleFlags = { ...wayfinder };
    delete moduleFlags.draft;
    flags[MODULE_ID] = moduleFlags;
  }
  return flags;
}

function actorItemSources(value: unknown): unknown[] {
  const items = Array.isArray(value) ? value : isRecord(value) && Array.isArray(value.contents) ? value.contents : [];
  return items
    .map((item) => {
      if (!isRecord(item)) return item;
      return item._source ?? item;
    })
    .sort((left, right) => stableJson(itemIdentity(left)).localeCompare(stableJson(itemIdentity(right))));
}

function itemIdentity(value: unknown): unknown {
  if (!isRecord(value)) return value;
  return { id: value._id ?? value.id ?? null, type: value.type ?? null, name: value.name ?? null };
}

function buildRelevantDraft(draft: DraftState): unknown {
  const {
    acquisition: _acquisition,
    acquisitionCorrupt: _acquisitionCorrupt,
    equipmentPolicyRequests: _equipmentPolicyRequests,
    applyAttemptStepIds: _applyAttemptStepIds,
    applyCompletedStepIds: _applyCompletedStepIds,
    applyRecoveryActorUpdate: _applyRecoveryActorUpdate,
    applySpellRarityAttestations: _applySpellRarityAttestations,
    updatedAt: _updatedAt,
    ...buildDraft
  } = draft;
  return buildDraft;
}

function stableJson(value: unknown): string {
  return JSON.stringify(stableValue(value, new WeakSet<object>()));
}

function stableValue(value: unknown, ancestors: WeakSet<object>): unknown {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "undefined" || typeof value === "function" || typeof value === "symbol") return null;
  if (Array.isArray(value)) return value.map((entry) => stableValue(entry, ancestors));
  if (!isRecord(value)) return String(value);
  if (ancestors.has(value)) return "[Circular]";
  ancestors.add(value);
  const normalized = Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, stableValue(value[key], ancestors)])
  );
  ancestors.delete(value);
  return normalized;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
