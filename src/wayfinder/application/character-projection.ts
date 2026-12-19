import type { BuildStateActor, SingletonItemType } from "../../build-state/document-types.js";
import { getEffectiveBuildState, getEffectiveSingletonDocument, listActorItems } from "../../build-state.js";
import { fetchSelectionDocument } from "../../pack/access.js";
import { extractDocumentSlug } from "../../shared/slug.js";
import type { DraftState, PendingStep, SelectionRef } from "../../types.js";
import { compileSkillPaneProgression } from "./build-skill-pane-service.js";
import { hasApplyRecoveryState } from "./draft-lifecycle-service.js";
import { buildOptionContext } from "./option-context-service.js";

function sharedValue<Value>(read: () => Promise<Value>) {
  let value: Promise<Value> | undefined;
  return () => {
    value ??= read().catch((error: unknown) => {
      value = undefined;
      throw error;
    });
    return value;
  };
}

function sharedRead<Input, Value>(key: (input: Input) => string, read: (input: Input) => Promise<Value>) {
  const reads = new Map<string, Promise<Value>>();
  return (input: Input): Promise<Value> => {
    const id = key(input);
    const existing = reads.get(id);
    if (existing !== undefined) return existing;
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
  return {
    resolveDocument,
    fetchSelectionDocument: fetchDocument,
    effectiveBuildState: sharedValue(() => getEffectiveBuildState(actor, draft, resolveDocument)),
  };
}

export type CharacterProjection = ReturnType<typeof createCharacterProjection>;

/** A step's own slot is excluded from its option context. Never reuse it for another step. */
export function createEditingProjection(
  actor: BuildStateActor,
  draft: DraftState,
  steps: PendingStep[],
  skillRanks: Record<string, number>,
  projection: CharacterProjection
) {
  const skillProgression = sharedValue(() =>
    compileSkillPaneProgression(draft, {
      actorDocuments: listActorItems(actor),
      baseSkillRanks: skillRanks,
      steps,
      resolveDocument: projection.resolveDocument,
      resolveSelectionDocument: projection.fetchSelectionDocument,
      localize: (value) => game.i18n.localize(value),
      mode: hasApplyRecoveryState(draft) ? "recovery" : "editing",
    })
  );
  const optionContext = sharedRead(
    (step: PendingStep) => step.id,
    async (step) =>
      buildOptionContext({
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
      })
  );
  return { ...projection, skillProgression, optionContext };
}

export type EditingProjection = ReturnType<typeof createEditingProjection>;
