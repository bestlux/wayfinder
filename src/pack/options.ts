import { OFFICIAL_PACKS } from "../constants.js";
import { toCompendiumItemUuid } from "../shared/compendium.js";
import { allowsActorOwnedGrantAdoption } from "../shared/grant-creation-policy.js";
import type { OptionContext, OptionRecord, PendingStep, SelectionRef, SuppressedPickerOption } from "../types.js";
import {
  THAUMATURGE_FIXED_IMPLEMENTS,
  THAUMATURGE_IMPLEMENT_ORIGINS,
} from "../wayfinder/domain/physical-grant-route-registry.js";
import { resolveStaticGrantChoiceSources } from "../wayfinder/static-grant-choice-sources.js";
import { fetchSelectionDocument, getGamePack, getPackIndex, type PackIndexEntry } from "./access.js";
import { buildStaticGrantChoiceDisclosure, classifyEmbeddedChoices } from "./embedded-choice-policy.js";
import {
  extractEntrySlug,
  extractEntryTraits,
  normalizeTraitList,
  numericOrNull,
  resolveFeatType,
  stringOrNull,
} from "./entry.js";
import {
  classifyFilterDecision,
  classifyHeritageContext,
  getPackageAncestryCatalog,
  getTraitCatalog,
  resolvePackIds,
} from "./filter-policy.js";

const EMPTY_OPTION_CONTEXT: OptionContext = {
  ancestrySlug: null,
  ancestryTraits: [],
  heritageTraits: [],
  classSlug: null,
  classHasSpellcasting: false,
  deitySelected: false,
  sanctification: null,
  hasDedicationFeat: false,
};

export async function getOptionsForStep(
  step: PendingStep,
  context: OptionContext = EMPTY_OPTION_CONTEXT
): Promise<OptionRecord[]> {
  return (await getOptionQueryForStep(step, context)).options;
}

export interface OptionQueryResult {
  options: OptionRecord[];
  suppressedOptions: SuppressedPickerOption[];
}

export async function getOptionQueryForStep(
  step: PendingStep,
  context: OptionContext = EMPTY_OPTION_CONTEXT,
  candidate?: Pick<SelectionRef, "packId" | "documentId">
): Promise<OptionQueryResult> {
  if ((step.kind !== "pick-item" && step.kind !== "class-branch" && step.kind !== "spell-choice") || !step.filters) {
    return { options: [], suppressedOptions: [] };
  }

  const enabledPacks = resolvePackIds(step.slotKind, step.filters);
  const packIds = candidate ? enabledPacks.filter((id) => candidate.packId === id) : enabledPacks;
  if (packIds.length === 0) return { options: [], suppressedOptions: [] };

  const needsAncestryTraits =
    step.slotKind === "ancestry-feat" ||
    (step.slotKind === "campaign-feat" &&
      (!Array.isArray(step.filters.featTypes) || step.filters.featTypes.includes("ancestry")));
  const traitCatalog = needsAncestryTraits ? await getTraitCatalog(step.slotKind) : new Set<string>();
  const needsHeritageInference =
    step.slotKind === "heritage" &&
    context.ancestrySlug &&
    packIds.some((packId) => !OFFICIAL_PACKS.heritage.some((official) => official === packId));
  const packageAncestries = needsHeritageInference ? await getPackageAncestryCatalog() : new Map();
  const results: Array<{ entry: PackIndexEntry; option: OptionRecord }> = [];
  const suppressedOptions: SuppressedPickerOption[] = [];

  for (const packId of packIds) {
    const pack = getGamePack(packId);
    if (!pack) {
      continue;
    }

    const index = await getPackIndex(pack, packId);
    for (const entry of index) {
      if (candidate && candidate.documentId !== String(entry._id)) continue;
      const filterDecision = classifyFilterDecision(entry, packId, step, context, traitCatalog);
      if (filterDecision.kind === "exclude" && filterDecision.category === "ordinary-legality") {
        continue;
      }
      const heritageDecision =
        step.slotKind === "heritage"
          ? classifyHeritageContext(entry, packId, context, packageAncestries)
          : ({ kind: "include" } as const);
      if (heritageDecision.kind === "exclude" && heritageDecision.category === "ordinary-legality") {
        continue;
      }

      const level = numericOrNull(entry?.system?.level?.value);
      const featType = resolveFeatType(entry);
      const slug = extractEntrySlug(entry);
      const traits = extractEntryTraits(entry);
      const documentId = String(entry._id);
      const uuid = toCompendiumItemUuid(packId, documentId);
      if (isSelectedInDifferentDraftSlot(step, uuid, context) || isOwnedByActor(step, uuid, context)) {
        continue;
      }

      const name = String(entry.name ?? "Unknown Option");
      const unsupportedImplementReason = thaumaturgeImplementSuppressionReason(step, uuid);

      if (filterDecision.kind === "exclude" || heritageDecision.kind === "exclude" || unsupportedImplementReason) {
        suppressedOptions.push({
          uuid,
          name,
          reason:
            unsupportedImplementReason ??
            (heritageDecision.kind === "exclude"
              ? "ambiguous-heritage-ownership"
              : filterDecision.kind === "exclude" && filterDecision.category === "fail-closed-policy"
                ? filterDecision.reason
                : "unvalidated-eligibility"),
        });
        continue;
      }

      results.push({
        entry,
        option: {
          value: `${packId}:${documentId}`,
          packId,
          documentId,
          uuid,
          img: String(entry.img ?? ""),
          itemType: String(entry.type ?? ""),
          featType,
          name,
          level,
          slug,
          traits,
          ...(entry.type === "feat" ? { featTraits: normalizeTraitList(entry.system?.traits?.value) } : {}),
          rarity: stringOrNull(entry?.system?.traits?.rarity),
          source:
            stringOrNull(entry?.system?.publication?.title) ??
            stringOrNull(pack.metadata?.label) ??
            stringOrNull(pack.title) ??
            stringOrNull(pack.metadata?.packageName),
          label: level === null ? name : `${name} (Level ${level})`,
        },
      });
    }
  }

  const grants = disclosureSources(context);
  const enriched = await Promise.all(
    results.map(async ({ entry, option }) => ({
      ...option,
      disclosure: await resolveOptionDisclosure(entry, option, context, step, grants),
    }))
  );
  return {
    options: dedupeAndSort(enriched),
    suppressedOptions: dedupeSuppressedOptions(suppressedOptions),
  };
}

