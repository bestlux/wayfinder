import { assertCanUseWayfinder } from "../../permissions.js";
import { enqueueActorOperation } from "../../shared/actor-operation-queue.js";
import { hasApplyRecoveryState } from "./draft-lifecycle-service.js";
import { PersistedDraftWriteGuard, readPersistedDraftSnapshot, WayfinderDraftWriteConflictError, } from "./draft-write-guard.js";
/** Runs under the app's command barrier. Never hold the actor queue while the dialog is open. */
export async function reviewDraftConflict(review) {
    const { actor, persistence } = review;
    if (!persistence.conflicted)
        return false;
    assertCanUseWayfinder(actor);
    const level = review.currentLevel();
    const saved = readPersistedDraftSnapshot(actor, level);
    const reviewedSaved = new PersistedDraftWriteGuard(saved);
    const local = review.localDraft();
    const reviewedLocal = new PersistedDraftWriteGuard(local);
    const revision = persistence.state.revision;
    if (!(await review.confirm(local, saved)))
        return false;
    return enqueueActorOperation(actor, async () => {
        assertCanUseWayfinder(actor);
        if (!persistence.conflicted || persistence.state.revision !== revision || level !== review.currentLevel()) {
            throw new WayfinderDraftWriteConflictError();
        }
        reviewedLocal.assertCurrent(review.localDraft());
        const current = readPersistedDraftSnapshot(actor, level);
        reviewedSaved.assertCurrent(current);
        // Keep the re-read and adoption synchronous. A cleared draft must keep a null write baseline.
        review.adopt(current, level);
        return true;
    });
}
export function describeDraftConflict(local, saved, translate) {
    function summary(draft) {
        if (!draft)
            return translate("wayfinder-pf2e.App.DraftConflictEmpty");
        const identity = Object.values(draft.selections)
            .filter((choice) => ["ancestry", "background", "class"].includes(choice.itemType))
            .map((choice) => choice.name)
            .join(" · ");
        const counts = translate("wayfinder-pf2e.App.DraftConflictSummary", {
            level: draft.targetLevel,
            spells: Object.values(draft.spellChoices).flat().length,
            gear: draft.acquisition?.lines.length ?? 0,
        });
        const recovery = hasApplyRecoveryState(draft) ? translate("wayfinder-pf2e.App.DraftConflictRecovery") : "";
        return [identity, counts, recovery].filter(Boolean).join("\n");
    }
    // Same-level drafts can have identical totals while containing different choices.
    const changed = [];
    function compare(label, ...fields) {
        if (saved && fields.some((field) => JSON.stringify(local[field]) !== JSON.stringify(saved[field]))) {
            changed.push(translate(label));
        }
    }
    compare("wayfinder-pf2e.App.DraftConflictChoices", "selections", "branchSelections", "singletonChoices", "classArchetypeChoices", "classChoices", "languageChoices", "manual");
    compare("wayfinder-pf2e.App.DraftConflictBoosts", "boosts");
    compare("wayfinder-pf2e.App.DraftConflictSkills", "skillTrainings", "skillIncreases");
    compare("wayfinder-pf2e.App.DraftConflictSpells", "spellChoices", "spellRarityAttestations");
    compare("wayfinder-pf2e.App.DraftConflictGear", "acquisition", "acquisitionCorrupt", "equipmentPolicyRequests");
    return [
        translate("wayfinder-pf2e.App.DraftConflictLocal"),
        summary(local),
        "",
        translate("wayfinder-pf2e.App.DraftConflictSaved"),
        summary(saved),
        "",
        ...(changed.length
            ? [translate("wayfinder-pf2e.App.DraftConflictChanges", { areas: changed.join(" · ") }), ""]
            : []),
        translate("wayfinder-pf2e.App.DraftConflictWarning"),
    ].join("\n");
}
//# sourceMappingURL=draft-conflict-service.js.map