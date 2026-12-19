import { getEffectiveBuildState, getEffectiveSingletonDocument } from "../../build-state.js";
import { fetchSelectionDocument } from "../../pack/access.js";
function sharedRead(key, read) {
    const reads = new Map();
    return (input) => {
        const id = key(input);
        const existing = reads.get(id);
        if (existing)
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
    let state;
    return {
        resolveDocument,
        fetchSelectionDocument: fetchDocument,
        effectiveBuildState: () => {
            state ??= getEffectiveBuildState(actor, draft, resolveDocument).catch((error) => {
                state = undefined;
                throw error;
            });
            return state;
        },
    };
}
//# sourceMappingURL=character-projection.js.map