function thaumaturgeImplementSuppressionReason(
  step: PendingStep,
  uuid: string
): SuppressedPickerOption["reason"] | null {
  if (
    step.kind !== "class-branch" ||
    step.branch.classSlug !== "thaumaturge" ||
    !THAUMATURGE_IMPLEMENT_ORIGINS.some(
      (origin) => origin.slotId === step.slotId && origin.selectorUuid === step.branch.selectorUuid
    ) ||
    THAUMATURGE_FIXED_IMPLEMENTS.some(
      (implement) => uuid === `Compendium.pf2e.classfeatures.Item.${implement.featureId}`
    )
  ) {
    return null;
  }
  return uuid === "Compendium.pf2e.classfeatures.Item.YiDkrwaxiF7Gao7y" ||
    uuid === "Compendium.pf2e.classfeatures.Item.84GDSAXaMKMTg2IT"
    ? "unvalidated-granted-choice"
    : "unreviewed-implement";
}

// Share reads only within this query. Each parent still classifies its own
// grants, and the next query (including Apply) gets a fresh document lookup.
function disclosureSources(context: OptionContext) {
  const documents = new Map<string, ReturnType<typeof fetchSelectionDocument>>();
  return {
    activeRollOptions: new Set(context.rollOptions ?? []),
    fetchSelectionDocument: (selection: SelectionRef) => {
      const current = documents.get(selection.uuid);
      if (current !== undefined) return current;
      const pending = fetchSelectionDocument(selection);
      documents.set(selection.uuid, pending);
      return pending;
    },
  };
}

async function resolveOptionDisclosure(
  entry: PackIndexEntry,
  option: OptionRecord,
  context: OptionContext,
  step: PendingStep,
  grants: ReturnType<typeof disclosureSources>
): Promise<string | null> {
  const disclosures = [await resolveStaticGrantDisclosure(entry, option, context, grants)];
  if (step.slotKind === "class" && !OFFICIAL_PACKS.class.some((officialPackId) => officialPackId === option.packId)) {
    disclosures.push(
      "Third-party class: Wayfinder uses structured PF2E data and generic milestones, but custom spellcasting, resources, and prose-only restrictions may require manual setup and rules review."
    );
  }

  const combined = disclosures.filter((disclosure): disclosure is string => !!disclosure).join(" ");
  return combined || null;
}

