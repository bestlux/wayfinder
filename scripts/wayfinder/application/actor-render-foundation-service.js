import { MODULE_ID } from "../../constants.js";
import { cloneData } from "../../shared/cloning.js";
import { importedHistorySuppressesEquipment } from "../plan-service.js";
import { createCharacterProjection, createEditingProjection, } from "./character-projection.js";
import { hasApplyRecoveryState } from "./draft-lifecycle-service.js";
export const ACTOR_RENDER_FOUNDATION_SCHEMA = "wayfinder-actor-render-foundation-v1";
export class ActorRenderFoundationCache {
    #entries = new WeakMap();
    resolve(actor, key, build) {
        const current = this.#entries.get(actor);
        if (current?.key === key) {
            if (current.value !== null)
                return Promise.resolve(current.value);
            if (current.pending !== null)
                return current.pending;
        }
        const revision = (current?.revision ?? 0) + 1;
        // Capture the inputs for this key synchronously, before a queued edit can mutate them.
        const pending = build().then((value) => {
            const latest = this.#entries.get(actor);
            if (latest?.key === key && latest.revision === revision && latest.pending === pending) {
                this.#entries.set(actor, { key, revision, pending: null, value });
            }
            return value;
        }, (error) => {
            const latest = this.#entries.get(actor);
            if (latest?.key === key && latest.revision === revision && latest.pending === pending) {
                this.#entries.delete(actor);
            }
            throw error;
        });
        this.#entries.set(actor, { key, revision, pending, value: null });
        return pending;
    }
    holds(actor, value) {
        return this.#entries.get(actor)?.value === value;
    }
    invalidate(actor) {
        this.#entries.delete(actor);
    }
}
export const actorRenderFoundationCache = new ActorRenderFoundationCache();
/** Commands need the plan before they need pane readiness. Share both only within the same projection. */
export function resolveActorPlanRevision(input, build) {
    const key = buildActorRenderFoundationKey(input);
    const recovery = hasApplyRecoveryState(input.draft);
    const start = async () => {
        const draft = cloneData(input.draft);
        const recentlyInvalidatedStepIds = new Set(input.recentlyInvalidatedStepIds);
        const documents = createCharacterProjection(input.actor, draft);
        const editing = await build(draft, documents);
        let foundation;
        return {
            ...editing,
            projection: createEditingProjection(input.actor, draft, editing.plan.steps, input.snapshot.skillRanks, documents),
            draft,
            recentlyInvalidatedStepIds,
            isCurrent(current) {
                return (current.actor === input.actor &&
                    (recovery || actorRenderFoundationCache.holds(input.actor, this)) &&
                    key === buildActorRenderFoundationKey(current));
            },
            resolveFoundation(assemble) {
                foundation ??= assemble().catch((error) => {
                    // A failed assembly may have cached a missing source. Retry with fresh documents.
                    if (actorRenderFoundationCache.holds(input.actor, this))
                        actorRenderFoundationCache.invalidate(input.actor);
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
export function buildActorRenderFoundationKey(input) {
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
export function buildActorRenderFoundationLanguageSettings(languageConfiguration, unavailableCampaignLanguages) {
    const unavailable = unavailableCampaignLanguages instanceof Set
        ? [...unavailableCampaignLanguages]
        : Array.isArray(unavailableCampaignLanguages)
            ? unavailableCampaignLanguages
            : [];
    return {
        languageConfiguration: isRecord(languageConfiguration) ? { ...languageConfiguration } : null,
        unavailableCampaignLanguages: Array.from(new Set(unavailable.filter((entry) => typeof entry === "string"))).sort(),
    };
}
function actorBuildMaterial(actor, snapshot) {
    const candidate = actor;
    return {
        snapshot,
        system: candidate._source?.system ?? candidate.system ?? null,
        preparedLanguages: candidate.system?.details?.languages?.value,
        preparedBoosts: candidate.system?.build?.attributes?.boosts,
        flags: buildRelevantActorFlags(candidate._source?.flags ?? candidate.flags),
        items: actorItemSources(candidate.items),
    };
}
function buildRelevantActorFlags(value) {
    if (!isRecord(value))
        return value ?? null;
    const flags = { ...value };
    const wayfinder = flags[MODULE_ID];
    if (isRecord(wayfinder)) {
        const moduleFlags = { ...wayfinder };
        delete moduleFlags.draft;
        flags[MODULE_ID] = moduleFlags;
    }
    return flags;
}
function actorItemSources(value) {
    const items = Array.isArray(value) ? value : isRecord(value) && Array.isArray(value.contents) ? value.contents : [];
    return items
        .map((item) => {
        if (!isRecord(item))
            return item;
        return item._source ?? item;
    })
        .sort((left, right) => stableJson(itemIdentity(left)).localeCompare(stableJson(itemIdentity(right))));
}
function itemIdentity(value) {
    if (!isRecord(value))
        return value;
    return { id: value._id ?? value.id ?? null, type: value.type ?? null, name: value.name ?? null };
}
function buildRelevantDraft(draft) {
    const { acquisition: _acquisition, acquisitionCorrupt: _acquisitionCorrupt, equipmentPolicyRequests: _equipmentPolicyRequests, applyAttemptStepIds: _applyAttemptStepIds, applyCompletedStepIds: _applyCompletedStepIds, applyRecoveryActorUpdate: _applyRecoveryActorUpdate, applySpellRarityAttestations: _applySpellRarityAttestations, updatedAt: _updatedAt, ...buildDraft } = draft;
    return buildDraft;
}
function stableJson(value) {
    return JSON.stringify(stableValue(value, new WeakSet()));
}
function stableValue(value, ancestors) {
    if (value === null || typeof value === "string" || typeof value === "boolean")
        return value;
    if (typeof value === "number")
        return Number.isFinite(value) ? value : String(value);
    if (typeof value === "bigint")
        return value.toString();
    if (typeof value === "undefined" || typeof value === "function" || typeof value === "symbol")
        return null;
    if (Array.isArray(value))
        return value.map((entry) => stableValue(entry, ancestors));
    if (!isRecord(value))
        return String(value);
    if (ancestors.has(value))
        return "[Circular]";
    ancestors.add(value);
    const normalized = Object.fromEntries(Object.keys(value)
        .sort()
        .map((key) => [key, stableValue(value[key], ancestors)]));
    ancestors.delete(value);
    return normalized;
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
//# sourceMappingURL=actor-render-foundation-service.js.map