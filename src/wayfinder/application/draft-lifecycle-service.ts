import { DRAFT_FLAG, STATE_FLAG } from "../../constants.js";
import { buildDraftPatch, createEmptyDraft, createEmptyState, normalizeDraft } from "../../draft-service.js";
import { cloneData } from "../../shared/cloning.js";
import type {
  AppliedSpellRarityAttestation,
  DraftState,
  ExistingCharacterHistory,
  ModuleState,
  PendingStep,
  SelectionRef,
} from "../../types.js";
import { normalizeAcquisitionCurrencyConvergenceWitness } from "../domain/acquisition-currency-convergence.js";
import {
  recordAcquisitionCurrencyConvergenceWitness,
  recordClassGrantReconciliations,
} from "../domain/acquisition-draft.js";
import { assertPreparedAcquisitionIdentityPlanMatches } from "../domain/acquisition-identity.js";
import type { ClassGrantReconciliationResultV1 } from "../domain/class-grant-reconciliation.js";
import {
  type AcquisitionFinalEvidence,
  assertCompletedAcquisitionManifestMatchesIdentityPlan,
  completedClassGrantsMatchFinalReconciliation,
  manifestsDescribeSameOutcome,
  normalizeCompletedAcquisitionManifest,
} from "../domain/completed-acquisition-manifest.js";
import { readDraftStepSelection } from "../domain/draft-decisions.js";
import {
  evaluateWayfinderDraftReadiness,
  type WayfinderStepEvaluation,
  type WayfinderStepIssue,
} from "../domain/step-evaluation.js";

export interface ApplyDraftLifecycleArgs {
  actorName: string;
  currentLevel: number;
  draft: DraftState;
  existingCompletedStepIds?: string[];
  existingCharacterHistory?: ExistingCharacterHistory | null;
  appliedSpellRarityAttestations?: AppliedSpellRarityAttestation[];
  steps: PendingStep[];
  evaluateStep: (step: PendingStep) => Promise<WayfinderStepEvaluation>;
  validateSelectionEligibility?: (selection: SelectionRef, step: PendingStep) => Promise<boolean>;
  additionalBlockers?: WayfinderStepIssue[];
  acquisitionExecutionAvailable?: boolean;
  assertAcquisitionApplyAuthority?: () => void;
  reviewLines?: string[];
  confirmApply?: (message: string) => boolean | Promise<boolean>;
  beforeApply?: (applyAttemptDraft: DraftState) => Promise<void>;
  applyDraftToActor: (buildFinalActorUpdate: BuildApplyFinalActorUpdate) => Promise<void>;
  finalizeRecoveredDraft?: (
    recoveryActorUpdate: Record<string, unknown>,
    buildFinalActorUpdate: BuildApplyFinalActorUpdate
  ) => Promise<void>;
  now?: () => string;
}

export type ApplyFinalStateSnapshot = Pick<ModuleState, "completedStepIds" | "existingCharacterHistory"> &
  Partial<
    Pick<
      ModuleState,
      "lastAppliedSpellRarityAttestations" | "completedAcquisitionManifest" | "completedAcquisitionManifestCorrupt"
    >
  >;
export interface ApplyFinalEvidence {
  readonly classGrantReconciliations: readonly ClassGrantReconciliationResultV1[];
  readonly acquisition: AcquisitionFinalEvidence;
}
export type BuildApplyFinalActorUpdate = (
  currentState?: ApplyFinalStateSnapshot,
  evidence?: ApplyFinalEvidence
) => Record<string, unknown>;

export type ApplyDraftLifecycleResult =
  | { kind: "warning"; warning: "draft-not-ready" | "no-pending-steps"; blockers: WayfinderStepIssue[] }
  | { kind: "cancelled" }
  | { kind: "applied"; nextDraft: DraftState };

