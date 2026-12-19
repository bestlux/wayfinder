import { getEffectiveBuildState, getEffectiveSingletonDocument, listActorItems } from "../../build-state.js";
import { fetchSelectionDocument } from "../../pack/access.js";
import { extractDocumentSlug } from "../../shared/slug.js";
import { compileSkillPaneProgression } from "./build-skill-pane-service.js";
import { hasApplyRecoveryState } from "./draft-lifecycle-service.js";
import { buildOptionContext } from "./option-context-service.js";
function sharedValue(read) {
    let value;
    return () => {
        value ??= read().catch((error) => {
            value = undefined;
            throw error;
        });
        return value;
    };
}
function sharedRead(key, read) {
    const reads = new Map();
    return (input) => {
        const id = key(input);
        const existing = reads.get(id);
        if (existing !== undefined)
            return existing;
        const pending = read(input).catch((error) => {
            reads.delete(id);
            throw error;
        });
        reads.set(id, pending);
        return pending;
    };
}
export function shareSelectionReads(read) {
    // A source can participate in several slots. Include the UUID fallback as well as the direct lookup.
    return sharedRead((selection) => JSON.stringify([selection.packId, selection.documentId, selection.uuid]), read);
}
export function shareSingletonReads(read) {
    return sharedRead((type) => type, read);
}
/** Owned by a single editing revision or validation pass. Never carried across an Apply checkpoint. */
export function createCharacterProjection(actor, draft, fetch = fetchSelectionDocument) {
    const fetchDocument = shareSelectionReads(fetch);
    const resolveDocument = shareSingletonReads((type) => getEffectiveSingletonDocument(actor, draft, type, fetchDocument));
    return {
        resolveDocument,
        fetchSelectionDocument: fetchDocument,
        effectiveBuildState: sharedValue(() => getEffectiveBuildState(actor, draft, resolveDocument)),
    };
}
/** A step's own slot is excluded from its option context. Never reuse it for another step. */
export function createEditingProjection(actor, draft, steps, skillRanks, projection) {
    const skillProgression = sharedValue(() => compileSkillPaneProgression(draft, {
        actorDocuments: listActorItems(actor),
        baseSkillRanks: skillRanks,
        steps,
        resolveDocument: projection.resolveDocument,
        resolveSelectionDocument: projection.fetchSelectionDocument,
        localize: (value) => game.i18n.localize(value),
        mode: hasApplyRecoveryState(draft) ? "recovery" : "editing",
    }));
    const optionContext = sharedRead((step) => step.id, async (step) => buildOptionContext({
        draft,
        steps,
        excludedFeatSlotId: step.slotId,
        maximumFeatLevel: step.level,
        skillRanks,
        skillProgression: await skillProgression(),
        resolveDocument: projection.resolveDocument,
        listActorItems: () => listActorItems(actor),
        fetchSelectionDocument: projection.fetchSelectionDocument,
        extractDocumentSlug,
    }));
    return { ...projection, skillProgression, optionContext };
}
//# sourceMappingURL=character-projection.js.map