async function resolveStaticGrantDisclosure(
  entry: PackIndexEntry,
  option: OptionRecord,
  context: OptionContext,
  grants: ReturnType<typeof disclosureSources>
): Promise<string | null> {
  const sourceSelection: SelectionRef = {
    slotId: "static-grant-disclosure-probe",
    packId: option.packId,
    documentId: option.documentId,
    uuid: option.uuid,
    itemType: option.itemType,
    featType: option.featType,
    name: option.name,
    level: option.level,
    slug: option.slug,
  };
  const staticGrantSources = await resolveStaticGrantChoiceSources({
    sources: [{ sourceSelection, sourceDocument: entry }],
    ...grants,
  });
  if (staticGrantSources.length === 0) {
    return null;
  }

  return buildStaticGrantChoiceDisclosure(
    classifyEmbeddedChoices(entry, option.packId, {
      sourceItemType: "feat",
      classSlug: context.classSlug,
      optionContext: context,
      requireResolvedActorPlaceholders: true,
      staticGrantSources,
    })
  );
}

export async function resolveSelection(
  rawValue: string,
  step: PendingStep,
  context: OptionContext = EMPTY_OPTION_CONTEXT
): Promise<SelectionRef | null> {
  const separator = rawValue.lastIndexOf(":");
  if (separator <= 0 || separator === rawValue.length - 1) return null;
  const { options } = await getOptionQueryForStep(step, context, {
    packId: rawValue.slice(0, separator),
    documentId: rawValue.slice(separator + 1),
  });
  const selected = options.find((option) => option.value === rawValue);
  if (!selected) {
    return null;
  }

  return {
    slotId: step.slotId,
    packId: selected.packId,
    documentId: selected.documentId,
    uuid: selected.uuid,
    itemType: selected.itemType,
    featType: selected.featType,
    name: selected.name,
    level: selected.level,
    slug: selected.slug,
  };
}

function isSelectedInDifferentDraftSlot(step: PendingStep, uuid: string, context: OptionContext): boolean {
  const selectedUuidsBySlotId = context.selectedUuidsBySlotId ?? {};
  const selectedSpellChoicesBySlotId = context.selectedSpellChoicesBySlotId ?? {};
  const destinationKey = step.kind === "spell-choice" ? step.spellChoice.destination.key : null;
  const normalizedUuid = uuid.trim().toLowerCase();
  return (
    Object.entries(selectedUuidsBySlotId).some(
      ([slotId, selectedUuid]) => slotId !== step.slotId && selectedUuid.trim().toLowerCase() === normalizedUuid
    ) ||
    Object.entries(selectedSpellChoicesBySlotId).some(
      ([slotId, selected]) =>
        slotId !== step.slotId &&
        destinationKey === selected.destinationKey &&
        selected.uuids.some((selectedUuid) => selectedUuid.trim().toLowerCase() === normalizedUuid)
    )
  );
}

function isOwnedByActor(step: PendingStep, uuid: string, context: OptionContext): boolean {
  if (allowsActorOwnedGrantAdoption(step)) {
    return false;
  }

  const normalizedUuid = uuid.trim().toLowerCase();
  if (step.kind === "spell-choice") {
    return (context.actorSpellUuidsByDestinationKey?.[step.spellChoice.destination.key] ?? []).some(
      (sourceId) => sourceId.trim().toLowerCase() === normalizedUuid
    );
  }

  const actorSourceIds = context.actorSourceIds ?? [];
  if (actorSourceIds.length === 0) {
    return false;
  }

  return actorSourceIds.some((sourceId) => sourceId.trim().toLowerCase() === normalizedUuid);
}

function dedupeAndSort(options: OptionRecord[]): OptionRecord[] {
  const deduped = new Map<string, OptionRecord>();
  for (const option of options) {
    deduped.set(option.uuid, option);
  }

  return Array.from(deduped.values()).sort((left, right) => {
    const leftLevel = left.level ?? 0;
    const rightLevel = right.level ?? 0;
    if (leftLevel !== rightLevel) {
      return leftLevel - rightLevel;
    }
    return left.name.localeCompare(right.name);
  });
}

function dedupeSuppressedOptions(options: SuppressedPickerOption[]): SuppressedPickerOption[] {
  return Array.from(new Map(options.map((option) => [option.uuid, option])).values()).sort((left, right) =>
    left.name.localeCompare(right.name)
  );
}