export async function applyDraftLifecycle(args: ApplyDraftLifecycleArgs): Promise<ApplyDraftLifecycleResult> {
  if (args.draft.acquisitionCorrupt) {
    return {
      kind: "warning",
      warning: "draft-not-ready",
      blockers: [
        {
          code: "dependency-review",
          stepId: "starting-equipment",
          slotId: "starting-equipment",
          title: "Starting equipment",
          message: "The saved equipment cart is damaged. Clear it before you apply.",
        },
      ],
    };
  }
  if (args.draft.acquisition && args.acquisitionExecutionAvailable !== true) {
    return {
      kind: "warning",
      warning: "draft-not-ready",
      blockers: [
        {
          code: "dependency-review",
          stepId: "starting-equipment",
          slotId: "starting-equipment",
          title: "Starting equipment",
          message: "Wayfinder cannot buy equipment yet. That part is still being built.",
        },
      ],
    };
  }
  if (args.draft.acquisition) {
    try {
      if (!args.assertAcquisitionApplyAuthority) {
        throw new Error("Starting-equipment Apply requires current acquisition authority.");
      }
      args.assertAcquisitionApplyAuthority();
    } catch (error) {
      return {
        kind: "warning",
        warning: "draft-not-ready",
        blockers: [
          {
            code: "dependency-review",
            stepId: "starting-equipment-authority",
            slotId: "starting-equipment",
            title: "Starting equipment authority",
            message: error instanceof Error ? error.message : "Starting-equipment Apply authority is unavailable.",
          },
        ],
      };
    }
  }
  const recoveryOnly = args.steps.length === 0 && hasApplyRecoveryState(args.draft);
  if (args.steps.length === 0 && !recoveryOnly) {
    return {
      kind: "warning",
      warning: "no-pending-steps",
      blockers: [],
    };
  }

  if ((args.additionalBlockers?.length ?? 0) > 0) {
    return {
      kind: "warning",
      warning: "draft-not-ready",
      blockers: cloneData(args.additionalBlockers ?? []),
    };
  }

  if (!recoveryOnly) {
    const readiness = await evaluateWayfinderDraftReadiness(args.steps, args.evaluateStep);
    if (!readiness.ready) {
      return {
        kind: "warning",
        warning: "draft-not-ready",
        blockers: readiness.blockers,
      };
    }
  }

  const confirmed =
    (await args.confirmApply?.(
      recoveryOnly
        ? buildRecoveryFinalizationConfirmationMessage(args.actorName, args.reviewLines)
        : buildApplyConfirmationMessage(args.actorName, args.steps.length, args.reviewLines)
    )) ?? true;
  if (!confirmed) {
    return {
      kind: "cancelled",
    };
  }

  // A saved pick can become ineligible when its compendium changes. Check before
  // persisting attempt IDs, which lock the player's choices for partial-Apply recovery.
  if (args.validateSelectionEligibility && !hasApplyRecoveryState(args.draft)) {
    for (const step of args.steps) {
      const selection = readDraftStepSelection(args.draft, step);
      if (selection && !(await args.validateSelectionEligibility(selection, step))) {
        return {
          kind: "warning",
          warning: "draft-not-ready",
          blockers: [
            {
              code: "selection-ineligible",
              stepId: step.id,
              slotId: step.slotId,
              title: step.title,
              message: `${selection.name} is no longer eligible for ${step.title}. Review that choice before applying.`,
            },
          ],
        };
      }
    }
  }

  const applyAttemptDraft = buildApplyAttemptDraft(args.draft, args.steps, args.appliedSpellRarityAttestations ?? []);
  await args.beforeApply?.(applyAttemptDraft);

  const appliedAt = (args.now ?? defaultNow)();
  const buildFinalActorUpdate: BuildApplyFinalActorUpdate = (currentState, evidence) => {
    const completedAcquisitionManifest = resolveCompletedAcquisitionManifest({
      draft: args.draft,
      currentState,
      evidence: evidence?.acquisition ?? { kind: "none" },
      classGrantReconciliations: evidence?.classGrantReconciliations ?? [],
    });
    const finalAppliedAt = args.draft.acquisition ? (completedAcquisitionManifest?.appliedAt ?? appliedAt) : appliedAt;
    const completedStepIds = mergeCompletedStepIds(
      currentState?.completedStepIds ?? args.existingCompletedStepIds ?? [],
      [...applyAttemptDraft.applyCompletedStepIds, ...applyAttemptDraft.applyAttemptStepIds]
    );
    return {
      [DRAFT_FLAG]: null,
      [STATE_FLAG]: {
        ...createEmptyState(),
        lastAppliedAt: finalAppliedAt,
        lastTargetLevel: args.draft.targetLevel,
        completedStepIds,
        existingCharacterHistory: currentState
          ? currentState.existingCharacterHistory
          : (args.existingCharacterHistory ?? null),
        lastAppliedSpellRarityAttestations: cloneData(applyAttemptDraft.applySpellRarityAttestations),
        completedAcquisitionManifest,
        completedAcquisitionManifestCorrupt: currentState?.completedAcquisitionManifestCorrupt === true,
      },
    };
  };
  if (recoveryOnly) {
    if (!args.finalizeRecoveredDraft) {
      throw new Error("Wayfinder cannot finalize this recovery draft safely.");
    }
    await args.finalizeRecoveredDraft(cloneData(applyAttemptDraft.applyRecoveryActorUpdate), buildFinalActorUpdate);
  } else {
    await args.applyDraftToActor(buildFinalActorUpdate);
  }

  return {
    kind: "applied",
    nextDraft: normalizeDraft(null, args.currentLevel),
  };
}

