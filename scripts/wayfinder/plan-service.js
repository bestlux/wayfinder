import { buildProgressionPlan, sortPendingSteps } from "../progression.js";
import { dedupeChoiceRuleSteps } from "./domain/choice-rule-ownership.js";
import { evaluateWayfinderStep as evaluateDomainStep, getWayfinderStepStatus as getDomainStepStatus, isWayfinderStepComplete as isDomainStepComplete, } from "./domain/step-evaluation.js";
import { createStartingEquipmentStep, getStepModeLabel } from "./domain/step-types.js";
export function importedHistorySuppressesEquipment(snapshot, draft) {
    return (snapshot.hasImportedExistingCharacterHistory === true &&
        draft.acquisition === null &&
        !draft.acquisitionCorrupt &&
        draft.equipmentPolicyRequests.length === 0);
}
export async function buildWayfinderPlan(snapshot, draft, deps) {
    const plan = buildProgressionPlan(snapshot, draft.targetLevel);
    const [classFeatSteps, classSkillFeatSteps, trainingSteps, grantChoiceSteps, flagChoiceSteps, singletonChoiceSteps, languageChoiceSteps, classArchetypeSteps, branchSteps, grantedItemSteps, classChoiceSteps, spellChoiceSteps,] = await Promise.all([
        deps.buildClassFeatSteps(snapshot, draft, plan.targetLevel),
        deps.buildClassSkillFeatSteps(snapshot, draft, plan.targetLevel),
        deps.buildClassTrainingSteps(snapshot, draft, plan.targetLevel),
        deps.buildGrantChoiceSteps(snapshot, draft, plan.targetLevel),
        deps.buildFlagChoiceSteps(snapshot, draft, plan.targetLevel),
        deps.buildSingletonChoiceSteps(snapshot, draft, plan.targetLevel),
        deps.buildLanguageChoiceSteps(snapshot, draft, plan.targetLevel),
        deps.buildClassArchetypeSteps(snapshot, draft, plan.targetLevel),
        deps.buildClassBranchSteps(snapshot, draft, plan.targetLevel),
        deps.buildClassGrantedItemSteps(snapshot, draft, plan.targetLevel),
        deps.buildClassChoiceSteps(snapshot, draft, plan.targetLevel),
        deps.buildSpellChoiceSteps(snapshot, draft, plan.targetLevel),
    ]);
    const progressionSteps = classSkillFeatSteps.length > 0 ? plan.steps.filter((step) => step.slotKind !== "skill-feat") : plan.steps;
    const registeredSteps = dedupeChoiceRuleSteps([
        ...progressionSteps,
        ...classFeatSteps,
        ...classSkillFeatSteps,
        ...grantedItemSteps,
        ...trainingSteps,
        ...grantChoiceSteps,
        ...flagChoiceSteps,
        ...singletonChoiceSteps,
        ...languageChoiceSteps,
        ...classArchetypeSteps,
        ...branchSteps,
        ...classChoiceSteps,
        ...spellChoiceSteps,
    ]);
    const equipmentSlotId = `starting-equipment-level-${plan.targetLevel}`;
    const targetLevelSteps = !importedHistorySuppressesEquipment(snapshot, draft) &&
        !snapshot.hasValidCompletedAcquisitionManifest &&
        !snapshot.fulfilledStepIds.includes(equipmentSlotId)
        ? [...registeredSteps, createStartingEquipmentStep(plan.targetLevel)]
        : registeredSteps;
    return {
        ...plan,
        steps: sortPendingSteps(targetLevelSteps),
    };
}
export async function resolveActiveStep(steps, activeStepId, isStepComplete) {
    if (steps.length === 0) {
        return { activeStep: null, activeStepId: null };
    }
    const explicit = steps.find((step) => step.id === activeStepId);
    if (explicit) {
        return { activeStep: explicit, activeStepId: explicit.id };
    }
    let nextIncomplete = null;
    for (const step of steps) {
        if (!(await isStepComplete(step))) {
            nextIncomplete = step;
            break;
        }
    }
    nextIncomplete ??= steps[0];
    return { activeStep: nextIncomplete, activeStepId: nextIncomplete.id };
}
export async function isWayfinderStepComplete(step, draft, effectiveBuildState, skillProgression) {
    return isDomainStepComplete(step, draft, effectiveBuildState, skillProgression);
}
export async function getWayfinderStepStatus(step, draft, recentlyInvalidatedStepIds, effectiveBuildState, skillProgression) {
    return getDomainStepStatus(step, draft, recentlyInvalidatedStepIds, effectiveBuildState, skillProgression);
}
export async function evaluateWayfinderStep(step, draft, recentlyInvalidatedStepIds, effectiveBuildState, skillProgression) {
    return evaluateDomainStep(step, draft, recentlyInvalidatedStepIds, effectiveBuildState, skillProgression);
}
export function modeLabel(kind) {
    return getStepModeLabel(kind);
}
//# sourceMappingURL=plan-service.js.map