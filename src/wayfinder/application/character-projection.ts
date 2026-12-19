import type { BuildStateActor, SingletonItemType } from "../../build-state/document-types.js";
import { getEffectiveBuildState, getEffectiveSingletonDocument } from "../../build-state.js";
import { fetchSelectionDocument } from "../../pack/access.js";
import type { DraftState, SelectionRef } from "../../types.js";

function sharedRead<Input, Value>(key: (input: Input) => string, read: (input: Input) => Promise<Value>) {
  const reads = new Map<string, Promise<Value>>();
  return (input: Input): Promise<Value> => {
    const id = key(input);
    const existing = reads.get(id);
    if (existing) return existing;
    const pending = read(input).catch((error: unknown) => {
      reads.delete(id);
      throw error;
    });
    reads.set(id, pending);
    return pending;
  };
}

export function shareSelectionReads<T>(read: (selection: SelectionRef) => Promise<T>) {
  // A source can participate in several slots. Include the UUID fallback as well as the direct lookup.
  return sharedRead((selection) => JSON.stringify([selection.packId, selection.documentId, selection.uuid]), read);
}

export function shareSingletonReads<T>(read: (type: SingletonItemType) => Promise<T>) {
  return sharedRead((type) => type, read);
}

/** Owned by a single editing revision or validation pass. Never carried across an Apply checkpoint. */
export function createCharacterProjection(actor: BuildStateActor, draft: DraftState, fetch = fetchSelectionDocument) {
  const fetchDocument = shareSelectionReads(fetch);
  const resolveDocument = shareSingletonReads((type) =>
    getEffectiveSingletonDocument(actor, draft, type, fetchDocument)
  );
  let state: ReturnType<typeof getEffectiveBuildState> | undefined;
  return {
    resolveDocument,
    fetchSelectionDocument: fetchDocument,
    effectiveBuildState: () => {
      state ??= getEffectiveBuildState(actor, draft, resolveDocument).catch((error: unknown) => {
        state = undefined;
        throw error;
      });
      return state;
    },
  };
}

export type CharacterProjection = ReturnType<typeof createCharacterProjection>;