function resolveCompletedAcquisitionManifest(args: {
  readonly draft: DraftState;
  readonly currentState: ApplyFinalStateSnapshot | undefined;
  readonly evidence: AcquisitionFinalEvidence;
  readonly classGrantReconciliations: readonly ClassGrantReconciliationResultV1[];
}): ModuleState["completedAcquisitionManifest"] {
  const existing = args.currentState?.completedAcquisitionManifest ?? null;
  if (!args.draft.acquisition) {
    if (args.evidence.kind !== "none") {
      throw new Error("A non-acquisition Apply cannot persist starting-equipment completion evidence.");
    }
    return cloneData(existing);
  }
  if (args.currentState?.completedAcquisitionManifestCorrupt === true) {
    throw new Error("The actor's completed starting-equipment manifest is malformed and cannot be replaced.");
  }
  if (args.evidence.kind !== "completed") {
    throw new Error("Starting-equipment Apply cannot clear its draft without completed manifest evidence.");
  }
  assertPreparedAcquisitionIdentityPlanMatches({
    plan: args.evidence.identityPlan,
    actorId: args.evidence.manifest.actorId,
    draft: args.draft.acquisition,
  });
  const candidate = normalizeCompletedAcquisitionManifest(args.evidence.manifest);
  if (
    !candidate ||
    candidate.id !== args.draft.acquisition.manifestId ||
    candidate.draftId !== args.draft.acquisition.draftId ||
    candidate.batchId !== args.draft.acquisition.batchId ||
    candidate.targetLevel !== args.draft.acquisition.targetLevel
  ) {
    throw new Error("Starting-equipment completion evidence does not match the current acquisition draft.");
  }
  const finalReconciliations = args.classGrantReconciliations.filter((entry) => entry.phase === "final");
  if (
    finalReconciliations.length !== 1 ||
    !completedClassGrantsMatchFinalReconciliation(candidate, finalReconciliations[0]!)
  ) {
    throw new Error("Starting-equipment completion evidence differs from final class-grant reconciliation.");
  }
  assertCompletedAcquisitionManifestMatchesIdentityPlan(candidate, args.evidence.identityPlan);
  if (!existing) return candidate;
  if (
    existing.id !== candidate.id ||
    existing.batchId !== candidate.batchId ||
    !manifestsDescribeSameOutcome(existing, candidate)
  ) {
    throw new Error("A completed starting-equipment manifest already exists for another outcome.");
  }
  return cloneData(existing);
}

export function buildApplyAttemptDraft(
  draft: DraftState,
  steps: PendingStep[],
  appliedSpellRarityAttestations: AppliedSpellRarityAttestation[] = []
): DraftState {
  const nextDraft = cloneData(draft);
  const alreadyRecovering = hasApplyRecoveryState(draft);
  const currentStepIds = steps.map((step) => step.id);
  const currentStepIdSet = new Set(currentStepIds);
  nextDraft.applyCompletedStepIds = mergeCompletedStepIds(
    nextDraft.applyCompletedStepIds,
    nextDraft.applyAttemptStepIds.filter((stepId) => !currentStepIdSet.has(stepId))
  );
  nextDraft.applyAttemptStepIds = mergeCompletedStepIds([], currentStepIds);
  if (!alreadyRecovering) {
    nextDraft.applySpellRarityAttestations = cloneData(appliedSpellRarityAttestations);
  }
  return nextDraft;
}

export function hasApplyRecoveryState(draft: DraftState): boolean {
  return (
    draft.applyAttemptStepIds.length > 0 ||
    draft.applyCompletedStepIds.length > 0 ||
    Object.keys(draft.applyRecoveryActorUpdate).length > 0 ||
    draft.applySpellRarityAttestations.length > 0 ||
    draft.acquisition?.currencyConvergenceWitness != null
  );
}

export class WayfinderRecoveryDraftConflictError extends Error {
  constructor() {
    super("This actor has a newer partial-Apply recovery draft. Review the conflict before changing or saving it.");
    this.name = "WayfinderRecoveryDraftConflictError";
  }
}

export function assertRecoveryDraftWriteAllowed(liveDraft: DraftState, candidateDraft: DraftState): void {
  if (!hasApplyRecoveryState(liveDraft)) {
    return;
  }

  const liveRecoveryStepIds = new Set([...liveDraft.applyCompletedStepIds, ...liveDraft.applyAttemptStepIds]);
  const candidateRecoveryStepIds = new Set([
    ...candidateDraft.applyCompletedStepIds,
    ...candidateDraft.applyAttemptStepIds,
  ]);
  const preservesRecovery =
    hasApplyRecoveryState(candidateDraft) &&
    semanticDraftFingerprint(liveDraft) === semanticDraftFingerprint(candidateDraft) &&
    preservesClassGrantReconciliations(liveDraft, candidateDraft) &&
    preservesAcquisitionCurrencyConvergenceWitness(liveDraft, candidateDraft) &&
    liveDraft.applyCompletedStepIds.every((stepId) => candidateDraft.applyCompletedStepIds.includes(stepId)) &&
    [...liveRecoveryStepIds].every((stepId) => candidateRecoveryStepIds.has(stepId)) &&
    Object.entries(liveDraft.applyRecoveryActorUpdate).every(
      ([path, value]) =>
        path in candidateDraft.applyRecoveryActorUpdate &&
        JSON.stringify(candidateDraft.applyRecoveryActorUpdate[path]) === JSON.stringify(value)
    ) &&
    JSON.stringify(liveDraft.applySpellRarityAttestations) ===
      JSON.stringify(candidateDraft.applySpellRarityAttestations);
  if (!preservesRecovery) {
    throw new WayfinderRecoveryDraftConflictError();
  }
}

function semanticDraftFingerprint(draft: DraftState): string {
  const semanticDraft = buildDraftPatch(draft);
  semanticDraft.applyAttemptStepIds = [];
  semanticDraft.applyCompletedStepIds = [];
  semanticDraft.applyRecoveryActorUpdate = {};
  semanticDraft.applySpellRarityAttestations = [];
  if (semanticDraft.acquisition) {
    semanticDraft.acquisition = {
      ...semanticDraft.acquisition,
      classGrantReconciliations: [],
      currencyConvergenceWitness: null,
    };
  }
  semanticDraft.updatedAt = null;
  return JSON.stringify(semanticDraft);
}

function preservesClassGrantReconciliations(liveDraft: DraftState, candidateDraft: DraftState): boolean {
  const liveReconciliations = liveDraft.acquisition?.classGrantReconciliations ?? [];
  const candidateReconciliations = candidateDraft.acquisition?.classGrantReconciliations ?? [];
  if (JSON.stringify(liveReconciliations) === JSON.stringify(candidateReconciliations)) return true;
  if (!liveDraft.acquisition || !candidateDraft.acquisition) return false;
  if (
    candidateReconciliations.length < liveReconciliations.length ||
    JSON.stringify(candidateReconciliations.slice(0, liveReconciliations.length)) !==
      JSON.stringify(liveReconciliations)
  ) {
    return false;
  }
  try {
    const enriched = recordClassGrantReconciliations(liveDraft.acquisition, candidateReconciliations);
    return JSON.stringify(enriched.classGrantReconciliations) === JSON.stringify(candidateReconciliations);
  } catch {
    return false;
  }
}

function preservesAcquisitionCurrencyConvergenceWitness(liveDraft: DraftState, candidateDraft: DraftState): boolean {
  const liveWitness = liveDraft.acquisition?.currencyConvergenceWitness ?? null;
  const candidateWitness = candidateDraft.acquisition?.currencyConvergenceWitness ?? null;
  if (liveWitness) return JSON.stringify(liveWitness) === JSON.stringify(candidateWitness);
  if (!candidateWitness) return true;
  if (!liveDraft.acquisition || !candidateDraft.acquisition) return false;
  const normalized = normalizeAcquisitionCurrencyConvergenceWitness(candidateWitness);
  if (!normalized) return false;
  try {
    const enriched = recordAcquisitionCurrencyConvergenceWitness(liveDraft.acquisition, normalized);
    return JSON.stringify(enriched.currencyConvergenceWitness) === JSON.stringify(candidateWitness);
  } catch {
    return false;
  }
}

function mergeCompletedStepIds(existingStepIds: string[], nextStepIds: string[]): string[] {
  return Array.from(
    new Set([
      ...existingStepIds.filter((stepId) => typeof stepId === "string" && stepId.length > 0),
      ...nextStepIds.filter((stepId) => typeof stepId === "string" && stepId.length > 0),
    ])
  );
}

export function buildSaveDraftUpdate(draft: DraftState): Record<string, unknown> {
  const patch = buildDraftPatch(draft);
  if (Object.keys(patch.applyRecoveryActorUpdate).length > 0) {
    patch.applyRecoveryActorUpdate = {
      schemaVersion: 1,
      entries: Object.entries(patch.applyRecoveryActorUpdate).map(([path, value]) => ({ path, value })),
    };
  }
  return {
    [DRAFT_FLAG]: patch,
  };
}

export function createClearedDraftResult(currentLevel: number): {
  nextDraft: DraftState;
  actorUpdate: Record<string, unknown>;
} {
  return {
    nextDraft: createEmptyDraft(currentLevel),
    actorUpdate: {
      [DRAFT_FLAG]: null,
    },
  };
}

export interface ClearDraftLifecycleArgs {
  currentLevel: number;
  draft: DraftState;
  confirmClear: (message: string) => boolean | Promise<boolean>;
  clearPersistedDraft: () => Promise<void>;
}

export type ClearDraftLifecycleResult =
  | { kind: "cancelled" }
  | { kind: "cleared"; nextDraft: DraftState; discardedDecisionCount: number };

export async function clearDraftLifecycle(args: ClearDraftLifecycleArgs): Promise<ClearDraftLifecycleResult> {
  const discardedDecisionCount = countDraftLosses(args.draft, args.currentLevel);
  const confirmed = await args.confirmClear(buildClearDraftConfirmationMessage(discardedDecisionCount));
  if (!confirmed) {
    return { kind: "cancelled" };
  }

  await args.clearPersistedDraft();
  return {
    kind: "cleared",
    nextDraft: createEmptyDraft(args.currentLevel),
    discardedDecisionCount,
  };
}

export function countDraftLosses(draft: DraftState, currentLevel: number): number {
  let count = draft.targetLevel !== currentLevel ? 1 : 0;
  count += Object.keys(draft.selections).length;
  count += Object.values(draft.manual).filter(Boolean).length;
  count += Object.keys(draft.skillIncreases).length;
  count += Object.keys(draft.branchSelections).length;
  count += Object.keys(draft.classArchetypeChoices).length;
  count += Object.keys(draft.singletonChoices).length;
  count += Object.keys(draft.classChoices).length;
  count += Object.values(draft.languageChoices).reduce((total, values) => total + values.length, 0);
  count += Object.values(draft.spellChoices).reduce((total, values) => total + values.length, 0);
  count += Object.keys(draft.spellRarityAttestations).length;
  for (const training of Object.values(draft.skillTrainings)) {
    count += Object.keys(training.ruleChoices).length;
    count += training.additional.length;
    count += Object.keys(training.loreChoices).length;
  }

  const ancestry = draft.boosts.ancestry;
  count += ancestry.modeTouched ? 1 : 0;
  count += Object.values(ancestry.selectedBoosts).filter((value) => value !== null).length;
  count += ancestry.alternateBoosts.length;
  count += ancestry.voluntary.touched ? 1 : 0;
  count += ancestry.voluntary.flaws.length;
  count += ancestry.voluntary.boost ? 1 : 0;
  count += Object.values(draft.boosts.background.selectedBoosts).filter((value) => value !== null).length;
  count += draft.boosts.class.keyAbility ? 1 : 0;
  count += Object.values(draft.boosts.levels).reduce((total, values) => total + values.length, 0);
  return count;
}

export function buildClearDraftConfirmationMessage(discardedDecisionCount: number): string {
  if (discardedDecisionCount === 0) {
    return "Clear this draft? There is nothing in it yet.";
  }

  const noun = discardedDecisionCount === 1 ? "choice" : "choices";
  return `Throw away ${discardedDecisionCount} ${noun} you have made? You cannot get them back.`;
}

export function buildApplyConfirmationMessage(
  actorName: string,
  stepCount: number,
  reviewLines: readonly string[] = []
): string {
  const heading = `Write ${stepCount} step${stepCount === 1 ? "" : "s"} to ${actorName}?`;
  return reviewLines.length > 0 ? `${heading}\n\n${reviewLines.join("\n")}` : heading;
}

function buildRecoveryFinalizationConfirmationMessage(actorName: string, reviewLines: readonly string[] = []): string {
  const heading = `Finish recording the interrupted apply for ${actorName}? No steps are left to redo.`;
  return reviewLines.length > 0 ? `${heading}\n\n${reviewLines.join("\n")}` : heading;
}

function defaultNow(): string {
  return new Date().toISOString();
}
