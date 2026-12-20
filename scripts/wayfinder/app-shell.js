var _a;
import { inspectActor } from "../actor-inspector.js";
import { applyDraftToActor, DraftApplyPhaseError, finalizeRecoveredDraftOnActor } from "../actor-updater.js";
import { getEffectiveBuildState, getEffectiveSingletonDocument, listActorItems } from "../build-state.js";
import { MODULE_ID, MODULE_TITLE, STATE_FLAG } from "../constants.js";
import { createEmptyDraft, normalizeDraft, normalizeState } from "../draft-service.js";
import { FeedbackSupportApp } from "../feedback-support-app.js";
import { fetchSelectionDocument, getPackSourceGeneration } from "../pack/access.js";
import { getOptionQueryForStep, getOptionsForStep, resolveSelection } from "../pack/options.js";
import { getPickerInfoState } from "../pack/picker-state.js";
import { assertCanUseWayfinder, canUseWayfinder, WayfinderActorAuthorityError } from "../permissions.js";
import { getEquipmentPolicyJudgmentStoreSetting, getEquipmentWorldPolicySetting, getExtraPackSetting, getSpellRarityCeilingSetting, } from "../settings.js";
import { enqueueActorOperation } from "../shared/actor-operation-queue.js";
import { cloneData } from "../shared/cloning.js";
import { extractDocumentSlug } from "../shared/slug.js";
import { sourceIdOf } from "../shared/source-id.js";
import { findSpellcastingEntryForChoice } from "../shared/spellcasting.js";
import { summonerSpellcastingCompatibilityIssues, withSummonerSpellcastingCompatibilityReadiness, } from "../shared/summoner-spellcasting-compatibility.js";
import { bindWayfinderInteractions, isDraftMutationAction, isPendingChoice, parseWayfinderAction, scrollActiveStepIntoView, showPendingAction, } from "./actions.js";
import { localizeAcquisitionMessage, } from "./application/acquisition-localization.js";
import { acquisitionSmokeApplyFailureHandledFor, acquisitionSmokeApplyFailureRenderedFor, acquisitionSmokeCheckpointHookFor, } from "./application/acquisition-smoke-driver.js";
import { openActorInventorySheet, } from "./application/actor-inventory-navigation-service.js";
import { actorRenderFoundationCache, buildActorRenderFoundationLanguageSettings, resolveActorPlanRevision, } from "./application/actor-render-foundation-service.js";
import { assertApplyCandidateCurrent, persistApplyCandidateIfCurrent, WayfinderApplyDriftError, } from "./application/apply-candidate-service.js";
import { buildSelectionPane } from "./application/build-selection-pane-service.js";
import { buildSkillPane, compileSkillPaneProgression } from "./application/build-skill-pane-service.js";
import { createCharacterProjection, } from "./application/character-projection.js";
import { prepareCurrentClassGrantPlan } from "./application/class-grant-projection-service.js";
import { synchronizeDependentSkillTrainingChoices } from "./application/dependent-skill-training-synchronization-service.js";
import { isDraftTargetLocked, requestDraftTargetLevel, setManualStepComplete, setTrainingLoreSelection, setTrainingRuleSelection, syncLanguageChoiceSelections, toggleAncestryMode, toggleBoostChoice, toggleSkillIncreaseSelection, toggleTrainingSkillSelection, toggleVoluntaryChoice, toggleVoluntaryEnabled, toggleVoluntaryLegacy, } from "./application/draft-adjustment-service.js";
import { describeDraftConflict, reviewDraftConflict } from "./application/draft-conflict-service.js";
import { applyDraftLifecycle, buildApplyAttemptDraft, clearDraftLifecycle, hasApplyRecoveryState, } from "./application/draft-lifecycle-service.js";
import { DraftPersistenceCoordinator } from "./application/draft-persistence-service.js";
import { assertDraftSideEffectAllowed, assertFailedApplyRecoveryCandidateCurrent, capturePersistedDraftPrecondition, clearDraftWithWriteGuard, PersistedDraftWriteGuard, readPersistedDraftSnapshot, saveDraftWithWriteGuard, updateActorWithPersistedDraftPrecondition, WayfinderDraftWriteConflictError, } from "./application/draft-write-guard.js";
import { equipmentLineFocusId, restoreEquipmentFocusAfterRender, STARTING_EQUIPMENT_REVIEW_FOCUS_ID, STARTING_EQUIPMENT_STATUS_FOCUS_ID, startingEquipmentFocusCandidates, } from "./application/equipment-accessibility.js";
import { ConfiguredItemHandoffRequiredError, commitTitanMaulerLineSynchronization, EquipmentQuickAddChangedError, getFoundryEquipmentAcquisitionRuntime, } from "./application/equipment-acquisition-runtime-service.js";
import { createEquipmentAcquisitionExecutionSession } from "./application/equipment-acquisition-session-service.js";
import { updateEquipmentCart } from "./application/equipment-cart-update.js";
import { updateEquipmentFilterBar } from "./application/equipment-filter-bar.js";
import { profileEquipmentStage } from "./application/equipment-performance-profiler.js";
import { assertEquipmentApplyAuthority, requiresEquipmentStartConfirmation, } from "./application/equipment-policy-service.js";
import { parseMaterializedEquipmentQuantity } from "./application/equipment-quantity-entry.js";
import { canCommitEquipmentQuickAdd } from "./application/equipment-quick-add.js";
import { createEquipmentSearchScheduler, scheduleEquipmentSearchInput, } from "./application/equipment-search-input-service.js";
import { EquipmentStableCatalogueHost } from "./application/equipment-stable-catalogue-host.js";
import { clearEquipmentResultSkeletonBand, coverEquipmentResultViewport, } from "./application/equipment-virtual-list-dom.js";
import { buildExistingCharacterHistory } from "./application/existing-character-history-service.js";
import { hasExecutableAcquisition, persistExistingCharacterImport, } from "./application/existing-character-import-service.js";
import { decideExternalDraftRefresh } from "./application/external-draft-refresh-service.js";
import { createWayfinderApplyConfirmationFocusHandoff, markWayfinderKeyboardFocus, } from "./application/foundry-keyboard-focus-service.js";
import { synchronizeNativeClassGrantAuthority } from "./application/native-class-grant-synchronization-service.js";
import { buildContextNote, buildOptionContext, resolveSelectionClassHasSpellcasting, resolveSelectionSlug, resolveSelectionTraits, } from "./application/option-context-service.js";
import { closePickerMenu, markPickerPreview, showPickerPreview } from "./application/picker-preview.js";
import { derivePickerRenderSession } from "./application/picker-render-session.js";
import { PickerResultListHost } from "./application/picker-result-list.js";
import { PickerSearchScheduler } from "./application/picker-search-scheduler.js";
import { PickerTraitSearch } from "./application/picker-trait-search.js";
import { emptyRailLevelDisclosureState, setRailLevelExpansionOverride, } from "./application/rail-level-disclosure-state.js";
import { bindRemainingDecisions } from "./application/remaining-decisions.js";
import { chooseSelectionOption, selectClassArchetypeValue, selectClassChoiceValue, selectSingletonChoiceValue, setSpellChoiceSelection, toggleLanguageChoiceValue, } from "./application/selection-command-service.js";
import { createSelectionInvalidationService } from "./application/selection-invalidation-service.js";
import { isSelectionMaterializedOnActor } from "./application/selection-materialization-service.js";
import { SemanticCommandQueue } from "./application/semantic-command-queue.js";
import { StartingEquipmentCommandBlockedError } from "./application/starting-equipment-command-error.js";
import { executeStartingEquipmentCommand, } from "./application/starting-equipment-command-service.js";
import { StartingEquipmentErrorFocusCoordinator } from "./application/starting-equipment-error-focus-service.js";
import { localizeStartingEquipmentError, reportUnexpectedStartingEquipmentError, } from "./application/starting-equipment-failure.js";
import { advanceStartingEquipmentRenderSession, canDeriveStartingEquipmentRender, canUseStartingEquipmentCommandPartial, commitStartingEquipmentRenderSession, createStartingEquipmentRenderSession, EQUIPMENT_CART_PART, EQUIPMENT_CATALOGUE_PART, EQUIPMENT_DETAIL_PART, EQUIPMENT_POLICY_PART, EQUIPMENT_STATUS_PART, startingEquipmentCartIntent, startingEquipmentPartialIntent, startingEquipmentPartsForIntent, startingEquipmentRenderIdentity, } from "./application/starting-equipment-render-session.js";
import { getStartingEquipmentUiAdapter } from "./application/starting-equipment-ui-adapter.js";
import { StepNavigation } from "./application/step-navigation.js";
import { buildDraftSaveView, buildWayfinderContext, } from "./application/wayfinder-context-service.js";
import { buildWayfinderAppPlan } from "./application/wayfinder-plan-builder-service.js";
import { ensureWayfinderTemplatesLoaded } from "./application/wayfinder-template-service.js";
import { findCurrencyCartAggregationTargets } from "./domain/acquisition-aggregation.js";
import { acquisitionPolicyMaterialMatches, recordAcquisitionCurrencyConvergenceWitness, recordClassGrantReconciliations, } from "./domain/acquisition-draft.js";
import { manifestsDescribeSameOutcome } from "./domain/completed-acquisition-manifest.js";
import { physicalGrantCoverageIssues, physicalGrantCoverageWarning, withPhysicalGrantCoverageReadiness, } from "./domain/physical-grant-coverage.js";
import { evaluateWayfinderDraftReadiness, isTrainingStepCompleteFromDraft, WayfinderDraftNotReadyError, } from "./domain/step-evaluation.js";
import { DraftControls } from "./draft-controls.js";
import { hasDuplicateDraftSelection } from "./draft-decisions.js";
import { buildAcquisitionReceiptViewModel } from "./panes/acquisition-receipt.js";
import { buildBoostPane } from "./panes/boost-pane.js";
import { toggleFeatTraitFilter } from "./panes/feat-trait-filters.js";
import { buildPreview, matchesSearch } from "./panes/pick-pane.js";
import { activePickerFilterCount, emptyPickerFilterState, normalizePickerFilterState, togglePickerFilterValue, } from "./panes/picker-filters.js";
import { buildStartingEquipmentPane, startingEquipmentCatalogueRowSource } from "./panes/starting-equipment-pane.js";
import { evaluateWayfinderStep, resolveActiveStep } from "./plan-service.js";
import { isWizardArcaneSchoolSlotId } from "./slot-ids.js";
import { canGrantRestrictedSpellRarityAccess, withRestrictedSpellRarityAccess, } from "./spell-choice/rarity-access.js";
import { buildAppliedSpellRarityAttestations, buildSpellRarityAttestationReviewLines, createSpellRarityAttestation, evaluateSpellRarityAttestation, frozenSpellRarityAttestationForStep, listSpellRarityAttestationProblems, listSpellRarityRecoveryProblems, } from "./spell-choice/rarity-attestation.js";
import { buildHistoricalSpellChoicePlanningNote } from "./spell-choice-service.js";
import { clampStartingEquipmentResultWindow, commitStartingEquipmentResultWindow, createStartingEquipmentResultWindowLoadState, recoverStartingEquipmentResultWindowAfterFailure, requestStartingEquipmentResultWindow, STARTING_EQUIPMENT_RESULT_WINDOW, sameStartingEquipmentResultWindow, startingEquipmentPrefixHeight, } from "./starting-equipment-result-window.js";
const PICKER_COUNT_PART = "picker-count";
const PICKER_RESULTS_PART = "picker-results";
const PICKER_SEARCH_PARTS = [PICKER_COUNT_PART, PICKER_RESULTS_PART];
const PICKER_SEARCH_DELAY_MS = 24;
export class WayfinderApp extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
    static #openApps = new Set();
    static DEFAULT_OPTIONS = {
        id: MODULE_ID,
        tag: "section",
        classes: ["wayfinder-app"],
        position: {
            width: 1240,
            height: 820,
        },
        window: {
            icon: "fa-solid fa-compass",
            title: "wayfinder-pf2e.App.Title",
            contentClasses: ["standard-form"],
            resizable: true,
        },
    };
    static PARTS = {
        main: {
            template: `modules/${MODULE_ID}/templates/wayfinder-app.hbs`,
            root: true,
        },
    };
    actor;
    #draft = null;
    #activeStepId = null;
    #navigation = new StepNavigation({
        activeStepId: () => this.#activeStepId,
        buildPlan: async () => (await this.#editingRevision()).plan,
        activate: (stepId) => {
            this.#activeStepId = stepId;
        },
    });
    #searchByStepId = new Map();
    #pickerFiltersByStepId = new Map();
    #pickerTraitSearch = new PickerTraitSearch();
    #pickerList = new PickerResultListHost();
    #openPickerFilterMenu = null;
    #previewValueByStepId = new Map();
    #scrollById = new Map();
    #pendingSearchFocus = null;
    #pendingStepFocusId = null;
    #pendingActiveStepVisibility = false;
    #pendingControlFocusId = null;
    #pendingEquipmentFocusIds = null;
    #equipmentSearchByStepId = new Map();
    #equipmentFiltersByStepId = new Map();
    #equipmentFilterPanelByStepId = new Map();
    #equipmentSourceSearchByStepId = new Map();
    #equipmentTraitSearchByStepId = new Map();
    #equipmentPreviewByStepId = new Map();
    #equipmentResultWindowStateByStepId = new Map();
    #equipmentCriteriaRevisionByStepId = new Map();
    #equipmentResultMeasurementsByStepId = new Map();
    #equipmentStableCatalogue = new EquipmentStableCatalogueHost({
        onQuickAdd: (event) => void this.#onActionClick(event),
        onPreview: (row, button, stepId) => {
            // Focus the durable control before the async preview. The eventual render must
            // not steal focus back from a player who has moved to a different control.
            this.#pendingEquipmentFocusIds = null;
            if (button.ownerDocument.activeElement !== button)
                button.focus({ preventScroll: true });
            this.#rememberInteractiveState();
            const root = this.element;
            const renderedPreviewSourceUuid = root instanceof HTMLElement
                ? root.querySelector("[data-equipment-preview]")?.dataset.equipmentPreview
                : undefined;
            if (this.#equipmentPreviewByStepId.get(stepId) === row.sourceUuid &&
                renderedPreviewSourceUuid === row.sourceUuid) {
                return;
            }
            this.#equipmentPreviewByStepId.set(stepId, row.sourceUuid);
            this.#renderStartingEquipmentPartial(stepId, "preview");
        },
    });
    #pendingEquipmentWindowEdgeFocus = null;
    #pendingEquipmentListFocusStepId = null;
    #equipmentWindowAnnouncementPending = false;
    #pendingEquipmentSourceSearchFocus = null;
    #equipmentScheduledRenderIntent = "search";
    #cachedRenderPlan = null;
    #recentlyInvalidatedStepIds = new Set();
    #railLevelDisclosureState = emptyRailLevelDisclosureState();
    #statusNote = null;
    #statusErrorMessage = null;
    #startingEquipmentErrorFocus = new StartingEquipmentErrorFocusCoordinator();
    #draftPersistence;
    #draftWriteGuard;
    #draftControls = new DraftControls();
    #semanticCommands = new SemanticCommandQueue();
    #closePromise = null;
    #lastDraftSavePhase = "idle";
    #pickerRenderSession = null;
    #equipmentRenderSession = null;
    #pendingEquipmentCartStepId = null;
    #equipmentProjectionSignalByViewRevision = new Map();
    #pickerSearchScheduler = new PickerSearchScheduler({
        delayMs: PICKER_SEARCH_DELAY_MS,
        render: (request) => this.#renderPickerSearch(request),
        onError: (error) => {
            console.error("PF2E Wayfinder picker search render failed", error);
            ui.notifications.error("Wayfinder could not update these search results. Reopen the window and try again.");
        },
    });
    #equipmentSearchScheduler = createEquipmentSearchScheduler({
        render: (request, context) => this.#renderStartingEquipmentSearch(request, context.signal),
        onError: (error, request) => {
            console.error("PF2E Wayfinder equipment search render failed", error);
            ui.notifications.error(localizeAcquisition("wayfinder-pf2e.StartingEquipment.Errors.Search"));
            this.#recoverEquipmentResultWindowAfterFailure(request.stepId);
        },
    });
    static open(actor) {
        if (!canUseWayfinder(actor)) {
            ui.notifications.warn(game.i18n.localize("wayfinder-pf2e.Notifications.OwnerOnly"));
            return;
        }
        const existing = Object.values(actor.apps).find((app) => app instanceof _a);
        if (existing) {
            existing.render(true);
            return;
        }
        new _a({ actor }).render(true);
    }
    static rerenderOpenApps() {
        for (const app of this.#openApps) {
            app.render(false);
        }
    }
    static refreshDraftFromActorUpdate(actor) {
        for (const app of this.#openApps) {
            if (app.actor.id === actor.id) {
                app.#queueExternalDraftRefresh();
            }
        }
    }
    constructor(options) {
        super({
            uniqueId: `${MODULE_ID}-${options.actor.id}`,
        });
        this.actor = options.actor;
        const initialLevel = inspectActor(this.actor).level;
        this.#draftWriteGuard = new PersistedDraftWriteGuard(readPersistedDraftSnapshot(this.actor, initialLevel));
        this.#draftPersistence = new DraftPersistenceCoordinator({
            saveDraft: (draft) => enqueueActorOperation(this.actor, async () => {
                const currentLevel = inspectActor(this.actor).level;
                await saveDraftWithWriteGuard(this.actor, draft, currentLevel, this.#draftWriteGuard);
            }),
            onStateChange: (state) => this.#onDraftSaveStateChange(state),
        });
        this.actor.apps[this.id] = this;
    }
    get id() {
        return `${MODULE_ID}-${this.actor.id}`;
    }
    get title() {
        return `${MODULE_TITLE}: ${this.actor.name}`;
    }
    _configureRenderOptions(options) {
        options.wayfinderDraftRevision = this.#draftControls.revision;
        if (!isPickerSearchRender(options)) {
            options.wayfinderPickerSourceRevision = this.#pickerSearchScheduler.invalidateSource();
            options.wayfinderPickerViewRevision = this.#pickerSearchScheduler.viewRevision;
        }
        if (!startingEquipmentRenderRequest(options)) {
            this.#cancelEquipmentResultWindowRequests(undefined, options.wayfinderEquipmentRecoveryFocusStepId, true, options.wayfinderEquipmentRecoveryEdgeFocus);
            options.wayfinderEquipmentSourceRevision = this.#equipmentSearchScheduler.invalidateSource();
            options.wayfinderEquipmentViewRevision = this.#equipmentSearchScheduler.viewRevision;
        }
        super._configureRenderOptions(options);
    }
    _configureRenderParts(options) {
        const parts = super._configureRenderParts(options);
        if (isPickerSearchRender(options)) {
            const isSpellChoice = this.#pickerRenderSession?.session.basePane.kind === "spell-choice";
            parts[PICKER_COUNT_PART] = {
                template: `modules/${MODULE_ID}/templates/wayfinder/picker-result-count.hbs`,
            };
            parts[PICKER_RESULTS_PART] = {
                template: `modules/${MODULE_ID}/templates/wayfinder/${isSpellChoice ? "spell-choice-results" : "pick-results"}.hbs`,
            };
            return parts;
        }
        const equipmentRequest = startingEquipmentRenderRequest(options);
        if (!equipmentRequest)
            return parts;
        const templates = {
            [EQUIPMENT_POLICY_PART]: "starting-equipment-policy",
            [EQUIPMENT_CATALOGUE_PART]: "starting-equipment-catalogue",
            [EQUIPMENT_DETAIL_PART]: "starting-equipment-detail",
            [EQUIPMENT_CART_PART]: "starting-equipment-cart",
            [EQUIPMENT_STATUS_PART]: "starting-equipment-status",
        };
        for (const part of startingEquipmentPartsForIntent(equipmentRequest.intent)) {
            parts[part] = { template: `modules/${MODULE_ID}/templates/wayfinder/${templates[part]}.hbs` };
        }
        return parts;
    }
    _canRender(options) {
        if (super._canRender(options) === false) {
            return false;
        }
        const request = pickerSearchRequest(options);
        if (request && !this.#canCommitPickerSearch(request)) {
            return false;
        }
        const equipmentRequest = startingEquipmentRenderRequest(options);
        if (equipmentRequest && !this.#canCommitStartingEquipmentRender(equipmentRequest)) {
            return false;
        }
    }
    async _prepareContext(options = {}) {
        await ensureWayfinderTemplatesLoaded();
        const pickerRequest = pickerSearchRequest(options);
        if (pickerRequest) {
            const session = this.#pickerRenderSession?.session;
            if (!session || !this.#canCommitPickerSearch(pickerRequest)) {
                options.wayfinderSkippedReplacement = true;
                return {
                    wayfinderRenderScope: "picker-search",
                    activePane: null,
                    pickerRequest,
                };
            }
            return {
                wayfinderRenderScope: "picker-search",
                activePane: derivePickerRenderSession(session, {
                    search: pickerRequest.query,
                    filterState: this.#pickerFiltersByStepId.get(pickerRequest.stepId),
                    openFilterKind: this.#openPickerFilterMenu?.stepId === pickerRequest.stepId ? this.#openPickerFilterMenu.filterKind : null,
                }),
                pickerRequest,
            };
        }
        const equipmentRequest = startingEquipmentRenderRequest(options);
        if (equipmentRequest) {
            const session = this.#equipmentRenderSession;
            const draft = this.#requireDraft();
            const identity = startingEquipmentRenderIdentity(draft, equipmentRequest.stepId, equipmentRequest.sourceRevision);
            if (!session ||
                !this.#canCommitStartingEquipmentRender(equipmentRequest) ||
                !canDeriveStartingEquipmentRender(session, identity, equipmentRequest)) {
                options.wayfinderSkippedReplacement = true;
                return {
                    wayfinderRenderScope: "equipment",
                    activePane: null,
                    statusNote: this.#statusNote,
                    statusNoteIsError: this.#statusNote !== null && this.#statusNote === this.#statusErrorMessage,
                    equipmentRequest,
                    equipmentRenderSession: null,
                };
            }
            const catalogue = await this.#projectStartingEquipmentCatalogue(session.step, {
                offset: equipmentRequest.offset,
                limit: equipmentRequest.limit,
            }, this.#equipmentProjectionSignalByViewRevision.get(equipmentRequest.viewRevision));
            const authorityStore = getEquipmentPolicyJudgmentStoreSetting();
            const equipmentWorldPolicy = getEquipmentWorldPolicySetting();
            const pane = profileEquipmentStage("equipment-pane-assembly", () => buildStartingEquipmentPane(session.step, draft, session.evaluation, catalogue, localizeAcquisition, {
                worldPolicy: equipmentWorldPolicy,
                judgments: authorityStore.judgments,
                requestDecisions: authorityStore.requestDecisions,
                isGm: game.user?.isGM === true,
                currentUserId: String(game.user?.id ?? ""),
                startAuthorityNeedsConfirmation: requiresEquipmentStartConfirmation({
                    actor: this.actor,
                    acquisition: draft.acquisition,
                    worldPolicy: equipmentWorldPolicy,
                    judgments: authorityStore.judgments,
                }),
                locale: String(game.i18n.lang ?? ""),
            }), () => ({
                sourceIdentityCount: catalogue.recordSource.sourceUuids.length,
                matchedRecordCount: catalogue.matchedRecordCount,
            }));
            if (!this.#canCommitStartingEquipmentRender(equipmentRequest)) {
                options.wayfinderSkippedReplacement = true;
                return {
                    wayfinderRenderScope: "equipment",
                    activePane: null,
                    statusNote: this.#statusNote,
                    statusNoteIsError: this.#statusNote !== null && this.#statusNote === this.#statusErrorMessage,
                    equipmentRequest,
                    equipmentRenderSession: null,
                };
            }
            return {
                wayfinderRenderScope: "equipment",
                activePane: pane,
                statusNote: this.#statusNote,
                statusNoteIsError: this.#statusNote !== null && this.#statusNote === this.#statusErrorMessage,
                equipmentRequest,
                equipmentRenderSession: advanceStartingEquipmentRenderSession(session, equipmentRequest, pane),
            };
        }
        const snapshot = inspectActor(this.actor);
        const draft = this.#ensureDraft(snapshot.level);
        const state = normalizeState(this.actor.getFlag(MODULE_ID, "state"));
        const resolveFoundation = async () => {
            const revision = await this.#editingRevision(snapshot, draft);
            const foundation = await revision.resolveFoundation(async () => {
                const { plan, draft, recentlyInvalidatedStepIds, projection } = revision;
                const [effectiveBuildState, skillProgression] = await Promise.all([
                    projection.effectiveBuildState(),
                    projection.skillProgression(),
                ]);
                const nonEquipmentEvaluations = new Map(await Promise.all(plan.steps.flatMap((step) => step.kind === "starting-equipment"
                    ? []
                    : [
                        this.#evaluateStep(step, effectiveBuildState, draft, plan.steps, snapshot.skillRanks, skillProgression, recentlyInvalidatedStepIds, projection).then((evaluation) => [step.id, evaluation]),
                    ])));
                return { plan, projection, effectiveBuildState, skillProgression, nonEquipmentEvaluations };
            });
            // A completed render may have been overtaken by a queued edit or refreshed pack.
            const isCurrent = () => this.#draft === draft && revision.isCurrent(this.#editingInputs());
            return { ...foundation, isCurrent };
        };
        let foundation = await resolveFoundation();
        if (!foundation.isCurrent())
            return this._prepareContext(options);
        let { plan } = foundation;
        this.#cachedRenderPlan = plan;
        // Showing a conflict or reloading an explicitly reviewed draft must never trigger a save.
        const canReconcile = () => !options.wayfinderReloadedDraft &&
            !this.#draftPersistence.conflicted &&
            !this.#semanticCommands.busy &&
            this.#draft === draft;
        if (canReconcile() && !hasApplyRecoveryState(draft)) {
            const orphanedSpellChoices = this.#selectionInvalidationService(draft).invalidateOrphanedSpellChoicesForSteps(plan.steps);
            if (orphanedSpellChoices.length > 0) {
                this.#statusNote = "Wayfinder removed spell choices and player attestations from vanished steps.";
                this.#draftDidChange();
                foundation = await resolveFoundation();
                if (!foundation.isCurrent())
                    return this._prepareContext(options);
                plan = foundation.plan;
                this.#cachedRenderPlan = plan;
            }
        }
        if (canReconcile() && (await this.#synchronizeNativeClassGrantAuthority(plan.steps, foundation.isCurrent))) {
            this.#draftDidChange();
            foundation = await resolveFoundation();
            if (!foundation.isCurrent())
                return this._prepareContext(options);
            plan = foundation.plan;
            this.#cachedRenderPlan = plan;
        }
        const { effectiveBuildState } = foundation;
        const spellcastingReadiness = withPhysicalGrantCoverageReadiness(await evaluateWayfinderDraftReadiness(plan.steps, (step) => {
            if (step.kind === "starting-equipment") {
                return this.#evaluateStep(step, effectiveBuildState, draft, plan.steps, snapshot.skillRanks, foundation.skillProgression);
            }
            const cached = foundation.nonEquipmentEvaluations.get(step.id);
            return cached
                ? Promise.resolve(cached)
                : this.#evaluateStep(step, effectiveBuildState, draft, plan.steps, snapshot.skillRanks, foundation.skillProgression);
        }), draft, plan.steps);
        const readiness = withSummonerSpellcastingCompatibilityReadiness(spellcastingReadiness, listActorItems(this.actor), plan.steps);
        const evaluationsByStepId = new Map(plan.steps.map((step, index) => [step.id, readiness.evaluations[index]]));
        const activeStep = await this.#resolveActiveStep(plan.steps, evaluationsByStepId);
        const activeEvaluation = activeStep ? evaluationsByStepId.get(activeStep.id) : null;
        let pickerRenderSession = null;
        const activePane = activeStep && activeEvaluation
            ? await this.#buildActivePane(activeStep, activeEvaluation, effectiveBuildState, plan.steps, foundation.skillProgression, foundation.projection, (session) => {
                pickerRenderSession = session;
            })
            : null;
        const effectiveAncestry = effectiveBuildState.ancestry?.document ?? null;
        const effectiveHeritage = effectiveBuildState.heritage ?? null;
        const effectiveBackground = effectiveBuildState.background?.document ?? null;
        const effectiveClass = effectiveBuildState.class?.document ?? null;
        const effectiveDeity = effectiveBuildState.deity ?? null;
        const planningNote = buildHistoricalSpellChoicePlanningNote({
            currentLevel: snapshot.level,
            effectiveClassDocument: effectiveClass,
            extractSlug: extractDocumentSlug,
        });
        const actorItemsById = new Map(listActorItems(this.actor).flatMap((item) => (item.id ? [[item.id, item]] : [])));
        const acquisitionReceipt = state.completedAcquisitionManifest
            ? await buildAcquisitionReceiptViewModel(state.completedAcquisitionManifest, {
                resolveItemName: (_sourceUuid, actualItemId) => actorItemsById.get(actualItemId)?.name ?? null,
                resolveContainerName: (containerId) => actorItemsById.get(containerId)?.name ?? null,
                localize: localizeAcquisition,
            })
            : null;
        const equipmentSourceRevision = numericRenderOption(options.wayfinderEquipmentSourceRevision);
        const equipmentViewRevision = numericRenderOption(options.wayfinderEquipmentViewRevision);
        const fullEquipmentRequest = activeStep?.kind === "starting-equipment"
            ? {
                viewRevision: equipmentViewRevision,
                sourceRevision: equipmentSourceRevision,
                stepId: activeStep.id,
                query: this.#equipmentSearchByStepId.get(activeStep.id) ?? "",
                intent: "search",
                criteriaRevision: this.#equipmentCriteriaRevision(activeStep.id),
                announceWindow: false,
                ...this.#equipmentResultWindow(activeStep.id),
            }
            : null;
        const equipmentRenderSession = activeStep?.kind === "starting-equipment" && activeEvaluation && activePane?.kind === "starting-equipment"
            ? createStartingEquipmentRenderSession({
                identity: startingEquipmentRenderIdentity(draft, activeStep.id, equipmentSourceRevision),
                viewRevision: equipmentViewRevision,
                step: activeStep,
                evaluation: activeEvaluation,
                pane: activePane,
            })
            : null;
        const templateContext = await buildWayfinderContext({
            actorId: this.actor.id,
            actorName: this.actor.name,
            currentLevel: snapshot.level,
            targetLevel: plan.targetLevel,
            targetLevelLocked: isDraftTargetLocked(draft),
            steps: plan.steps,
            activeStep,
            activePane,
            statusNote: this.#statusNote,
            statusNoteIsError: this.#statusNote !== null && this.#statusNote === this.#statusErrorMessage,
            planningNote,
            compatibilityWarning: physicalGrantCoverageWarning(draft, plan.steps),
            summaryDocuments: {
                ancestry: effectiveAncestry,
                heritage: effectiveHeritage,
                background: effectiveBackground,
                classDocument: effectiveClass,
                deity: effectiveDeity,
            },
            readiness,
            canImportExistingHistory: !snapshot.isBlank,
            existingCharacterHistory: state.existingCharacterHistory,
            lastAppliedSpellRarityAttestations: state.lastAppliedSpellRarityAttestations,
            acquisitionReceipt,
            draftSaveState: this.#draftPersistence.state,
            lifecycleBusy: this.#semanticCommands.barrierActive,
            railLevelDisclosureState: this.#railLevelDisclosureState,
        });
        this.#railLevelDisclosureState = templateContext.railLevelDisclosureState;
        return Object.assign(templateContext, {
            wayfinderRenderScope: "full",
            pickerRenderSession,
            pickerSourceRevision: numericRenderOption(options.wayfinderPickerSourceRevision),
            equipmentRequest: fullEquipmentRequest,
            equipmentRenderSession,
            equipmentSourceRevision,
        });
    }
    _replaceHTML(result, content, options) {
        if (options.wayfinderDraftRevision !== this.#draftControls.revision) {
            options.wayfinderSkippedReplacement = true;
            return;
        }
        const pickerRequest = pickerSearchRequest(options);
        if (pickerRequest) {
            if (!this.#canCommitPickerSearch(pickerRequest) || !hasPickerPartTargets(content, pickerRequest.stepId)) {
                options.wayfinderSkippedReplacement = true;
                return;
            }
            super._replaceHTML(result, content, options);
            return;
        }
        const equipmentRequest = startingEquipmentRenderRequest(options);
        if (equipmentRequest) {
            if (!this.#canCommitStartingEquipmentRender(equipmentRequest) ||
                !hasStartingEquipmentPartTargets(content, equipmentRequest.stepId, startingEquipmentPartsForIntent(equipmentRequest.intent))) {
                options.wayfinderSkippedReplacement = true;
                return;
            }
            if (equipmentRequest.intent === "facet" || equipmentRequest.intent === "search") {
                options.wayfinderFilterBarUpdated = updateEquipmentFilterBar(content, result);
                if (options.wayfinderFilterBarUpdated)
                    return;
            }
            if (equipmentRequest.intent === "cart") {
                const targets = updateEquipmentCart(content, result, this.#pendingEquipmentFocusIds);
                if (targets)
                    options.wayfinderCartTargets = [...targets, ...Object.values(result)];
            }
            super._replaceHTML(result, content, options);
            return;
        }
        const startingViewRevision = numericRenderOption(options.wayfinderPickerViewRevision);
        if (!options.isFirstRender && startingViewRevision !== this.#pickerSearchScheduler.viewRevision) {
            options.wayfinderSkippedReplacement = true;
            queueMicrotask(() => {
                if (this.actor.apps[this.id] === this) {
                    void this.render(false).catch((error) => {
                        console.error("PF2E Wayfinder failed to refresh a stale full render", error);
                    });
                }
            });
            return;
        }
        const startingEquipmentViewRevision = numericRenderOption(options.wayfinderEquipmentViewRevision);
        if (!options.isFirstRender && startingEquipmentViewRevision !== this.#equipmentSearchScheduler.viewRevision) {
            options.wayfinderSkippedReplacement = true;
            queueMicrotask(() => {
                if (this.actor.apps[this.id] === this) {
                    void this.render(false).catch((error) => {
                        console.error("PF2E Wayfinder failed to refresh a stale full equipment render", error);
                    });
                }
            });
            return;
        }
        this.#pickerList.captureFocus(content);
        super._replaceHTML(result, content, options);
    }
    async _onRender(context, options) {
        await super._onRender(context, options);
        if (options.wayfinderSkippedReplacement) {
            return;
        }
        const root = this.element;
        if (!(root instanceof HTMLElement)) {
            return;
        }
        if (context.wayfinderRenderScope !== "equipment")
            markWayfinderKeyboardFocus(root);
        this.#pickerTraitSearch.bind(root);
        if (context.wayfinderRenderScope === "picker-search") {
            const results = root.querySelector(`[data-application-part="${PICKER_RESULTS_PART}"]`);
            if (results) {
                // A preview may have changed while this list was being rendered.
                const previewValue = this.#pickerRenderSession?.session.previewValue;
                if (previewValue)
                    markPickerPreview(results, previewValue);
                if (!this.#openPickerFilterMenu)
                    closePickerMenu(results);
                bindWayfinderInteractions(results, {
                    onActionClick: this.#onActionClick,
                    onSearchInput: this.#onSearchInput,
                    onEquipmentSearchInput: this.#onEquipmentSearchInput,
                    onEquipmentSourceSearchInput: this.#onEquipmentSourceSearchInput,
                    onEquipmentQuantityCommit: this.#onEquipmentQuantityCommit,
                    onScrollableScroll: this.#onScrollableScroll,
                    onManualChange: this.#onManualChange,
                    onLoreInputChange: this.#onLoreInputChange,
                }, this.#scrollById, null);
                this.#pickerList.mount(root, context.activePane, this.#onActionClick, this.#scrollById, this.#pickerRenderSession?.session.previewValue);
                const focus = this.#pendingControlFocusId;
                if (focus?.startsWith("picker-")) {
                    this.#pendingControlFocusId = null;
                    const target = this.#pickerTraitSearch.focusTarget(results, focus) ??
                        results.querySelector(`[data-wayfinder-focus-id="${CSS.escape(focus)}"]`) ??
                        results.querySelector(".picker-filter-trigger") ??
                        root.querySelector("[data-wayfinder-search]");
                    target?.focus({ preventScroll: true });
                }
            }
            this.#pendingSearchFocus = null;
            return;
        }
        if (context.wayfinderRenderScope === "equipment") {
            const retryCatalogue = context.equipmentRequest.intent === "cart" &&
                context.equipmentRenderSession?.pane.catalogue.state === "error" &&
                this.#canCommitStartingEquipmentRender(context.equipmentRequest);
            const committedSession = commitStartingEquipmentRenderSession(this.#equipmentRenderSession, context.equipmentRenderSession, context.equipmentRequest);
            this.#equipmentRenderSession = committedSession;
            if (committedSession) {
                this.#syncEquipmentResultWindow(committedSession.pane, context.equipmentRequest);
            }
            const renderedParts = options.wayfinderFilterBarUpdated
                ? []
                : startingEquipmentPartsForIntent(context.equipmentRequest.intent);
            if (renderedParts.includes(EQUIPMENT_CART_PART))
                this.#pendingEquipmentCartStepId = null;
            const targets = options.wayfinderCartTargets ??
                renderedParts.map((part) => root.querySelector(`[data-application-part="${part}"]`));
            for (const target of targets) {
                if (!target)
                    continue;
                markWayfinderKeyboardFocus(target);
                bindWayfinderInteractions(target, {
                    onActionClick: this.#onActionClick,
                    onSearchInput: this.#onSearchInput,
                    onEquipmentSearchInput: this.#onEquipmentSearchInput,
                    onEquipmentSourceSearchInput: this.#onEquipmentSourceSearchInput,
                    onEquipmentQuantityCommit: this.#onEquipmentQuantityCommit,
                    onScrollableScroll: this.#onScrollableScroll,
                    onManualChange: this.#onManualChange,
                    onLoreInputChange: this.#onLoreInputChange,
                }, this.#scrollById, null);
            }
            const mountedRowSource = committedSession ? startingEquipmentCatalogueRowSource(committedSession.pane) : null;
            const mountedRowCountBefore = mountedRowSource?.projectedRowCount ?? 0;
            profileEquipmentStage("mounted-row-projection", () => this.#mountEquipmentStableCatalogue(root, committedSession, context.equipmentRequest.intent), () => ({
                matchedRecordCount: committedSession?.pane.catalogue.totalResultCount ?? 0,
                projectedRowCount: (mountedRowSource?.projectedRowCount ?? 0) - mountedRowCountBefore,
            }));
            if (this.#pendingEquipmentFocusIds) {
                restoreEquipmentFocusAfterRender(root, this.#pendingEquipmentFocusIds);
            }
            this.#restoreEquipmentListFocus(root);
            this.#restoreEquipmentWindowEdgeFocus(root);
            this.#restoreEquipmentSourceSearchFocus(root);
            if (renderedParts.includes(EQUIPMENT_STATUS_PART)) {
                const pendingStatusFocus = this.#pendingControlFocusId === STARTING_EQUIPMENT_STATUS_FOCUS_ID;
                this.#restoreStartingEquipmentErrorFocus(root, pendingStatusFocus);
                if (pendingStatusFocus)
                    this.#pendingControlFocusId = null;
            }
            this.#pendingEquipmentFocusIds = null;
            this.#pendingSearchFocus = null;
            // Cart-only parts cannot show diagnostics. Include the catalogue on one retry.
            if (retryCatalogue)
                this.#renderStartingEquipmentPartial(context.equipmentRequest.stepId, "quantity");
            return;
        }
        this.#pickerRenderSession = context.pickerRenderSession
            ? { sourceRevision: context.pickerSourceRevision, session: context.pickerRenderSession }
            : null;
        this.#equipmentRenderSession = context.equipmentRenderSession;
        this.#pendingEquipmentCartStepId = null;
        if (context.equipmentRenderSession)
            this.#syncEquipmentResultWindow(context.equipmentRenderSession.pane, null);
        this.#pendingSearchFocus = bindWayfinderInteractions(root, {
            onActionClick: this.#onActionClick,
            onSearchInput: this.#onSearchInput,
            onEquipmentSearchInput: this.#onEquipmentSearchInput,
            onEquipmentSourceSearchInput: this.#onEquipmentSourceSearchInput,
            onEquipmentQuantityCommit: this.#onEquipmentQuantityCommit,
            onScrollableScroll: this.#onScrollableScroll,
            onManualChange: this.#onManualChange,
            onLoreInputChange: this.#onLoreInputChange,
        }, this.#scrollById, this.#pendingSearchFocus).pendingSearchFocus;
        bindRemainingDecisions(root, context.remainingDecisions, this.#onActionClick);
        this.#pickerList.mount(root, context.activePane, this.#onActionClick, this.#scrollById, context.pickerRenderSession?.previewValue);
        const mountedRowSource = context.equipmentRenderSession
            ? startingEquipmentCatalogueRowSource(context.equipmentRenderSession.pane)
            : null;
        const mountedRowCountBefore = mountedRowSource?.projectedRowCount ?? 0;
        profileEquipmentStage("mounted-row-projection", () => this.#mountEquipmentStableCatalogue(root, context.equipmentRenderSession), () => ({
            matchedRecordCount: context.equipmentRenderSession?.pane.catalogue.totalResultCount ?? 0,
            projectedRowCount: (mountedRowSource?.projectedRowCount ?? 0) - mountedRowCountBefore,
        }));
        const pendingStepFocusId = this.#pendingStepFocusId;
        const pendingControlFocusId = this.#pendingControlFocusId;
        if (this.#pendingActiveStepVisibility) {
            scrollActiveStepIntoView(root);
            this.#pendingActiveStepVisibility = false;
        }
        const control = this.#pickerTraitSearch.focusTarget(root, pendingControlFocusId) ??
            (pendingControlFocusId
                ? root.querySelector(`[data-wayfinder-focus-id="${CSS.escape(pendingControlFocusId)}"]`)
                : null);
        const stepHeading = root.querySelector("[data-wayfinder-step-heading]");
        if (pendingControlFocusId && control) {
            control.focus();
        }
        else if (pendingStepFocusId && stepHeading?.dataset.wayfinderStepHeading === pendingStepFocusId) {
            stepHeading.focus();
        }
        else if (this.#pendingEquipmentFocusIds) {
            restoreEquipmentFocusAfterRender(root, this.#pendingEquipmentFocusIds);
        }
        this.#restoreEquipmentListFocus(root);
        this.#restoreEquipmentWindowEdgeFocus(root);
        this.#restoreEquipmentSourceSearchFocus(root);
        this.#restoreStartingEquipmentErrorFocus(root, pendingControlFocusId === STARTING_EQUIPMENT_STATUS_FOCUS_ID);
        if (pendingStepFocusId || pendingControlFocusId) {
            this.#pendingStepFocusId = null;
            this.#pendingControlFocusId = null;
        }
        this.#pendingEquipmentFocusIds = null;
        _a.#openApps.add(this);
        this.#draftControls.mounted(numericRenderOption(options.wayfinderDraftRevision));
        this.#patchDraftSaveStatus(this.#draftPersistence.state);
        if (options.wayfinderAcquisitionSmokeQuiescent) {
            acquisitionSmokeApplyFailureRenderedFor(this.actor);
        }
    }
    #restoreStartingEquipmentErrorFocus(root, pending) {
        this.#startingEquipmentErrorFocus.restore(root, {
            errorMessage: this.#statusNote !== null && this.#statusNote === this.#statusErrorMessage ? this.#statusErrorMessage : null,
            pending,
        });
    }
    _tearDown(options) {
        try {
            this.#equipmentStableCatalogue.dispose();
            super._tearDown(options);
        }
        finally {
            this.#finalizeClosedState();
        }
    }
    _canDetach() {
        return false;
    }
    close(options = {}) {
        if (this.#closePromise !== null) {
            return this.#closePromise;
        }
        const closing = this.#closeWithPersistence(options);
        this.#closePromise = closing;
        void closing
            .finally(() => {
            if (this.#closePromise === closing) {
                this.#closePromise = null;
            }
        })
            .catch(() => undefined);
        return closing;
    }
    async #closeWithPersistence(options) {
        const barrier = await this.#semanticCommands.acquireBarrier();
        if (barrier === "acquired") {
            try {
                await this.#draftPersistence.pauseAndFlush();
            }
            catch (error) {
                this.#draftPersistence.resume();
                this.#semanticCommands.releaseBarrier();
                this.#statusNote = draftSaveErrorMessage(this.#draftPersistence.state);
                this.#patchDraftSaveStatus(this.#draftPersistence.state);
                ui.notifications.error(this.#statusNote);
                console.error("PF2E Wayfinder failed to save before close", error);
                this.render(false);
                return this;
            }
        }
        try {
            const closed = (await super.close(options));
            this.#finalizeClosedState();
            return closed;
        }
        catch (error) {
            if (barrier === "acquired") {
                this.#draftPersistence.resume();
                this.#semanticCommands.releaseBarrier();
            }
            throw error;
        }
    }
    #finalizeClosedState() {
        this.#pickerList.dispose();
        this.#equipmentStableCatalogue.dispose();
        this.#pickerSearchScheduler.dispose();
        this.#equipmentSearchScheduler.dispose();
        this.#equipmentRenderSession = null;
        this.#semanticCommands.completeTerminalOperation();
        this.#draftPersistence.dispose();
        _a.#openApps.delete(this);
        if (this.actor.apps[this.id] === this) {
            delete this.actor.apps[this.id];
        }
    }
    #onActionClick = async (event) => {
        const target = event.currentTarget;
        const revision = this.#draftControls.capture(target);
        if (revision === null)
            return;
        const action = parseWayfinderAction(target);
        if (!action || !target) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        if (isPendingChoice(target, action))
            return;
        if (action.type === "select-step") {
            const fromFooter = target.closest(".wf-readiness-group") !== null;
            if (fromFooter && !this.#cachedRenderPlan?.steps.some((step) => step.id === action.stepId))
                return;
            this.#pendingActiveStepVisibility = fromFooter || Boolean(action.focusId);
        }
        if (action.type === "toggle-rail-level") {
            const details = target.closest("details");
            if (details && target.getAttribute("aria-disabled") !== "true") {
                this.#railLevelDisclosureState = setRailLevelExpansionOverride(this.#railLevelDisclosureState, action.level, action.expanded);
                details.open = action.expanded;
                target.dataset.levelOpen = String(action.expanded);
            }
            return;
        }
        if (action.type === "set-target-level" && target instanceof HTMLSelectElement) {
            // Keep the native value aligned with the displayed badge until a queued adjustment commits.
            target.value = String(this.#requireDraft().targetLevel);
        }
        this.#rememberInteractiveState();
        if (target.dataset.wayfinderFocusId?.startsWith("picker-")) {
            this.#pendingControlFocusId = target.dataset.wayfinderFocusId;
        }
        if (!isStartingEquipmentViewOnlyAction(action)) {
            this.#statusErrorMessage = null;
        }
        this.#pendingEquipmentFocusIds = startingEquipmentFocusCandidates(target);
        if (action.type !== "toggle-picker-filter" &&
            action.type !== "toggle-picker-filter-menu" &&
            action.type !== "toggle-picker-trait" &&
            action.type !== "set-picker-level-range") {
            this.#openPickerFilterMenu = null;
        }
        if ((isDraftMutationAction(action) || action.type === "clear-draft" || action.type === "import-existing-history") &&
            !this.#allowDraftMutation()) {
            return;
        }
        const origin = this.#navigation.capture("stepId" in action ? action.stepId : null);
        if (isDraftMutationAction(action)) {
            const queued = this.#semanticCommands.enqueue(async () => {
                if (revision !== this.#draftControls.revision)
                    return;
                const before = draftFingerprint(this.#draft);
                try {
                    await this.#dispatchAction(action, origin);
                }
                finally {
                    if (draftFingerprint(this.#draft) !== before) {
                        this.#draftDidChange();
                    }
                }
            });
            if (queued !== null) {
                await showPendingAction(target, queued);
            }
            return;
        }
        if (action.type === "review-draft-conflict") {
            const review = this.#semanticCommands.runBarrier(() => reviewDraftConflict({
                actor: this.actor,
                persistence: this.#draftPersistence,
                localDraft: () => this.#requireDraft(),
                currentLevel: () => inspectActor(this.actor).level,
                confirm: confirmDraftReload,
                adopt: (saved, level) => {
                    this.#adoptPersistedDraft(saved, level);
                    this.#statusNote = game.i18n.localize(saved ? "wayfinder-pf2e.App.DraftConflictLoaded" : "wayfinder-pf2e.App.DraftConflictCleared");
                },
            }));
            if (review === null)
                return;
            try {
                if (await review) {
                    await this.#renderAdoptedDraft();
                    return;
                }
            }
            catch (error) {
                if (error instanceof WayfinderDraftWriteConflictError) {
                    ui.notifications.warn(game.i18n.localize("wayfinder-pf2e.App.DraftConflictChanged"));
                }
                else if (error instanceof WayfinderActorAuthorityError) {
                    ui.notifications.warn(game.i18n.localize("wayfinder-pf2e.Notifications.OwnerOnly"));
                }
                else {
                    console.error("PF2E Wayfinder could not review the conflicting draft", error);
                    ui.notifications.error(game.i18n.localize("wayfinder-pf2e.App.DraftConflict"));
                }
            }
            const root = this.element;
            if (root instanceof HTMLElement) {
                root.querySelector("[data-wayfinder-action='review-draft-conflict']")?.focus();
            }
            return;
        }
        if (action.type === "save-draft" || action.type === "retry-draft-save") {
            const queued = this.#semanticCommands.enqueue(async () => {
                if (revision !== this.#draftControls.revision)
                    return;
                return action.type === "retry-draft-save" ? this.#retryDraftSave() : this.#saveDraft();
            });
            if (queued !== null) {
                await queued;
            }
            return;
        }
        if (action.type === "apply-draft") {
            const apply = this.#semanticCommands.runBarrier(async () => {
                if (revision !== this.#draftControls.revision)
                    return false;
                return this.#applyDraft();
            });
            if (apply !== null) {
                const applied = await apply;
                if (applied) {
                    await this.close({ animate: false });
                }
                else {
                    this.render({ wayfinderAcquisitionSmokeQuiescent: true });
                }
            }
            return;
        }
        if (action.type === "clear-draft") {
            const clear = this.#semanticCommands.runBarrier(async () => {
                if (revision === this.#draftControls.revision)
                    await this.#clearDraft();
            });
            if (clear !== null) {
                await clear;
                this.render(false);
            }
            return;
        }
        if (action.type === "import-existing-history") {
            const queued = this.#semanticCommands.enqueue(async () => {
                if (revision === this.#draftControls.revision)
                    await this.#importExistingHistory();
            });
            if (queued !== null) {
                await queued;
            }
            return;
        }
        if (action.type === "open-feedback") {
            FeedbackSupportApp.open();
            return;
        }
        if (action.type === "open-inventory") {
            try {
                await openActorInventorySheet(this.actor);
            }
            catch (error) {
                console.error("PF2E Wayfinder could not open the actor inventory", error);
                ui.notifications.warn(localizeAcquisition("wayfinder-pf2e.AcquisitionReceipt.OpenInventoryFailed"));
            }
            return;
        }
        const dispatched = this.#dispatchAction(action, origin);
        if (action.type === "previous-step" || action.type === "next-step") {
            await showPendingAction(target, dispatched);
        }
        else {
            await dispatched;
        }
    };
    async #dispatchAction(action, origin) {
        let selection = null;
        switch (action.type) {
            case "select-step":
                this.#navigation.select(action.stepId);
                this.#pendingStepFocusId = action.stepId;
                this.#pendingControlFocusId = action.focusId ?? null;
                this.render(false);
                break;
            case "previous-step":
            case "next-step":
                if (await this.#navigation.arrow(action.stepId, action.type === "next-step" ? 1 : -1)) {
                    this.#pendingActiveStepVisibility = true;
                    this.render(false);
                }
                break;
            case "preview-option": {
                const prepared = this.#pickerRenderSession;
                if (!prepared || prepared.session.basePane.stepId !== action.stepId || !(this.element instanceof HTMLElement))
                    break;
                if (prepared.sourceRevision !== this.#pickerSearchScheduler.sourceRevision) {
                    // A full render is preparing new choices. Replay the latest preview against that source.
                    if (this.#activeStepId === action.stepId &&
                        prepared.session.options.some((row) => row.value === action.value)) {
                        this.#previewValueByStepId.set(action.stepId, action.value);
                        this.#pickerSearchScheduler.invalidateView();
                    }
                    break;
                }
                await showPickerPreview({
                    root: this.element,
                    session: prepared.session,
                    value: action.value,
                    previewValueByStepId: this.#previewValueByStepId,
                    buildPreview: (...args) => this._buildRenderPreview(...args),
                    isCurrent: () => this.#pickerRenderSession === prepared &&
                        this.#activeStepId === action.stepId &&
                        prepared.sourceRevision === this.#pickerSearchScheduler.sourceRevision &&
                        this.actor.apps[this.id] === this,
                    onActionClick: this.#onActionClick,
                });
                break;
            }
            case "select-option":
                selection = await this.#chooseOption(action.stepId, action.value);
                break;
            case "toggle-picker-filter-menu":
                this.#togglePickerFilterMenu(action.stepId, action.filterKind);
                break;
            case "toggle-picker-filter":
                this.#togglePickerFilter(action.stepId, action.filterKind, action.value);
                break;
            case "toggle-picker-trait": {
                const current = normalizePickerFilterState(this.#pickerFiltersByStepId.get(action.stepId));
                this.#pickerFiltersByStepId.set(action.stepId, {
                    ...current,
                    traits: toggleFeatTraitFilter(current.traits, action.value, action.mode),
                });
                this.#refreshPickerFilters(action.stepId);
                break;
            }
            case "set-picker-level-range":
                this.#setPickerLevelRange(action.stepId, action.minimum, action.maximum);
                break;
            case "clear-picker-filters":
                this.#clearPickerFilters(action.stepId);
                break;
            case "toggle-ancestry-mode":
                await this.#toggleAncestryMode();
                break;
            case "toggle-voluntary-enabled":
                await this.#toggleVoluntaryEnabled();
                break;
            case "toggle-voluntary-legacy":
                await this.#toggleVoluntaryLegacy();
                break;
            case "toggle-boost-choice":
                await this.#toggleBoostChoice(action.stepId, action.section, action.attribute);
                break;
            case "toggle-voluntary-choice":
                await this.#toggleVoluntaryChoice(action.stepId, action.attribute, action.choiceKind);
                break;
            case "select-skill-increase":
                this.#selectSkillIncrease(action.stepId, action.slug);
                break;
            case "select-training-rule":
                await this.#selectTrainingRule(action.stepId, action.key, action.slug);
                break;
            case "toggle-training-skill":
                await this.#toggleTrainingSkill(action.stepId, action.slug);
                break;
            case "select-training-lore-suggestion":
                await this.#setTrainingLore(action.stepId, action.key, action.value);
                break;
            case "toggle-language-choice":
                selection = await this.#toggleLanguageChoice(action.stepId, action.value);
                break;
            case "select-singleton-choice":
                selection = await this.#selectSingletonChoice(action.stepId, action.value);
                break;
            case "select-class-archetype":
                selection = await this.#selectClassArchetype(action.stepId, action.value);
                break;
            case "select-class-choice":
                selection = await this.#selectClassChoice(action.stepId, action.value);
                break;
            case "toggle-spell-choice":
                selection = await this.#setSpellChoice(action.stepId, action.value, action.intent);
                break;
            case "toggle-spell-rarity-access":
                await this.#toggleSpellRarityAccess(action.stepId);
                break;
            case "remove-spell-rarity-attestation":
                await this.#removeSpellRarityAttestation(action.stepId);
                break;
            case "initialize-starting-equipment":
                await this.#executeStartingEquipmentCommand(action.stepId, {
                    type: "initialize",
                    ...(action.selectedRecipe ? { selectedRecipe: action.selectedRecipe } : {}),
                });
                break;
            case "select-equipment-recipe":
                await this.#executeStartingEquipmentCommand(action.stepId, {
                    type: "select-recipe",
                    selectedRecipe: action.selectedRecipe,
                }, "recipe");
                break;
            case "activate-equipment-policy":
                await this.#executeStartingEquipmentCommand(action.stepId, {
                    type: "activate-policy",
                    startKind: action.startKind,
                    reason: `Confirmed ${action.startKind === "new-campaign" ? "a new campaign" : "a replacement character"} start at level ${this.#requireDraft().targetLevel}.`,
                });
                break;
            case "request-equipment-start":
                await this.#executeStartingEquipmentCommand(action.stepId, {
                    type: "request-higher-level-start",
                    startKind: action.startKind,
                    reason: localizeAcquisition(action.startKind === "new-campaign"
                        ? "wayfinder-pf2e.StartingEquipment.Request.HigherLevelNewCampaignReason"
                        : "wayfinder-pf2e.StartingEquipment.Request.HigherLevelReplacementReason", { level: this.#requireDraft().targetLevel }),
                });
                break;
            case "approve-equipment-policy-request":
                await this.#executeStartingEquipmentCommand(action.stepId, {
                    type: "approve-policy-request",
                    requestId: action.requestId,
                    reason: "Approved the requested higher-level starting wealth.",
                });
                break;
            case "decline-equipment-policy-request":
                await this.#executeStartingEquipmentCommand(action.stepId, {
                    type: "decline-policy-request",
                    requestId: action.requestId,
                    reason: "Declined the pending starting-equipment request.",
                });
                break;
            case "request-equipment-item-exception":
                await this.#executeStartingEquipmentCommand(action.stepId, {
                    type: "request-item-exception",
                    sourceUuid: action.sourceUuid,
                    reason: localizeAcquisition("wayfinder-pf2e.StartingEquipment.Request.ItemExceptionReason"),
                });
                break;
            case "approve-equipment-item-exception":
                await this.#executeStartingEquipmentCommand(action.stepId, {
                    type: "approve-item-exception",
                    sourceUuid: action.sourceUuid,
                    reason: "Approved an exact source and rarity exception for this item.",
                });
                break;
            case "revoke-equipment-policy-judgment":
                await this.#executeStartingEquipmentCommand(action.stepId, {
                    type: "revoke-policy-judgment",
                    judgmentId: action.judgmentId,
                    reason: "Revoked starting-equipment authority from the current draft.",
                });
                break;
            case "set-custom-equipment-lump-sum": {
                const input = this.element.querySelector(`[data-wayfinder-custom-lump-sum][data-step-id="${action.stepId}"]`);
                const amountCopper = parseGoldToCopper(input?.value ?? "");
                if (amountCopper === null) {
                    const message = localizeAcquisition("wayfinder-pf2e.StartingEquipment.Errors.CustomLumpSum");
                    this.#setStartingEquipmentFailure(message);
                    ui.notifications.warn(message);
                    this.render({ wayfinderEquipmentUpdate: true });
                    break;
                }
                await this.#executeStartingEquipmentCommand(action.stepId, {
                    type: "set-custom-lump-sum",
                    amountCopper,
                    reason: `Approved a custom ${input.value.trim()} gp starting lump sum.`,
                });
                break;
            }
            case "grant-extra-equipment-allowance":
                await this.#executeStartingEquipmentCommand(action.stepId, {
                    type: "grant-extra-current-level-allowance",
                    reason: `Approved one extra level ${this.#requireDraft().targetLevel} permanent-item allowance.`,
                });
                break;
            case "preview-equipment-item":
                if (this.#equipmentPreviewByStepId.get(action.stepId) === action.sourceUuid) {
                    this.#pendingEquipmentFocusIds = null;
                    break;
                }
                this.#equipmentPreviewByStepId.set(action.stepId, action.sourceUuid);
                this.#renderStartingEquipmentPartial(action.stepId, "preview");
                break;
            case "add-equipment-item":
                await this.#addStartingEquipmentItem(action.stepId, action.sourceUuid, action.funding === "allowance"
                    ? { lane: "allowance", allowanceId: action.allowanceId }
                    : { lane: "currency" }, action.quickAddPriceCopper);
                break;
            case "choose-titan-mauler-equipment":
                await this.#chooseTitanMaulerEquipment(action.stepId, action.sourceUuid);
                break;
            case "remove-equipment-line":
                this.#pendingEquipmentFocusIds = this.#equipmentLineRelocationCandidates(action.lineId);
                await this.#executeStartingEquipmentCommand(action.stepId, {
                    type: "remove-line",
                    lineId: action.lineId,
                });
                break;
            case "change-equipment-quantity":
                if (action.delta === -1 &&
                    this.#requireDraft().acquisition?.lines.find((line) => line.lineId === action.lineId)?.price
                        .requestedQuantity === 1) {
                    this.#pendingEquipmentFocusIds = this.#equipmentLineRelocationCandidates(action.lineId);
                }
                await this.#changeStartingEquipmentQuantity(action.stepId, action.lineId, action.delta);
                break;
            case "toggle-equipment-filter":
                this.#toggleStartingEquipmentFilter(action.stepId, action.filterKey, action.value);
                break;
            case "toggle-equipment-filter-panel":
                this.#toggleStartingEquipmentFilterPanel(action.stepId, action.filterKey);
                break;
            case "set-equipment-level-range":
                this.#setStartingEquipmentLevelRange(action.stepId, action.minimum, action.maximum);
                break;
            case "clear-equipment-filters":
                this.#clearStartingEquipmentFilters(action.stepId);
                this.#resetEquipmentResultWindow(action.stepId);
                this.#equipmentScheduledRenderIntent = "facet";
                this.#equipmentSearchScheduler.schedule(action.stepId, this.#equipmentSearchByStepId.get(action.stepId) ?? "", "immediate");
                break;
            case "set-equipment-result-window":
                this.#setEquipmentResultWindow(action.stepId, action.offset);
                break;
            case "review-equipment-purchases":
                await this.#executeStartingEquipmentCommand(action.stepId, { type: "review-purchases" });
                break;
            case "retain-all-equipment":
                await this.#executeStartingEquipmentCommand(action.stepId, { type: "retain-all" });
                break;
            case "acknowledge-equipment-handoff":
                await this.#executeStartingEquipmentCommand(action.stepId, { type: "acknowledge-handoff" });
                break;
            case "clear-option":
                this.#statusNote = null;
                {
                    const invalidation = this.#selectionInvalidationService();
                    invalidation.clearSelection(action.stepId);
                    await invalidation.invalidateOrphanedSpellChoices();
                }
                this.render(false);
                break;
            case "target-up":
                await this.#adjustTargetLevel(1);
                break;
            case "target-down":
                await this.#adjustTargetLevel(-1);
                break;
            case "set-target-level":
                await this.#adjustTargetLevel(action.level - this.#requireDraft().targetLevel);
                break;
            case "save-draft":
            case "retry-draft-save":
            case "review-draft-conflict":
            case "apply-draft":
            case "import-existing-history":
            case "open-feedback":
            case "clear-draft":
                break;
        }
        if (selection)
            await this.#finalizeSelectionCommand(selection, origin);
    }
    #onSearchInput = (event) => {
        const input = event.currentTarget;
        const stepId = input?.dataset.stepId;
        if (!stepId) {
            return;
        }
        this.#openPickerFilterMenu = null;
        if (this.#pendingControlFocusId?.startsWith("picker-"))
            this.#pendingControlFocusId = null;
        this.#searchByStepId.set(stepId, input.value);
        this.#pickerSearchScheduler.schedule(stepId, input.value);
    };
    #onEquipmentSearchInput = (event) => {
        const input = event.currentTarget;
        if (!input)
            return;
        // Typing supersedes pending button focus, even while an IME is still composing.
        this.#pendingEquipmentFocusIds = null;
        this.#pendingEquipmentSourceSearchFocus = null;
        if (event instanceof InputEvent && event.isComposing)
            return;
        const previousQuery = this.#equipmentSearchByStepId.get(input.dataset.stepId ?? "") ?? "";
        scheduleEquipmentSearchInput(input, this.#equipmentSearchScheduler, previousQuery, ({ stepId, query, cursor }) => {
            this.#resetEquipmentResultWindow(stepId);
            this.#equipmentSearchByStepId.set(stepId, query);
            this.#pendingSearchFocus = { stepId, cursor };
            this.#equipmentScheduledRenderIntent = "search";
        });
    };
    #onEquipmentSourceSearchInput = (event) => {
        const input = event.currentTarget;
        const stepId = input?.dataset.stepId;
        if (!stepId)
            return;
        const filterKey = input.dataset.filterKey === "trait" ? "trait" : "source";
        if (filterKey === "trait")
            this.#equipmentTraitSearchByStepId.set(stepId, input.value);
        else
            this.#equipmentSourceSearchByStepId.set(stepId, input.value);
        this.#cancelEquipmentResultWindowRequests(stepId);
        this.#pendingSearchFocus = null;
        this.#pendingEquipmentSourceSearchFocus = {
            stepId,
            filterKey,
            cursor: input.selectionStart ?? input.value.length,
        };
        this.#equipmentScheduledRenderIntent = "facet";
        this.#equipmentSearchScheduler.schedule(stepId, this.#equipmentSearchByStepId.get(stepId) ?? "");
    };
    async #renderStartingEquipmentSearch(request, signal) {
        const intent = this.#equipmentScheduledRenderIntent;
        const announceWindow = intent !== "window" || this.#equipmentWindowAnnouncementPending;
        this.#equipmentWindowAnnouncementPending = false;
        const resultWindow = intent === "window"
            ? (this.#equipmentResultWindowState(request.stepId).pending ?? this.#equipmentResultWindow(request.stepId))
            : this.#equipmentResultWindow(request.stepId);
        const equipmentRequest = {
            ...request,
            intent: this.#pendingEquipmentCartStepId === request.stepId ? "quantity" : intent,
            criteriaRevision: this.#equipmentCriteriaRevision(request.stepId),
            announceWindow,
            ...resultWindow,
        };
        if (!this.#canCommitStartingEquipmentRender(equipmentRequest))
            return;
        this.#equipmentProjectionSignalByViewRevision.set(equipmentRequest.viewRevision, signal);
        try {
            await this.render({
                parts: [...startingEquipmentPartsForIntent(equipmentRequest.intent)],
                wayfinderEquipmentUpdate: true,
                wayfinderEquipmentRequest: equipmentRequest,
            });
        }
        finally {
            if (this.#equipmentProjectionSignalByViewRevision.get(equipmentRequest.viewRevision) === signal) {
                this.#equipmentProjectionSignalByViewRevision.delete(equipmentRequest.viewRevision);
            }
        }
    }
    #renderStartingEquipmentPartial(stepId, requested) {
        const intent = startingEquipmentPartialIntent(requested, this.#pendingEquipmentCartStepId === stepId, this.#equipmentSearchScheduler.viewRevision !== this.#equipmentRenderSession?.viewRevision);
        if (intent === "cart" || intent === "quantity")
            this.#pendingEquipmentCartStepId = stepId;
        this.#cancelEquipmentResultWindowRequests(stepId);
        this.#equipmentSearchScheduler.invalidateView();
        const request = {
            viewRevision: this.#equipmentSearchScheduler.viewRevision,
            sourceRevision: this.#equipmentSearchScheduler.sourceRevision,
            stepId,
            query: this.#equipmentSearchByStepId.get(stepId) ?? "",
            intent,
            criteriaRevision: this.#equipmentCriteriaRevision(stepId),
            announceWindow: false,
            ...this.#equipmentResultWindow(stepId),
        };
        if (!this.#canCommitStartingEquipmentRender(request)) {
            this.render(false);
            return;
        }
        this.render({
            parts: [...startingEquipmentPartsForIntent(intent)],
            wayfinderEquipmentUpdate: true,
            wayfinderEquipmentRequest: request,
        });
    }
    #canCommitStartingEquipmentRender(request) {
        const session = this.#equipmentRenderSession;
        return (this.#equipmentSearchScheduler.isCurrent(request) &&
            session !== null &&
            canDeriveStartingEquipmentRender(session, startingEquipmentRenderIdentity(this.#requireDraft(), request.stepId, request.sourceRevision), request) &&
            request.criteriaRevision === this.#equipmentCriteriaRevision(request.stepId) &&
            (this.#equipmentSearchByStepId.get(request.stepId) ?? "") === request.query);
    }
    async #renderPickerSearch(request) {
        if (!this.#canCommitPickerSearch(request)) {
            return;
        }
        await this.render({
            parts: [...PICKER_SEARCH_PARTS],
            wayfinderPickerRequest: request,
        });
    }
    #canCommitPickerSearch(request) {
        const prepared = this.#pickerRenderSession;
        const root = this.element;
        return (this.#pickerSearchScheduler.isCurrent(request) &&
            prepared?.sourceRevision === request.sourceRevision &&
            prepared.session.basePane.stepId === request.stepId &&
            (this.#searchByStepId.get(request.stepId) ?? "") === request.query &&
            root instanceof HTMLElement &&
            hasPickerPartTargets(root, request.stepId));
    }
    #onScrollableScroll = (event) => {
        const scrollable = event.currentTarget;
        const scrollId = scrollable?.dataset.wayfinderScrollId;
        if (!scrollId || !scrollable) {
            return;
        }
        if (scrollable.matches("[data-wayfinder-equipment-virtual-list]")) {
            this.#scrollById.set(scrollId, scrollable.scrollTop);
            return;
        }
        this.#scrollById.set(scrollId, scrollable.scrollTop);
    };
    #onManualChange = async (event) => {
        const input = event.currentTarget;
        const revision = this.#draftControls.capture(input);
        if (revision === null)
            return;
        const stepId = input?.dataset.stepId;
        if (!stepId) {
            return;
        }
        if (!this.#allowDraftMutation()) {
            return;
        }
        const queued = this.#semanticCommands.enqueue(async () => {
            if (revision !== this.#draftControls.revision)
                return;
            this.#statusNote = null;
            this.#openPickerFilterMenu = null;
            if (setManualStepComplete(this.#draftAdjustmentState(), stepId, input.checked)) {
                this.#draftDidChange();
                this.render(false);
            }
        });
        if (queued !== null) {
            await queued;
        }
        else {
            this.render(false);
        }
    };
    #onEquipmentQuantityCommit = async (event) => {
        const input = event.currentTarget;
        const revision = this.#draftControls.capture(input);
        if (revision === null)
            return;
        const stepId = input?.dataset.stepId;
        const lineId = input?.dataset.lineId;
        if (!input || !stepId || !lineId || !this.#allowDraftMutation())
            return;
        this.#rememberInteractiveState();
        this.#statusErrorMessage = null;
        this.#pendingEquipmentFocusIds = startingEquipmentFocusCandidates(input);
        const rawValue = input.value;
        const queued = this.#semanticCommands.enqueue(async () => {
            if (revision !== this.#draftControls.revision)
                return;
            const line = this.#requireDraft().acquisition?.lines.find((candidate) => candidate.lineId === lineId);
            if (!line) {
                this.#reportStartingEquipmentQuantityFailure(stepId, localizeAcquisition("wayfinder-pf2e.StartingEquipment.Errors.Update"));
                return;
            }
            const parsed = parseMaterializedEquipmentQuantity(rawValue, line.price.sourceQuantity);
            if (parsed.ok === false) {
                const message = parsed.reason === "invalid-stack-multiple"
                    ? localizeAcquisition("wayfinder-pf2e.StartingEquipment.Errors.QuantityMultiple", {
                        multiple: parsed.multiple,
                    })
                    : localizeAcquisition("wayfinder-pf2e.StartingEquipment.Errors.QuantityInteger", {
                        minimum: parsed.minimum,
                        maximum: parsed.maximum,
                    });
                this.#reportStartingEquipmentQuantityFailure(stepId, message);
                return;
            }
            if (parsed.requestedQuantity === line.price.requestedQuantity) {
                input.value = String(line.price.materializedQuantity);
                return;
            }
            const before = draftFingerprint(this.#draft);
            try {
                await this.#executeStartingEquipmentCommand(stepId, {
                    type: "set-quantity",
                    lineId,
                    quantity: parsed.requestedQuantity,
                });
            }
            finally {
                if (draftFingerprint(this.#draft) !== before)
                    this.#draftDidChange();
            }
        });
        if (queued !== null)
            await queued;
    };
    #reportStartingEquipmentQuantityFailure(stepId, message) {
        this.#setStartingEquipmentFailure(message);
        ui.notifications.warn(message);
        if (canUseStartingEquipmentCommandPartial(this.#requireDraft(), "quantity")) {
            this.#renderStartingEquipmentPartial(stepId, "quantity");
        }
        else {
            this.render({ wayfinderEquipmentUpdate: true });
        }
    }
    #onLoreInputChange = async (event) => {
        const input = event.currentTarget;
        const revision = this.#draftControls.capture(input);
        if (revision === null)
            return;
        const stepId = input?.dataset.stepId;
        const key = input?.dataset.key;
        if (!stepId || !key) {
            return;
        }
        if (!this.#allowDraftMutation()) {
            return;
        }
        const queued = this.#semanticCommands.enqueue(async () => {
            if (revision !== this.#draftControls.revision)
                return;
            const before = draftFingerprint(this.#draft);
            try {
                await this.#setTrainingLore(stepId, key, input.value);
            }
            finally {
                if (draftFingerprint(this.#draft) !== before) {
                    this.#draftDidChange();
                }
            }
        });
        if (queued !== null) {
            await queued;
        }
        else {
            this.render(false);
        }
    };
    #ensureDraft(defaultTargetLevel) {
        if (!this.#draft) {
            this.#draft = normalizeDraft(this.actor.getFlag(MODULE_ID, "draft"), defaultTargetLevel);
            this.#draftPersistence.initialize(this.#draft);
        }
        else {
            this.#reconcileLiveRecoveryDraft(defaultTargetLevel);
        }
        return this.#draft;
    }
    #requireDraft() {
        if (!this.#draft) {
            this.#draft = createEmptyDraft(1);
            this.#draftPersistence.initialize(this.#draft);
        }
        return this.#draft;
    }
    _buildRenderPlan(snapshot, draft, projection) {
        return this.#buildPlan(snapshot, draft, projection);
    }
    _buildRenderPreview(...args) {
        return buildPreview(...args);
    }
    #editingInputs(snapshot = inspectActor(this.actor), draft = this.#requireDraft()) {
        return {
            actor: this.actor,
            snapshot,
            draft,
            recentlyInvalidatedStepIds: this.#recentlyInvalidatedStepIds,
            settings: {
                extraPacks: getExtraPackSetting(),
                spellRarityCeiling: getSpellRarityCeilingSetting(),
                locale: String(game.i18n.lang ?? ""),
                ...buildActorRenderFoundationLanguageSettings(CONFIG.PF2E.languages, game.pf2e?.settings?.campaign?.languages?.unavailable),
            },
            sourceGeneration: getPackSourceGeneration(),
        };
    }
    #editingRevision(snapshot = inspectActor(this.actor), draft = this.#requireDraft()) {
        return resolveActorPlanRevision(this.#editingInputs(snapshot, draft), async (snapshotDraft, projection) => ({
            plan: await this._buildRenderPlan(snapshot, snapshotDraft, projection),
        }));
    }
    // Target-level proposals and Apply (including recovery) must always build from the supplied candidate.
    async #buildPlan(snapshot = inspectActor(this.actor), draft = this.#requireDraft(), projection = createCharacterProjection(this.actor, draft)) {
        return buildWayfinderAppPlan({
            actor: this.actor,
            snapshot,
            draft,
            projection,
            resolveArcaneSchoolDocument: () => this.#resolveDraftOrActorArcaneSchoolDocument(draft, projection),
            localize: (value) => game.i18n.localize(value),
        });
    }
    async #findPlanStepBySlotId(slotId) {
        const { plan } = await this.#editingRevision();
        return plan.steps.find((step) => step.slotId === slotId) ?? null;
    }
    async #resolveActiveStep(steps, evaluationsByStepId) {
        const resolved = await resolveActiveStep(steps, this.#activeStepId, async (step) => evaluationsByStepId.get(step.id)?.complete === true);
        this.#activeStepId = resolved.activeStepId;
        return resolved.activeStep;
    }
    async #buildActivePane(step, stepEvaluation, effectiveBuildState, planSteps, skillProgression, projection, onPickerRenderSession) {
        if (step.kind === "manual") {
            const pane = {
                kind: "manual",
                templateKind: "manual",
                stepId: step.id,
                slotId: step.slotId,
                level: step.level,
                modeLabel: "Manual",
                title: step.title,
                description: step.description,
                completed: this.#requireDraft().manual[step.slotId] === true,
                selectedLabel: stepEvaluation.status,
            };
            return pane;
        }
        if (step.kind === "boost") {
            return buildBoostPane(step, effectiveBuildState, {
                isStepComplete: async () => stepEvaluation.complete,
                stepStatus: async () => stepEvaluation.status,
                abilityLabel: (attribute) => this.#abilityLabel(attribute),
            });
        }
        if (step.kind === "starting-equipment") {
            const catalogue = await this.#projectStartingEquipmentCatalogue(step);
            const authorityStore = getEquipmentPolicyJudgmentStoreSetting();
            const equipmentWorldPolicy = getEquipmentWorldPolicySetting();
            return profileEquipmentStage("equipment-pane-assembly", () => buildStartingEquipmentPane(step, this.#requireDraft(), stepEvaluation, catalogue, localizeAcquisition, {
                worldPolicy: equipmentWorldPolicy,
                judgments: authorityStore.judgments,
                requestDecisions: authorityStore.requestDecisions,
                isGm: game.user?.isGM === true,
                currentUserId: String(game.user?.id ?? ""),
                startAuthorityNeedsConfirmation: requiresEquipmentStartConfirmation({
                    actor: this.actor,
                    acquisition: this.#requireDraft().acquisition,
                    worldPolicy: equipmentWorldPolicy,
                    judgments: authorityStore.judgments,
                }),
                locale: String(game.i18n.lang ?? ""),
            }), () => ({
                sourceIdentityCount: catalogue.recordSource.sourceUuids.length,
                matchedRecordCount: catalogue.matchedRecordCount,
            }));
        }
        const skillPane = await buildSkillPane(step, this.#requireDraft(), {
            actorDocuments: listActorItems(this.actor),
            baseSkillRanks: inspectActor(this.actor).skillRanks,
            steps: planSteps,
            skillProgression,
            resolveDocument: projection.resolveDocument,
            resolveSelectionDocument: projection.fetchSelectionDocument,
            configSkills: getPf2eConfig()?.skills ?? null,
            localize: (value) => game.i18n.localize(value),
            isTrainingStepComplete: (trainingStep) => this.#isTrainingStepComplete(trainingStep),
        });
        if (skillPane) {
            return skillPane;
        }
        const selectionPane = await buildSelectionPane(step, effectiveBuildState, {
            actorId: this.actor.id,
            draft: this.#requireDraft(),
            searchByStepId: this.#searchByStepId,
            pickerFiltersByStepId: this.#pickerFiltersByStepId,
            openPickerFilterMenu: this.#openPickerFilterMenu,
            previewValueByStepId: this.#previewValueByStepId,
            spellRarityCeiling: getSpellRarityCeilingSetting(),
            resolveOptionContext: projection.optionContext,
            resolveDeityDocument: () => projection.resolveDocument("deity"),
            buildContextNote: (paneStep, context) => buildContextNote(paneStep, context, {
                resolveDocument: projection.resolveDocument,
            }),
            resolveStepStatus: async () => stepEvaluation.status,
            stepEvaluation,
            getOptionsForStep,
            getOptionQueryForStep,
            getPickerInfoState,
            buildPreview: (...args) => this._buildRenderPreview(...args),
            matchesSearch,
            onPickerRenderSession,
        });
        if (selectionPane) {
            return selectionPane;
        }
        throw new Error(`Unsupported pane step kind: ${step.kind}`);
    }
    #startingEquipmentUiRequest(step, resultWindow = this.#equipmentResultWindow(step.id), signal) {
        return {
            actor: this.actor,
            draft: this.#requireDraft(),
            step,
            query: this.#equipmentSearchByStepId.get(step.id) ?? "",
            filters: this.#equipmentFiltersByStepId.get(step.id) ?? {},
            ...resultWindow,
            previewSourceUuid: this.#equipmentPreviewByStepId.get(step.id) ?? null,
            signal,
        };
    }
    async #projectStartingEquipmentCatalogue(step, resultWindow, signal) {
        return {
            ...(await getStartingEquipmentUiAdapter().project(this.#startingEquipmentUiRequest(step, resultWindow, signal))),
            openFilterPanel: this.#equipmentFilterPanelByStepId.get(step.id) ?? null,
            facetFilterQueries: {
                source: this.#equipmentSourceSearchByStepId.get(step.id) ?? "",
                trait: this.#equipmentTraitSearchByStepId.get(step.id) ?? "",
            },
        };
    }
    async #executeStartingEquipmentCommand(stepId, command, partialIntent) {
        partialIntent ??= startingEquipmentCartIntent(this.#requireDraft(), command);
        const partialWasSafe = partialIntent
            ? canUseStartingEquipmentCommandPartial(this.#requireDraft(), partialIntent)
            : false;
        let succeeded = false;
        try {
            const plan = this.#cachedRenderPlan;
            if (!plan)
                throw new TypeError("The current Wayfinder plan is unavailable.");
            const step = plan.steps.find((candidate) => candidate.id === stepId && candidate.kind === "starting-equipment");
            if (!step)
                throw new TypeError("The starting-equipment step is no longer in the current plan.");
            const userId = String(game.user?.id ?? "");
            const now = new Date().toISOString();
            const result = await executeStartingEquipmentCommand(command, {
                actor: this.actor,
                draft: this.#requireDraft(),
                moduleState: normalizeState(this.actor.getFlag(MODULE_ID, "state")),
                steps: plan.steps,
                userId,
                user: game.user,
                now: () => now,
            });
            this.#requireDraft().acquisition = result.acquisition;
            this.#requireDraft().acquisitionCorrupt = false;
            this.#requireDraft().equipmentPolicyRequests = [...result.policyRequests];
            this.#statusNote = localizeAcquisitionMessage(localizeAcquisition, result.status);
            this.#statusErrorMessage = null;
            succeeded = true;
        }
        catch (error) {
            reportUnexpectedStartingEquipmentError(error, { operation: command.type, stepId });
            const message = localizeStartingEquipmentError(localizeAcquisition, error, "wayfinder-pf2e.StartingEquipment.Errors.Update");
            this.#setStartingEquipmentFailure(message);
            ui.notifications.warn(message);
        }
        if (succeeded &&
            partialIntent &&
            partialWasSafe &&
            canUseStartingEquipmentCommandPartial(this.#requireDraft(), partialIntent)) {
            this.#renderStartingEquipmentPartial(stepId, partialIntent);
        }
        else {
            this.render({ wayfinderEquipmentUpdate: true });
        }
    }
    async #addStartingEquipmentItem(stepId, sourceUuid, funding, quickAddPriceCopper) {
        try {
            const plan = this.#cachedRenderPlan;
            if (!plan)
                throw new TypeError("The current Wayfinder plan is unavailable.");
            const step = plan.steps.find((candidate) => candidate.id === stepId && candidate.kind === "starting-equipment");
            if (!step)
                throw new TypeError("The starting-equipment step is no longer in the current plan.");
            const line = await getStartingEquipmentUiAdapter().prepareLine({
                ...this.#startingEquipmentUiRequest(step),
                sourceUuid,
                funding,
                quickAdd: quickAddPriceCopper !== undefined,
            });
            if (quickAddPriceCopper !== undefined) {
                if (line.sourceUuid !== sourceUuid ||
                    !canCommitEquipmentQuickAdd(this.#requireDraft(), line, quickAddPriceCopper)) {
                    throw new EquipmentQuickAddChangedError();
                }
            }
            else {
                const focusLineId = findCurrencyCartAggregationTargets(this.#requireDraft().acquisition?.lines ?? [], line)[0]?.lineId ??
                    line.lineId;
                this.#pendingEquipmentFocusIds = [
                    equipmentLineFocusId(focusLineId),
                    ...(this.#pendingEquipmentFocusIds ?? []),
                    STARTING_EQUIPMENT_REVIEW_FOCUS_ID,
                ];
            }
            await this.#executeStartingEquipmentCommand(stepId, { type: "add-line", line });
        }
        catch (error) {
            if (error instanceof ConfiguredItemHandoffRequiredError && quickAddPriceCopper === undefined) {
                this.#pendingEquipmentFocusIds = ["starting-equipment-handoff"];
                await this.#executeStartingEquipmentCommand(stepId, {
                    type: "enter-configured-item-handoff",
                    reason: error.reason,
                });
                return;
            }
            const failure = error instanceof ConfiguredItemHandoffRequiredError || error instanceof EquipmentQuickAddChangedError
                ? new StartingEquipmentCommandBlockedError(localizeAcquisition("wayfinder-pf2e.StartingEquipment.Errors.QuickAddChanged"))
                : error;
            reportUnexpectedStartingEquipmentError(failure, { operation: "add-item", stepId });
            const message = localizeStartingEquipmentError(localizeAcquisition, failure, "wayfinder-pf2e.StartingEquipment.Errors.Add");
            this.#setStartingEquipmentFailure(message);
            ui.notifications.warn(message);
            this.render({ wayfinderEquipmentUpdate: true });
        }
    }
    async #chooseTitanMaulerEquipment(stepId, sourceUuid) {
        try {
            const plan = this.#cachedRenderPlan;
            if (!plan)
                throw new TypeError("The current Wayfinder plan is unavailable.");
            const step = plan.steps.find((candidate) => candidate.id === stepId && candidate.kind === "starting-equipment");
            if (!step)
                throw new TypeError("The starting-equipment step is no longer in the current plan.");
            const line = await getStartingEquipmentUiAdapter().prepareTitanMaulerLine({
                ...this.#startingEquipmentUiRequest(step),
                sourceUuid,
            });
            this.#pendingEquipmentFocusIds = [
                equipmentLineFocusId(line.lineId),
                ...(this.#pendingEquipmentFocusIds ?? []),
                STARTING_EQUIPMENT_REVIEW_FOCUS_ID,
            ];
            await this.#executeStartingEquipmentCommand(stepId, { type: "add-line", line });
        }
        catch (error) {
            reportUnexpectedStartingEquipmentError(error, { operation: "choose-titan-mauler", stepId });
            const message = localizeStartingEquipmentError(localizeAcquisition, error, "wayfinder-pf2e.StartingEquipment.Errors.ChooseTitanMauler");
            this.#setStartingEquipmentFailure(message);
            ui.notifications.warn(message);
            this.render({ wayfinderEquipmentUpdate: true });
        }
    }
    async #changeStartingEquipmentQuantity(stepId, lineId, delta) {
        const line = this.#requireDraft().acquisition?.lines.find((candidate) => candidate.lineId === lineId);
        if (!line)
            return;
        const quantity = line.price.requestedQuantity + delta;
        if (quantity < 1) {
            await this.#executeStartingEquipmentCommand(stepId, { type: "remove-line", lineId });
            return;
        }
        await this.#executeStartingEquipmentCommand(stepId, { type: "set-quantity", lineId, quantity });
    }
    #equipmentLineRelocationCandidates(lineId) {
        const lines = this.#requireDraft().acquisition?.lines ?? [];
        const index = lines.findIndex((line) => line.lineId === lineId);
        const next = index >= 0 ? lines[index + 1] : null;
        const previous = index > 0 ? lines[index - 1] : null;
        return [
            ...(next ? [equipmentLineFocusId(next.lineId)] : []),
            ...(previous ? [equipmentLineFocusId(previous.lineId)] : []),
            STARTING_EQUIPMENT_REVIEW_FOCUS_ID,
        ];
    }
    #setStartingEquipmentFailure(message) {
        this.#statusNote = message;
        this.#statusErrorMessage = message;
        this.#pendingStepFocusId = null;
        this.#pendingControlFocusId = STARTING_EQUIPMENT_STATUS_FOCUS_ID;
        this.#pendingEquipmentFocusIds = null;
    }
    #equipmentResultWindow(stepId) {
        return this.#equipmentResultWindowState(stepId).committed;
    }
    #mountEquipmentStableCatalogue(root, session, intent) {
        if (!session) {
            this.#equipmentStableCatalogue.dispose();
            return;
        }
        const rowSource = startingEquipmentCatalogueRowSource(session.pane);
        const scrollId = `${session.pane.stepId}:equipment-results`;
        this.#equipmentStableCatalogue.update({
            root,
            projection: {
                keepViewport: intent === "preview" || intent === "cart",
                key: `${session.identity.sourceRevision}:${session.viewRevision}:${session.pane.catalogue.search}`,
                orderKey: session.pane.catalogue.rowOrderKey,
                stepId: session.pane.stepId,
                renderedQuery: session.pane.catalogue.search,
                totalResultCount: session.pane.catalogue.totalResultCount,
                resultOffset: session.pane.catalogue.resultOffset,
                resultLimit: session.pane.catalogue.resultLimit,
                viewRevision: session.viewRevision,
                sourceRevision: session.identity.sourceRevision,
                criteriaRevision: this.#equipmentCriteriaRevision(session.pane.stepId),
                sourceUuids: rowSource.sourceUuids,
                rowAt: (index) => rowSource.rowAt(index),
            },
            restoreScrollTop: this.#scrollById.get(scrollId),
        });
    }
    #equipmentResultWindowState(stepId) {
        let state = this.#equipmentResultWindowStateByStepId.get(stepId);
        if (!state) {
            state = createStartingEquipmentResultWindowLoadState();
            this.#equipmentResultWindowStateByStepId.set(stepId, state);
        }
        return state;
    }
    #cancelEquipmentResultWindowRequests(stepId, preserveListFocusStepId, clearMeasurements = false, preserveEdgeFocus) {
        for (const [candidateStepId, state] of this.#equipmentResultWindowStateByStepId) {
            if (stepId && candidateStepId !== stepId)
                continue;
            this.#equipmentResultWindowStateByStepId.set(candidateStepId, createStartingEquipmentResultWindowLoadState(state.committed));
        }
        if (clearMeasurements) {
            for (const [candidateStepId, measurements] of this.#equipmentResultMeasurementsByStepId) {
                if (stepId && candidateStepId !== stepId)
                    continue;
                measurements.estimatedRowPx = STARTING_EQUIPMENT_RESULT_WINDOW.initialRowHeightPx;
                measurements.measuredRows.clear();
                measurements.lastScrollTopPx = 0;
            }
        }
        if ((!stepId || this.#pendingEquipmentListFocusStepId === stepId) &&
            this.#pendingEquipmentListFocusStepId !== preserveListFocusStepId) {
            this.#pendingEquipmentListFocusStepId = null;
        }
        if (this.#pendingEquipmentWindowEdgeFocus !== preserveEdgeFocus)
            this.#pendingEquipmentWindowEdgeFocus = null;
        const root = this.element;
        if (!(root instanceof HTMLElement))
            return;
        for (const list of root.querySelectorAll("[data-wayfinder-equipment-virtual-list]")) {
            if (stepId && list.dataset.stepId !== stepId)
                continue;
            list.setAttribute("aria-busy", "false");
            clearEquipmentResultSkeletonBand(list);
        }
    }
    #resetEquipmentResultWindow(stepId) {
        this.#cancelEquipmentResultWindowRequests(stepId);
        this.#equipmentCriteriaRevisionByStepId.set(stepId, this.#equipmentCriteriaRevision(stepId) + 1);
        const current = this.#equipmentResultWindow(stepId);
        this.#equipmentResultWindowStateByStepId.set(stepId, createStartingEquipmentResultWindowLoadState({ offset: 0, limit: current.limit }));
        this.#scrollById.set(`${stepId}:equipment-results`, 0);
        const measurements = this.#equipmentResultMeasurements(stepId);
        measurements.measuredRows.clear();
        measurements.lastScrollTopPx = 0;
    }
    #equipmentCriteriaRevision(stepId) {
        return this.#equipmentCriteriaRevisionByStepId.get(stepId) ?? 0;
    }
    #syncEquipmentResultWindow(pane, request) {
        const committed = {
            offset: pane.catalogue.resultOffset,
            limit: pane.catalogue.resultLimit,
        };
        if (request?.intent === "window") {
            const result = commitStartingEquipmentResultWindow(this.#equipmentResultWindowState(pane.stepId), { offset: request.offset, limit: request.limit }, committed);
            this.#equipmentResultWindowStateByStepId.set(pane.stepId, result.state);
            return result.scheduled;
        }
        this.#equipmentResultWindowStateByStepId.set(pane.stepId, createStartingEquipmentResultWindowLoadState(committed));
        return null;
    }
    #setEquipmentResultWindow(stepId, requestedOffset) {
        const pane = this.#equipmentRenderSession?.pane;
        if (!pane || pane.stepId !== stepId)
            return;
        const current = this.#equipmentResultWindow(stepId);
        const next = clampStartingEquipmentResultWindow({ offset: requestedOffset, limit: current.limit }, pane.catalogue.totalResultCount);
        const measurements = this.#equipmentResultMeasurements(stepId);
        this.#scrollById.set(`${stepId}:equipment-results`, startingEquipmentPrefixHeight(next.offset, measurements.measuredRows, measurements.estimatedRowPx));
        this.#pendingEquipmentWindowEdgeFocus = next.offset >= current.offset ? "first" : "last";
        this.#equipmentWindowAnnouncementPending = true;
        const root = this.element;
        const list = root instanceof HTMLElement
            ? root.querySelector(`[data-wayfinder-equipment-virtual-list][data-step-id="${CSS.escape(stepId)}"]`)
            : null;
        if (list && this.#isCurrentEquipmentResultList(list))
            this.#requestEquipmentResultWindow(list, next);
    }
    #restoreEquipmentWindowEdgeFocus(root, preserveForQueuedWindow = false) {
        const edge = this.#pendingEquipmentWindowEdgeFocus;
        if (!edge)
            return;
        if (preserveForQueuedWindow) {
            root.querySelector("[data-equipment-focus-sentinel]")?.focus({ preventScroll: true });
            return;
        }
        const results = [
            ...root.querySelectorAll("[data-wayfinder-equipment-virtual-list] [data-equipment-item]"),
        ];
        (edge === "first" ? results[0] : results.at(-1))?.focus({ preventScroll: true });
        this.#pendingEquipmentWindowEdgeFocus = null;
    }
    #restoreEquipmentListFocus(root, preserveForQueuedWindow = false) {
        const stepId = this.#pendingEquipmentListFocusStepId;
        if (!stepId)
            return;
        root
            .querySelector(`[data-equipment-focus-sentinel][data-step-id="${CSS.escape(stepId)}"]`)
            ?.focus({ preventScroll: true });
        if (!preserveForQueuedWindow)
            this.#pendingEquipmentListFocusStepId = null;
    }
    #requestEquipmentResultWindow(list, next) {
        const stepId = list.dataset.stepId;
        const total = Number(list.dataset.totalResults);
        if (!stepId || !Number.isSafeInteger(total) || total < 0)
            return;
        const target = clampStartingEquipmentResultWindow(next, total);
        const requested = requestStartingEquipmentResultWindow(this.#equipmentResultWindowState(stepId), target);
        this.#equipmentResultWindowStateByStepId.set(stepId, requested.state);
        if (!requested.state.pending)
            return;
        if (requested.scheduled) {
            this.#startEquipmentResultWindowRender(list, requested.scheduled);
            return;
        }
        coverEquipmentResultViewport({
            list,
            total,
            measurements: this.#equipmentResultMeasurements(stepId),
            pending: true,
        });
    }
    #startEquipmentResultWindowRender(root, target) {
        const list = root.matches("[data-wayfinder-equipment-virtual-list]")
            ? root
            : root.querySelector("[data-wayfinder-equipment-virtual-list]");
        const stepId = list?.dataset.stepId;
        if (!list || !stepId || !this.#isCurrentEquipmentResultList(list))
            return false;
        const pending = this.#equipmentResultWindowState(stepId).pending;
        if (!pending || !sameStartingEquipmentResultWindow(pending, target))
            return false;
        coverEquipmentResultViewport({
            list,
            total: Number(list.dataset.totalResults),
            measurements: this.#equipmentResultMeasurements(stepId),
            pending: true,
        });
        this.#equipmentScheduledRenderIntent = "window";
        this.#equipmentSearchScheduler.schedule(stepId, this.#equipmentSearchByStepId.get(stepId) ?? "");
        return true;
    }
    #recoverEquipmentResultWindowAfterFailure(stepId) {
        const state = this.#equipmentResultWindowState(stepId);
        if (!state.pending)
            return;
        const recovery = recoverStartingEquipmentResultWindowAfterFailure(state);
        this.#equipmentResultWindowStateByStepId.set(stepId, recovery.state);
        const root = this.element;
        if (recovery.scheduled &&
            root instanceof HTMLElement &&
            this.#startEquipmentResultWindowRender(root, recovery.scheduled)) {
            return;
        }
        const recoveryFocusStepId = this.#pendingEquipmentListFocusStepId === stepId ? stepId : undefined;
        const recoveryEdgeFocus = this.#pendingEquipmentWindowEdgeFocus ?? undefined;
        this.#cancelEquipmentResultWindowRequests(stepId, recoveryFocusStepId, false, recoveryEdgeFocus);
        void this.render({
            wayfinderEquipmentRecoveryEdgeFocus: recoveryEdgeFocus,
            wayfinderEquipmentRecoveryFocusStepId: recoveryFocusStepId,
        }).catch((error) => {
            console.error("PF2E Wayfinder failed to recover the equipment result window", error);
        });
    }
    #isCurrentEquipmentResultList(list) {
        const root = this.element;
        const stepId = list.dataset.stepId;
        const session = this.#equipmentRenderSession;
        if (!list.isConnected ||
            !(root instanceof HTMLElement) ||
            !root.contains(list) ||
            !stepId ||
            !session ||
            session.pane.stepId !== stepId) {
            return false;
        }
        const viewRevision = Number(list.dataset.wayfinderViewRevision);
        const sourceRevision = Number(list.dataset.wayfinderSourceRevision);
        const criteriaRevision = Number(list.dataset.wayfinderCriteriaRevision);
        const resultOffset = Number(list.dataset.resultOffset);
        if (viewRevision !== session.viewRevision ||
            sourceRevision !== session.identity.sourceRevision ||
            criteriaRevision !== this.#equipmentCriteriaRevision(stepId) ||
            resultOffset !== session.pane.catalogue.resultOffset ||
            list.dataset.wayfinderRenderedQuery !== (this.#equipmentSearchByStepId.get(stepId) ?? "")) {
            return false;
        }
        return (this.#equipmentSearchScheduler.viewRevision === session.viewRevision ||
            this.#equipmentResultWindowState(stepId).pending !== null);
    }
    #equipmentResultMeasurements(stepId) {
        let measurements = this.#equipmentResultMeasurementsByStepId.get(stepId);
        if (!measurements) {
            measurements = {
                estimatedRowPx: STARTING_EQUIPMENT_RESULT_WINDOW.initialRowHeightPx,
                measuredRows: new Map(),
                lastScrollTopPx: 0,
            };
            this.#equipmentResultMeasurementsByStepId.set(stepId, measurements);
        }
        return measurements;
    }
    #toggleStartingEquipmentFilter(stepId, filterKey, value) {
        const current = this.#equipmentFiltersByStepId.get(stepId) ?? {};
        const defaultOnValue = filterKey === "availability" ? "available" : filterKey === "titan-mauler" ? "eligible" : null;
        const selected = new Set(current[filterKey] ?? (defaultOnValue ? [defaultOnValue] : []));
        if (selected.has(value))
            selected.delete(value);
        else
            selected.add(value);
        this.#equipmentFiltersByStepId.set(stepId, {
            ...current,
            [filterKey]: [...selected].sort((left, right) => left.localeCompare(right)),
        });
        this.#resetEquipmentResultWindow(stepId);
        this.#equipmentScheduledRenderIntent = "facet";
        this.#equipmentSearchScheduler.schedule(stepId, this.#equipmentSearchByStepId.get(stepId) ?? "", "immediate");
    }
    #setStartingEquipmentLevelRange(stepId, minimum, maximum) {
        const current = this.#equipmentFiltersByStepId.get(stepId) ?? {};
        this.#equipmentFiltersByStepId.set(stepId, { ...current, level: [`${minimum}:${maximum}`] });
        this.#resetEquipmentResultWindow(stepId);
        this.#equipmentScheduledRenderIntent = "facet";
        this.#equipmentSearchScheduler.schedule(stepId, this.#equipmentSearchByStepId.get(stepId) ?? "", "immediate");
    }
    #clearStartingEquipmentFilters(stepId) {
        const pane = this.#equipmentRenderSession?.pane;
        // An empty selection overrides the default without leaving an "all" value that wins on the next toggle.
        this.#equipmentFiltersByStepId.set(stepId, {
            availability: [],
            ...(pane?.stepId === stepId && pane.titanMauler.required && !pane.titanMauler.selected
                ? { "titan-mauler": [] }
                : {}),
        });
    }
    #toggleStartingEquipmentFilterPanel(stepId, filterKey) {
        if (this.#equipmentFilterPanelByStepId.get(stepId) === filterKey) {
            this.#equipmentFilterPanelByStepId.delete(stepId);
        }
        else {
            this.#equipmentFilterPanelByStepId.set(stepId, filterKey);
        }
        this.#cancelEquipmentResultWindowRequests(stepId);
        this.#equipmentScheduledRenderIntent = "facet";
        this.#equipmentSearchScheduler.schedule(stepId, this.#equipmentSearchByStepId.get(stepId) ?? "", "immediate");
    }
    #restoreEquipmentSourceSearchFocus(root) {
        const pending = this.#pendingEquipmentSourceSearchFocus;
        if (!pending)
            return;
        const input = root.querySelector(`[data-wayfinder-equipment-${pending.filterKey}-search][data-step-id="${pending.stepId}"]`);
        if (input) {
            input.focus();
            const cursor = Math.min(pending.cursor, input.value.length);
            input.setSelectionRange(cursor, cursor);
        }
        this.#pendingEquipmentSourceSearchFocus = null;
    }
    async #chooseOption(stepId, rawValue) {
        this.#statusNote = null;
        const snapshot = inspectActor(this.actor);
        const draft = this.#requireDraft();
        const { plan, projection } = await this.#editingRevision(snapshot, draft);
        const invalidation = this.#selectionInvalidationService(draft);
        const step = plan.steps.find((entry) => entry.id === stepId);
        if (!step) {
            return null;
        }
        return chooseSelectionOption(this.#selectionCommandState(draft), step, rawValue, {
            resolveSelection: async (value, selectionStep) => {
                const optionContext = await projection.optionContext(selectionStep);
                return resolveSelection(value, withRestrictedSpellRarityAccess(selectionStep, getSpellRarityCeilingSetting(), this.#spellRarityAccessGranted(draft, selectionStep)), optionContext);
            },
            hasDuplicateDraftSelection: (selection) => hasDuplicateDraftSelection(draft, selection),
            resolveSelectionTraits: (selection) => resolveSelectionTraits(selection, {
                fetchSelectionDocument: projection.fetchSelectionDocument,
                extractDocumentSlug,
            }),
            resolveSelectionSlug: (selection) => resolveSelectionSlug(selection, {
                fetchSelectionDocument: projection.fetchSelectionDocument,
                extractDocumentSlug,
            }),
            resolveSelectionClassHasSpellcasting: (selection) => resolveSelectionClassHasSpellcasting(selection, {
                fetchSelectionDocument: projection.fetchSelectionDocument,
                extractDocumentSlug,
            }),
            invalidateSelection: invalidation.invalidateSelection,
            invalidateSelectionsByPrefix: invalidation.invalidateSelectionsByPrefix,
            invalidateSingletonChoicesBySource: invalidation.invalidateSingletonChoicesBySource,
            invalidateGrantSelectionsBySource: invalidation.invalidateGrantSelectionsBySource,
            invalidateGrantSelectionsByDependency: invalidation.invalidateGrantSelectionsByDependency,
            invalidateFlagChoicesBySource: invalidation.invalidateFlagChoicesBySource,
            invalidateFlagChoicesByDependency: invalidation.invalidateFlagChoicesByDependency,
            invalidateCampaignFeatSelectionsByFeatType: invalidation.invalidateCampaignFeatSelectionsByFeatType,
            invalidateClassChoicesByDependency: invalidation.invalidateClassChoicesByDependency,
            invalidateBranchSelectionsByDependency: invalidation.invalidateBranchSelectionsByDependency,
            invalidateSpellChoicesByDependency: invalidation.invalidateSpellChoicesByDependency,
            invalidateOrphanedSpellChoices: invalidation.invalidateOrphanedSpellChoices,
            resetAncestryBoostDraft: () => this.#resetAncestryBoostDraft(),
            resetBackgroundBoostDraft: () => this.#resetBackgroundBoostDraft(),
            resetClassBoostDraft: () => this.#resetClassBoostDraft(),
        });
    }
    #rememberInteractiveState(searchInput) {
        const root = this.element;
        if (!(root instanceof HTMLElement)) {
            return;
        }
        for (const scrollable of root.querySelectorAll("[data-wayfinder-scroll-id]")) {
            const scrollId = scrollable.dataset.wayfinderScrollId;
            if (!scrollId) {
                continue;
            }
            this.#scrollById.set(scrollId, scrollable.scrollTop);
        }
        const activeSearch = searchInput ?? root.querySelector("[data-wayfinder-search]:focus");
        const stepId = activeSearch?.dataset.stepId;
        if (!activeSearch || !stepId) {
            this.#pendingSearchFocus = null;
            return;
        }
        this.#pendingSearchFocus = {
            stepId,
            cursor: activeSearch.selectionStart ?? activeSearch.value.length,
        };
    }
    #selectSkillIncrease(stepId, slug) {
        this.#statusNote = null;
        if (toggleSkillIncreaseSelection(this.#draftAdjustmentState(), stepId, slug)) {
            this.render(false);
        }
    }
    async #selectTrainingRule(stepId, key, slug) {
        this.#statusNote = null;
        const step = await this.#findPlanStepBySlotId(stepId);
        if (setTrainingRuleSelection(this.#draftAdjustmentState(), stepId, key, slug)) {
            const invalidated = await this.#invalidateGrantChoicesForTrainingRule(step, key);
            if (invalidated.length > 0) {
                this.#statusNote = "Skill training changed. Wayfinder marked dependent granted choices for review.";
            }
            this.render(false);
        }
    }
    async #invalidateGrantChoicesForTrainingRule(step, key) {
        if (step?.kind !== "skill-training") {
            return [];
        }
        const choice = step.training.choiceRules.find((entry) => entry.key === key);
        const sourceUuid = choice?.persistence?.sourceUuid;
        if (!sourceUuid) {
            return [];
        }
        const invalidation = this.#selectionInvalidationService();
        return invalidation.invalidateGrantSelectionsBySourceUuid(sourceUuid);
    }
    async #setTrainingLore(stepId, key, value) {
        this.#statusNote = null;
        const step = await this.#findPlanStepBySlotId(stepId);
        if (setTrainingLoreSelection(this.#draftAdjustmentState(), step ?? null, key, value)) {
            this.render(false);
        }
    }
    async #selectSingletonChoice(stepId, value) {
        this.#statusNote = null;
        const step = await this.#findPlanStepBySlotId(stepId);
        return selectSingletonChoiceValue(this.#selectionCommandState(), step ?? null, value, {
            buildPlan: async () => (await this.#editingRevision()).plan,
        });
    }
    async #toggleLanguageChoice(stepId, value) {
        this.#statusNote = null;
        const step = await this.#findPlanStepBySlotId(stepId);
        return toggleLanguageChoiceValue(this.#selectionCommandState(), step ?? null, value);
    }
    async #selectClassChoice(stepId, value) {
        this.#statusNote = null;
        const invalidation = this.#selectionInvalidationService();
        const step = await this.#findPlanStepBySlotId(stepId);
        return selectClassChoiceValue(this.#selectionCommandState(), step ?? null, value, {
            invalidateSelectionsByPrefix: invalidation.invalidateSelectionsByPrefix,
            invalidateBranchSelectionsByDependency: invalidation.invalidateBranchSelectionsByDependency,
            invalidateClassChoicesBySourceChoice: invalidation.invalidateClassChoicesBySourceChoice,
            invalidateGrantSelectionsBySource: invalidation.invalidateGrantSelectionsBySource,
            invalidateFlagChoicesBySource: invalidation.invalidateFlagChoicesBySource,
            invalidateSpellChoicesByDependency: invalidation.invalidateSpellChoicesByDependency,
        });
    }
    async #selectClassArchetype(stepId, value) {
        this.#statusNote = null;
        const invalidation = this.#selectionInvalidationService();
        const step = await this.#findPlanStepBySlotId(stepId);
        return selectClassArchetypeValue(this.#selectionCommandState(), step ?? null, value, {
            invalidateSelection: invalidation.invalidateSelection,
            invalidateSelectionsByPrefix: invalidation.invalidateSelectionsByPrefix,
            invalidateGrantSelectionsBySource: invalidation.invalidateGrantSelectionsBySource,
            invalidateFlagChoicesBySource: invalidation.invalidateFlagChoicesBySource,
        });
    }
    async #setSpellChoice(stepId, rawValue, intent) {
        this.#statusNote = null;
        const draft = this.#requireDraft();
        const snapshot = inspectActor(this.actor);
        const { plan, projection } = await this.#editingRevision(snapshot, draft);
        const step = plan.steps.find((entry) => entry.id === stepId) ?? null;
        return setSpellChoiceSelection(this.#selectionCommandState(draft), step ?? null, rawValue, intent, {
            resolveSelection: async (value, selectionStep) => {
                const optionContext = await projection.optionContext(selectionStep);
                return resolveSelection(value, withRestrictedSpellRarityAccess(selectionStep, getSpellRarityCeilingSetting(), this.#spellRarityAccessGranted(draft, selectionStep)), optionContext);
            },
            selectionExistsOnActor: (selection, selectionStep) => {
                if (selectionStep.kind !== "spell-choice") {
                    return false;
                }
                const entry = findSpellcastingEntryForChoice(this.actor, selectionStep.spellChoice);
                const entryId = typeof entry?.id === "string" ? entry.id : null;
                const normalizedUuid = selection.uuid.trim().toLowerCase();
                return (!!entryId &&
                    listActorItems(this.actor).some((item) => item?.type === "spell" &&
                        sourceIdOf(item)?.trim().toLowerCase() === normalizedUuid &&
                        actorItemLocationId(item) === entryId));
            },
            destinationKeyForSlotId: (slotId) => {
                const spellStep = plan.steps.find((candidate) => candidate.slotId === slotId);
                return spellStep?.kind === "spell-choice" ? spellStep.spellChoice.destination.key : null;
            },
        });
    }
    async #toggleSpellRarityAccess(stepId) {
        this.#statusNote = null;
        const draft = this.#requireDraft();
        const { plan } = await this.#editingRevision(inspectActor(this.actor), draft);
        const step = plan.steps.find((entry) => entry.id === stepId);
        if (!step) {
            return;
        }
        const worldRarityCeiling = getSpellRarityCeilingSetting();
        const evaluation = evaluateSpellRarityAttestation(this.actor.id, draft, step, worldRarityCeiling);
        if (evaluation.granted) {
            if ((draft.spellChoices[step.slotId] ?? []).length > 0) {
                ui.notifications.warn("Clear the spells chosen for this step before removing its player attestation.");
                return;
            }
            delete draft.spellRarityAttestations[step.slotId];
            this.#statusNote = "The restricted-spell player attestation was removed.";
            this.render(false);
            return;
        }
        if (!canGrantRestrictedSpellRarityAccess(step, worldRarityCeiling)) {
            if (evaluation.attestation) {
                delete draft.spellRarityAttestations[step.slotId];
                this.#statusNote = "The obsolete restricted-spell player attestation was removed.";
                this.render(false);
            }
            return;
        }
        const input = await requestSpellRarityAttestationInput();
        if (!input)
            return;
        const currentUser = game.user;
        if (!currentUser?.id || !currentUser.name) {
            ui.notifications.warn("Wayfinder could not identify the user recording this player attestation.");
            return;
        }
        try {
            draft.spellRarityAttestations[step.slotId] = createSpellRarityAttestation({
                actorId: this.actor.id,
                step,
                targetLevel: draft.targetLevel,
                worldRarityCeiling,
                claimedBasis: input.claimedBasis,
                reason: input.reason,
                authorUserId: currentUser.id,
                authorName: currentUser.name,
                attestedAt: new Date().toISOString(),
            });
        }
        catch (error) {
            console.error("PF2E Wayfinder could not record the restricted-spell player attestation", error);
            ui.notifications.warn("Write a reason before saving this note.");
            return;
        }
        this.#statusNote =
            "Restricted spell rarities are available through a player attestation. This is not GM authorization.";
        this.render(false);
    }
    async #removeSpellRarityAttestation(stepId) {
        this.#statusNote = null;
        const draft = this.#requireDraft();
        const { plan } = await this.#editingRevision(inspectActor(this.actor), draft);
        const step = plan.steps.find((entry) => entry.id === stepId);
        if (!step)
            return;
        const attestation = draft.spellRarityAttestations[step.slotId];
        if (!attestation)
            return;
        const evaluation = evaluateSpellRarityAttestation(this.actor.id, draft, step, getSpellRarityCeilingSetting());
        if (evaluation.granted && (draft.spellChoices[step.slotId] ?? []).length > 0) {
            ui.notifications.warn("Clear the spells chosen for this step before removing its player attestation.");
            return;
        }
        delete draft.spellRarityAttestations[step.slotId];
        this.#statusNote = "The restricted-spell player attestation was removed.";
        this.render(false);
    }
    async #toggleTrainingSkill(stepId, slug) {
        this.#statusNote = null;
        const step = await this.#findPlanStepBySlotId(stepId);
        if (toggleTrainingSkillSelection(this.#draftAdjustmentState(), step ?? null, slug)) {
            await this.#syncDependentChoicesAfterBuildChange();
            this.render(false);
        }
    }
    async #toggleAncestryMode() {
        const { projection } = await this.#editingRevision();
        const effectiveBuildState = await projection.effectiveBuildState();
        this.#statusNote = null;
        if (toggleAncestryMode(this.#draftAdjustmentState(), effectiveBuildState.ancestry?.mode ?? null)) {
            await this.#syncDependentChoicesAfterBuildChange();
            this.render(false);
        }
    }
    async #toggleVoluntaryEnabled() {
        this.#statusNote = null;
        if (toggleVoluntaryEnabled(this.#draftAdjustmentState())) {
            await this.#syncDependentChoicesAfterBuildChange();
            this.render(false);
        }
    }
    async #toggleVoluntaryLegacy() {
        this.#statusNote = null;
        if (toggleVoluntaryLegacy(this.#draftAdjustmentState())) {
            await this.#syncDependentChoicesAfterBuildChange();
            this.render(false);
        }
    }
    async #toggleBoostChoice(stepId, section, attribute) {
        this.#statusNote = null;
        const step = await this.#findPlanStepBySlotId(stepId);
        if (!step) {
            return;
        }
        const { projection } = await this.#editingRevision();
        const effectiveBuildState = await projection.effectiveBuildState();
        if (toggleBoostChoice(this.#draftAdjustmentState(), effectiveBuildState, step, section, attribute)) {
            await this.#syncDependentChoicesAfterBuildChange();
            this.render(false);
        }
    }
    async #toggleVoluntaryChoice(stepId, attribute, choiceKind) {
        this.#statusNote = null;
        const { projection } = await this.#editingRevision();
        const effectiveBuildState = await projection.effectiveBuildState();
        if (toggleVoluntaryChoice(this.#draftAdjustmentState(), effectiveBuildState.ancestry, stepId, attribute, choiceKind)) {
            await this.#syncDependentChoicesAfterBuildChange();
            this.render(false);
        }
    }
    async #syncDependentChoicesAfterBuildChange() {
        const { plan, projection } = await this.#editingRevision();
        const effectiveBuildState = await projection.effectiveBuildState();
        const baseSkillRanks = inspectActor(this.actor).skillRanks;
        const trainingChanged = await synchronizeDependentSkillTrainingChoices({
            actorDocuments: listActorItems(this.actor),
            state: this.#draftAdjustmentState(),
            steps: plan.steps,
            baseSkillRanks,
            resolveDocument: projection.resolveDocument,
            resolveSelectionDocument: projection.fetchSelectionDocument,
            localize: (value) => game.i18n.localize(value),
        });
        const languageChanged = syncLanguageChoiceSelections(this.#draftAdjustmentState(), effectiveBuildState, plan.steps);
        const spellAttestationsChanged = (await this.#selectionInvalidationService().invalidateOrphanedSpellChoices()).length > 0;
        if (spellAttestationsChanged) {
            this.#statusNote =
                "Wayfinder removed a player spell attestation whose subject is no longer in the projected build.";
        }
        else if (trainingChanged && languageChanged) {
            this.#statusNote =
                "Wayfinder marked drafted skill training and language choices for review after the projected build changed.";
        }
        else if (trainingChanged) {
            this.#statusNote =
                "Wayfinder marked drafted skill training choices for review after the projected build changed.";
        }
        else if (languageChanged) {
            this.#statusNote = "Wayfinder marked drafted language choices for review after the projected build changed.";
        }
        this.#statusNote = (await this.#synchronizeTitanMaulerLine()) ?? this.#statusNote;
        if (this.#requireDraft().acquisition) {
            const current = trainingChanged || languageChanged || spellAttestationsChanged ? (await this.#editingRevision()).plan : plan;
            await this.#synchronizeNativeClassGrantAuthority(current.steps);
        }
    }
    #abilityLabel(attribute) {
        const abilities = getPf2eConfig()?.abilities;
        return game.i18n.localize(abilities?.[attribute] ?? attribute.toUpperCase());
    }
    async #resolveDraftOrActorDocument(itemType, draft = this.#requireDraft()) {
        return getEffectiveSingletonDocument(this.actor, draft, itemType);
    }
    async #resolveDraftOrActorArcaneSchoolDocument(draft, projection) {
        const draftSelection = Object.values(draft.branchSelections).find((selection) => isWizardArcaneSchoolSlotId(selection.slotId));
        if (draftSelection) {
            return projection.fetchSelectionDocument(draftSelection);
        }
        return listActorItems(this.actor).find(isWizardArcaneSchoolItem) ?? null;
    }
    #selectionInvalidationService(draft = this.#requireDraft()) {
        return createSelectionInvalidationService({
            draft,
            previewValueByStepId: this.#previewValueByStepId,
            pickerFiltersByStepId: this.#pickerFiltersByStepId,
            recentlyInvalidatedStepIds: this.#recentlyInvalidatedStepIds,
            scrollById: this.#scrollById,
        }, {
            buildPlan: async () => (await this.#editingRevision(inspectActor(this.actor), draft)).plan,
            resetAncestryBoostDraft: () => this.#resetAncestryBoostDraft(),
            resetBackgroundBoostDraft: () => this.#resetBackgroundBoostDraft(),
            resetClassBoostDraft: () => this.#resetClassBoostDraft(),
        });
    }
    #resetAncestryBoostDraft() {
        const draft = this.#requireDraft().boosts.ancestry;
        const hadValues = draft.mode !== "standard" ||
            draft.modeTouched ||
            Object.values(draft.selectedBoosts).some((value) => value !== null) ||
            draft.alternateBoosts.length > 0 ||
            draft.voluntary.touched ||
            draft.voluntary.enabled ||
            draft.voluntary.flaws.length > 0 ||
            !!draft.voluntary.boost;
        draft.modeTouched = false;
        draft.mode = "standard";
        draft.selectedBoosts = {};
        draft.alternateBoosts = [];
        draft.voluntary = {
            touched: false,
            enabled: false,
            legacy: false,
            boost: null,
            flaws: [],
        };
        return hadValues;
    }
    #resetBackgroundBoostDraft() {
        const draft = this.#requireDraft().boosts.background;
        const hadValues = Object.values(draft.selectedBoosts).some((value) => value !== null);
        draft.selectedBoosts = {};
        return hadValues;
    }
    #resetClassBoostDraft() {
        const draft = this.#requireDraft().boosts.class;
        const hadValues = !!draft.keyAbility;
        draft.keyAbility = null;
        return hadValues;
    }
    #selectionCommandState(draft = this.#requireDraft()) {
        return {
            draft,
            previewValueByStepId: this.#previewValueByStepId,
            recentlyInvalidatedStepIds: this.#recentlyInvalidatedStepIds,
        };
    }
    #draftAdjustmentState(draft = this.#requireDraft()) {
        return {
            draft,
            recentlyInvalidatedStepIds: this.#recentlyInvalidatedStepIds,
        };
    }
    async #finalizeSelectionCommand(result, origin) {
        if (result.kind === "warning") {
            if (result.warning === "duplicate-selection") {
                ui.notifications.warn(game.i18n.localize("wayfinder-pf2e.Notifications.DuplicateSelections"));
            }
            else if (result.warning === "language-choice-full") {
                ui.notifications.warn("This language step is already full. Remove one before adding another.");
            }
            return;
        }
        if (result.kind !== "changed") {
            return;
        }
        this.#statusNote = result.statusNote;
        await this.#syncDependentChoicesAfterBuildChange();
        if (result.shouldAdvance) {
            if (await this.#navigation.advance(origin))
                this.#pendingActiveStepVisibility = true;
        }
        // Old toggle controls still express the previous state until the replacement is mounted.
        if (result.shouldAdvance || result.shouldRender) {
            await this.render(false);
        }
    }
    async #synchronizeNativeClassGrantAuthority(steps, isCurrent) {
        const draft = this.#requireDraft();
        const acquisition = draft.acquisition;
        if (!acquisition || hasApplyRecoveryState(draft))
            return false;
        const fingerprint = draftFingerprint(draft);
        const result = await synchronizeNativeClassGrantAuthority({ actor: this.actor, draft: cloneData(draft), steps });
        if (!result.changed ||
            !result.acquisition ||
            this.#draftPersistence.conflicted ||
            this.#requireDraft() !== draft ||
            draft.acquisition !== acquisition ||
            (isCurrent && !isCurrent()) ||
            draftFingerprint(draft) !== fingerprint)
            return false;
        draft.acquisition = result.acquisition;
        this.#statusNote = localizeAcquisition(result.reason === "verification-failed"
            ? "wayfinder-pf2e.StartingEquipment.Status.NativeGrantVerificationFailed"
            : "wayfinder-pf2e.StartingEquipment.Status.NativeGrantBuildChanged");
        return true;
    }
    async #synchronizeTitanMaulerLine() {
        const draft = this.#requireDraft();
        const acquisition = draft.acquisition;
        if (!acquisition)
            return null;
        const expectedDraftFingerprint = draftFingerprint(draft);
        const result = await getFoundryEquipmentAcquisitionRuntime().synchronizeTitanMaulerLine({
            actor: this.actor,
            characterDraft: draft,
            acquisition,
        });
        if (this.#requireDraft() !== draft ||
            !commitTitanMaulerLineSynchronization({
                draft,
                expectedAcquisition: acquisition,
                expectedDraftFingerprint,
                currentDraftFingerprint: draftFingerprint(draft),
                result,
            })) {
            return null;
        }
        switch (result.reason) {
            case "build-changed":
                return localizeAcquisition("wayfinder-pf2e.StartingEquipment.Status.TitanBuildChanged");
            case "size-changed":
                return localizeAcquisition("wayfinder-pf2e.StartingEquipment.Status.TitanSizeChanged");
            case "source-changed":
                return localizeAcquisition("wayfinder-pf2e.StartingEquipment.Status.TitanSourceChanged");
            case "verification-failed":
                return localizeAcquisition("wayfinder-pf2e.StartingEquipment.Status.TitanVerificationFailed");
            default:
                return null;
        }
    }
    async #evaluateStep(step, effectiveBuildState, draft = this.#requireDraft(), steps, skillRanks, skillProgression, recentlyInvalidatedStepIds = this.#recentlyInvalidatedStepIds, projection) {
        const buildState = effectiveBuildState ?? (await getEffectiveBuildState(this.actor, draft));
        const evaluation = await evaluateWayfinderStep(step, draft, recentlyInvalidatedStepIds, buildState, skillProgression);
        if (step.kind !== "spell-choice") {
            return evaluation;
        }
        const attestation = evaluateSpellRarityAttestation(this.actor.id, draft, step, getSpellRarityCeilingSetting());
        if (attestation.state === "unresolved" || attestation.state === "stale") {
            const message = attestation.state === "unresolved"
                ? `${step.title}: review the migrated restricted-spell player attestation before Apply.`
                : `${step.title}: re-record or remove the stale restricted-spell player attestation.`;
            return {
                state: "invalid",
                complete: false,
                status: "Review player attestation",
                issue: {
                    code: "access-attestation",
                    stepId: step.id,
                    slotId: step.slotId,
                    title: step.title,
                    message,
                },
            };
        }
        if (evaluation.complete && steps && skillRanks) {
            for (const selection of draft.spellChoices[step.slotId] ?? []) {
                if (!(await this.#validateSelectionEligibility(selection, step, draft, steps, skillRanks, undefined, skillProgression, projection))) {
                    return {
                        state: "invalid",
                        complete: false,
                        status: "Selected spell no longer eligible",
                        issue: {
                            code: "selection-ineligible",
                            stepId: step.id,
                            slotId: step.slotId,
                            title: step.title,
                            message: `${step.title}: a selected spell no longer satisfies the current source, rank, or access policy.`,
                        },
                    };
                }
            }
        }
        return evaluation;
    }
    #isTrainingStepComplete(step) {
        return step.kind === "skill-training" && isTrainingStepCompleteFromDraft(step, this.#requireDraft());
    }
    async #adjustTargetLevel(delta) {
        const snapshot = inspectActor(this.actor);
        const draft = this.#requireDraft();
        const result = await requestDraftTargetLevel(draft, snapshot.level, delta, {
            buildPlan: (candidate) => this.#buildPlan(snapshot, candidate),
            confirm: confirmTargetLevelChange,
            isCurrent: () => this.#allowDraftMutation() && this.#draft === draft && inspectActor(this.actor).level === snapshot.level,
            invalidate: this.#selectionInvalidationService(draft).invalidateSelection,
        });
        if (result === "unchanged")
            return;
        this.#statusNote =
            result === "removed-spells" ? game.i18n.localize("wayfinder-pf2e.App.TargetSpellsRemoved") : null;
        this.#pendingActiveStepVisibility = true;
        if (this.element?.querySelector("[data-wayfinder-target-level]:focus")) {
            this.#pendingControlFocusId = "target-level";
        }
        this.render(false);
    }
    async #saveDraft() {
        if (this.#reconcileLiveRecoveryDraft() === "conflict") {
            this.render(false);
            return;
        }
        try {
            this.#draftPersistence.schedule(this.#requireDraft(), { force: true });
            if (this.#draftPersistence.state.phase === "error") {
                await this.#draftPersistence.retry();
            }
            else {
                await this.#draftPersistence.flush();
            }
            ui.notifications.info(game.i18n.localize("wayfinder-pf2e.Notifications.SavedDraft"));
        }
        catch (error) {
            console.error("PF2E Wayfinder failed to save draft", error);
            ui.notifications.error(draftSaveErrorMessage(this.#draftPersistence.state));
        }
        this.render(false);
    }
    async #retryDraftSave() {
        if (this.#reconcileLiveRecoveryDraft() === "conflict") {
            this.render(false);
            return;
        }
        try {
            this.#draftPersistence.schedule(this.#requireDraft());
            await this.#draftPersistence.retry();
            ui.notifications.info(game.i18n.localize("wayfinder-pf2e.Notifications.SavedDraft"));
        }
        catch (error) {
            console.error("PF2E Wayfinder failed to retry draft save", error);
            ui.notifications.error(draftSaveErrorMessage(this.#draftPersistence.state));
        }
        this.render(false);
    }
    #draftDidChange() {
        const draft = this.#requireDraft();
        if (draft.acquisition?.currencyConvergenceWitness) {
            draft.acquisition = { ...draft.acquisition, currencyConvergenceWitness: null };
        }
        draft.applyAttemptStepIds = [];
        draft.applyCompletedStepIds = [];
        draft.applyRecoveryActorUpdate = {};
        draft.applySpellRarityAttestations = [];
        this.#draftPersistence.schedule(draft);
        this.#patchDraftSaveStatus(this.#draftPersistence.state);
    }
    #allowDraftMutation() {
        if (this.#draftPersistence.conflicted) {
            ui.notifications.warn(game.i18n.localize("wayfinder-pf2e.App.DraftConflict"));
            return false;
        }
        if (this.#reconcileLiveRecoveryDraft() === "conflict") {
            this.render(false);
            return false;
        }
        if (!hasApplyRecoveryState(this.#requireDraft())) {
            return true;
        }
        const message = localizeAcquisition("wayfinder-pf2e.StartingEquipment.Apply.RecoveryLocked");
        this.#setStartingEquipmentFailure(message);
        ui.notifications.warn(message);
        this.render(false);
        return false;
    }
    #reconcileLiveRecoveryDraft(defaultTargetLevel = inspectActor(this.actor).level) {
        if (this.#draftPersistence.conflicted)
            return "conflict";
        const liveDraft = normalizeDraft(this.actor.getFlag(MODULE_ID, "draft"), defaultTargetLevel);
        if (!hasApplyRecoveryState(liveDraft) || JSON.stringify(liveDraft) === JSON.stringify(this.#draft)) {
            return "none";
        }
        const decision = decideExternalDraftRefresh({
            localDraft: this.#draft,
            liveDraft,
            currentLevel: defaultTargetLevel,
            saveState: this.#draftPersistence.state,
            lifecycleBusy: this.#semanticCommands.busy,
        });
        if (decision === "acknowledge") {
            this.#draftWriteGuard.acceptCurrent(liveDraft);
            return decision;
        }
        if (decision === "adopt") {
            this.#invalidatePlanning();
            this.#draft = liveDraft;
            this.#draftWriteGuard.acceptCurrent(liveDraft);
            this.#draftPersistence.reset(liveDraft);
            return decision;
        }
        if (this.#draftPersistence.state.phase === "error")
            this.#checkExternalConflict(liveDraft);
        this.#setStartingEquipmentFailure(localizeAcquisition("wayfinder-pf2e.StartingEquipment.Apply.RecoveryConflict"));
        return "conflict";
    }
    #queueExternalDraftRefresh() {
        const queued = this.#semanticCommands.enqueue(async () => this.#refreshPersistedDraft());
        if (queued !== null) {
            void queued.catch((error) => {
                console.error("PF2E Wayfinder failed to reconcile an externally updated draft", error);
            });
        }
    }
    async #refreshPersistedDraft() {
        let deferredOnce = false;
        while (true) {
            if (this.#draftPersistence.conflicted)
                return;
            const currentLevel = inspectActor(this.actor).level;
            const liveDraft = readPersistedDraftSnapshot(this.actor, currentLevel);
            const decision = decideExternalDraftRefresh({
                localDraft: this.#draft,
                liveDraft,
                currentLevel,
                saveState: this.#draftPersistence.state,
                lifecycleBusy: this.#semanticCommands.barrierActive,
            });
            if (decision === "defer" && !deferredOnce) {
                deferredOnce = true;
                await this.#draftPersistence.flush().catch(() => undefined);
                continue;
            }
            if (decision === "acknowledge") {
                this.#draftWriteGuard.acceptCurrent(liveDraft);
                return;
            }
            if (decision === "conflict" || decision === "defer") {
                if (this.#draftPersistence.state.phase !== "saving")
                    this.#checkExternalConflict(liveDraft);
                return;
            }
            this.#adoptPersistedDraft(liveDraft, currentLevel);
            this.#statusNote = "Draft refreshed from another client.";
            await this.#renderAdoptedDraft();
            return;
        }
    }
    #checkExternalConflict(liveDraft) {
        try {
            this.#draftWriteGuard.assertCurrent(liveDraft);
        }
        catch (error) {
            if (!(error instanceof WayfinderDraftWriteConflictError))
                throw error;
            this.#draftPersistence.reportConflict(error);
        }
    }
    #invalidatePlanning() {
        actorRenderFoundationCache.invalidate(this.actor);
        this.#cachedRenderPlan = null;
    }
    #adoptPersistedDraft(liveDraft, currentLevel) {
        this.#draftControls.retire(this.element);
        this.#draft = liveDraft ?? createEmptyDraft(currentLevel);
        this.#draftWriteGuard.acceptCurrent(liveDraft);
        this.#draftPersistence.reset(this.#draft);
        this.#invalidatePlanning();
        this.#activeStepId = null;
        this.#searchByStepId.clear();
        this.#pickerFiltersByStepId.clear();
        this.#pickerTraitSearch.clear();
        this.#openPickerFilterMenu = null;
        this.#previewValueByStepId.clear();
        this.#recentlyInvalidatedStepIds.clear();
        this.#statusErrorMessage = null;
    }
    async #renderAdoptedDraft() {
        try {
            await this.render({ wayfinderReloadedDraft: true });
        }
        catch (error) {
            console.error("PF2E Wayfinder could not display the reloaded draft", error);
            ui.notifications.error(game.i18n.localize("wayfinder-pf2e.App.DraftReloadRenderFailed"));
        }
    }
    #onDraftSaveStateChange(state) {
        if (state.phase === "error" && this.#lastDraftSavePhase !== "error") {
            ui.notifications.error(draftSaveErrorMessage(state));
        }
        this.#lastDraftSavePhase = state.phase;
        this.#patchDraftSaveStatus(state);
    }
    #patchDraftSaveStatus(state) {
        if (this.#draftControls.pending)
            return;
        const root = this.element;
        if (!(root instanceof HTMLElement)) {
            return;
        }
        const view = buildDraftSaveView(state);
        const status = root.querySelector("[data-wayfinder-save-status]");
        if (status) {
            status.hidden = !view.visible;
            status.dataset.phase = view.phase;
            status.classList.remove("idle", "saving", "saved", "error");
            status.classList.add(view.phase);
            status.setAttribute("role", view.error ? "alert" : "status");
            status.setAttribute("aria-live", view.live);
            const message = status.querySelector("[data-wayfinder-save-message]");
            if (message) {
                message.textContent = view.message ?? game.i18n.localize(view.labelKey);
            }
            const icon = status.querySelector("i");
            if (icon) {
                icon.className = view.saving
                    ? "fa-solid fa-spinner fa-spin"
                    : view.saved
                        ? "fa-solid fa-circle-check"
                        : "fa-solid fa-triangle-exclamation";
            }
            const retry = status.querySelector(".footer-save-retry");
            if (retry) {
                retry.hidden = !view.retryable && !view.conflict;
                const action = view.conflict ? "review-draft-conflict" : "retry-draft-save";
                if (retry.dataset.wayfinderAction !== action) {
                    retry.dataset.wayfinderAction = action;
                    retry.textContent = game.i18n.localize(view.conflict ? "wayfinder-pf2e.App.DraftConflictReview" : "wayfinder-pf2e.App.DraftSaveRetry");
                }
            }
        }
        const footer = status?.parentElement;
        if (footer) {
            for (const button of footer.querySelectorAll("[data-wayfinder-action='clear-draft'], [data-wayfinder-action='save-draft']")) {
                button.disabled = view.conflict || this.#semanticCommands.barrierActive;
            }
        }
        const apply = root.querySelector("[data-wayfinder-action='apply-draft']");
        if (apply) {
            apply.disabled =
                apply.dataset.wayfinderReadinessReady !== "true" || view.error || this.#semanticCommands.barrierActive;
        }
    }
    async #applyDraft() {
        if (this.#draftPersistence.conflicted)
            return false;
        this.#statusNote = null;
        this.#statusErrorMessage = null;
        if (this.#reconcileLiveRecoveryDraft() === "conflict") {
            ui.notifications.warn(localizeAcquisition("wayfinder-pf2e.StartingEquipment.Apply.RecoveryConflict"));
            return false;
        }
        if (await this.#synchronizeNativeClassGrantAuthority((await this.#buildPlan()).steps))
            this.#draftDidChange();
        const draft = cloneData(this.#requireDraft());
        const applyCandidate = { value: null };
        let finalizedDespiteApplyError = false;
        let result;
        try {
            const snapshot = inspectActor(this.actor);
            const state = normalizeState(this.actor.getFlag(MODULE_ID, "state"));
            const acquisitionSmokeCheckpointHook = acquisitionSmokeCheckpointHookFor(this.actor, draft);
            const acquisitionSession = hasExecutableAcquisition(draft, state)
                ? this.#createAcquisitionExecutionSession(draft)
                : null;
            const plan = await this.#buildPlan(snapshot, draft);
            const steps = cloneData(plan.steps);
            const effectiveBuildState = await getEffectiveBuildState(this.actor, draft);
            const skillProgression = await compileSkillPaneProgression(draft, {
                actorDocuments: listActorItems(this.actor),
                baseSkillRanks: snapshot.skillRanks,
                steps,
                resolveDocument: (itemType) => this.#resolveDraftOrActorDocument(itemType, draft),
                resolveSelectionDocument: fetchSelectionDocument,
                localize: (value) => game.i18n.localize(value),
                mode: hasApplyRecoveryState(draft) ? "recovery" : "editing",
            });
            const spellRarityCeiling = getSpellRarityCeilingSetting();
            const recovering = hasApplyRecoveryState(draft);
            const computedSpellRarityAttestations = buildAppliedSpellRarityAttestations(this.actor.id, draft, recovering ? undefined : steps, recovering ? undefined : spellRarityCeiling);
            const appliedSpellRarityAttestations = recovering
                ? cloneData(draft.applySpellRarityAttestations)
                : computedSpellRarityAttestations;
            const spellRarityBlockers = (recovering
                ? listSpellRarityRecoveryProblems(this.actor.id, draft)
                : listSpellRarityAttestationProblems(this.actor.id, draft, steps, spellRarityCeiling)).map((problem) => ({
                code: "access-attestation",
                stepId: problem.stepId,
                slotId: problem.slotId,
                title: problem.title,
                message: problem.message,
            }));
            const physicalGrantBlockers = physicalGrantCoverageIssues(draft, steps);
            const validateSelectionEligibility = (selection, step) => this.#validateSelectionEligibility(selection, step, draft, steps, snapshot.skillRanks, this.#applySpellRarityCeiling(draft, step, recovering), skillProgression);
            result = await applyDraftLifecycle({
                actorName: this.actor.name,
                currentLevel: snapshot.level,
                draft,
                existingCompletedStepIds: state.completedStepIds,
                existingCharacterHistory: state.existingCharacterHistory,
                appliedSpellRarityAttestations,
                steps,
                evaluateStep: (step) => this.#evaluateStep(step, effectiveBuildState, draft, steps, snapshot.skillRanks, skillProgression),
                validateSelectionEligibility,
                additionalBlockers: [
                    ...spellRarityBlockers,
                    ...physicalGrantBlockers,
                    ...summonerSpellcastingCompatibilityIssues(listActorItems(this.actor), steps),
                ],
                acquisitionExecutionAvailable: acquisitionSession !== null,
                assertAcquisitionApplyAuthority: () => {
                    if (!draft.acquisition)
                        return;
                    assertEquipmentApplyAuthority({ actor: this.actor, acquisition: draft.acquisition });
                },
                reviewLines: buildSpellRarityAttestationReviewLines(appliedSpellRarityAttestations),
                confirmApply: confirmWayfinderApply,
                beforeApply: (applyAttemptDraft) => persistApplyCandidateIfCurrent({
                    actorSnapshot: snapshot,
                    stateSnapshot: state,
                    draftSnapshot: draft,
                    stepSnapshots: steps,
                    currentDraft: () => this.#draft,
                    inspectCurrentActor: () => inspectActor(this.actor),
                    readCurrentState: () => normalizeState(this.actor.getFlag(MODULE_ID, "state")),
                    buildCurrentSteps: async (currentSnapshot, currentDraft) => (await this.#buildPlan(currentSnapshot, currentDraft)).steps,
                }, async () => {
                    assertCanUseWayfinder(this.actor);
                    this.#draftPersistence.schedule(applyAttemptDraft, { force: true });
                    await this.#draftPersistence.pauseAndFlush();
                    const persistedApplyCandidate = readPersistedDraftSnapshot(this.actor, inspectActor(this.actor).level);
                    this.#draftWriteGuard.assertCurrent(persistedApplyCandidate);
                    if (!persistedApplyCandidate)
                        throw new WayfinderDraftWriteConflictError();
                    applyCandidate.value = cloneData(persistedApplyCandidate);
                }),
                applyDraftToActor: (buildFinalActorUpdate) => {
                    return applyDraftToActor(this.actor, draft, steps, {
                        beforePrepare: async () => {
                            this.#assertPersistedApplyCandidateCurrent();
                            await assertApplyCandidateCurrent({
                                actorSnapshot: snapshot,
                                stateSnapshot: state,
                                draftSnapshot: draft,
                                stepSnapshots: steps,
                                currentDraft: () => this.#draft,
                                inspectCurrentActor: () => inspectActor(this.actor),
                                readCurrentState: () => normalizeState(this.actor.getFlag(MODULE_ID, "state")),
                                buildCurrentSteps: async (currentSnapshot, currentDraft) => (await this.#buildPlan(currentSnapshot, currentDraft)).steps,
                            });
                        },
                        resolveFinalActorUpdate: (evidence) => buildFinalActorUpdate(normalizeState(this.actor.getFlag(MODULE_ID, "state")), evidence),
                        beforeFinalActorUpdate: () => this.#assertPersistedApplyCandidateCurrent(),
                        persistFinalActorUpdate: (actorUpdate) => updateActorWithPersistedDraftPrecondition(this.actor, actorUpdate, capturePersistedDraftPrecondition(this.actor, inspectActor(this.actor).level, this.#draftWriteGuard)),
                        validateActorAuthority: canUseWayfinder,
                        assertAcquisitionApplyAuthority: (actor, currentDraft) => {
                            if (!currentDraft.acquisition)
                                return;
                            assertEquipmentApplyAuthority({ actor, acquisition: currentDraft.acquisition });
                            const reviewed = currentDraft.acquisition.policySnapshot;
                            const current = getFoundryEquipmentAcquisitionRuntime().resolveCurrentPolicySnapshot(actor, currentDraft.acquisition);
                            if (!reviewed || !acquisitionPolicyMaterialMatches(reviewed, current)) {
                                throw new Error("Starting-equipment authority changed before Apply could begin.");
                            }
                        },
                        persistAcquisitionCurrencyConvergenceWitness: async (witness) => {
                            const lockedApplyCandidate = applyCandidate.value;
                            if (!lockedApplyCandidate?.acquisition) {
                                throw new Error("Currency convergence requires the persisted Apply candidate.");
                            }
                            const currentLevel = inspectActor(this.actor).level;
                            const currentCandidate = readPersistedDraftSnapshot(this.actor, currentLevel);
                            this.#draftWriteGuard.assertCurrent(currentCandidate);
                            if (!currentCandidate || JSON.stringify(currentCandidate) !== JSON.stringify(lockedApplyCandidate)) {
                                throw new WayfinderDraftWriteConflictError();
                            }
                            const enrichedCandidate = {
                                ...cloneData(lockedApplyCandidate),
                                acquisition: recordAcquisitionCurrencyConvergenceWitness(lockedApplyCandidate.acquisition, witness),
                            };
                            await saveDraftWithWriteGuard(this.actor, enrichedCandidate, currentLevel, this.#draftWriteGuard);
                            const persistedEnrichedCandidate = readPersistedDraftSnapshot(this.actor, currentLevel);
                            this.#draftWriteGuard.assertCurrent(persistedEnrichedCandidate);
                            if (!persistedEnrichedCandidate)
                                throw new WayfinderDraftWriteConflictError();
                            applyCandidate.value = cloneData(persistedEnrichedCandidate);
                        },
                        spellRarityCeiling,
                        validSkillSlugs: new Set(Object.keys(CONFIG.PF2E?.skills ?? {})),
                        skillProgression,
                        validateSelectionEligibility,
                        prepareClassGrantPlan: (actor, currentDraft, currentSteps) => prepareCurrentClassGrantPlan(actor, currentDraft, currentSteps, currentClassGrantProjectionOptions(actor, currentDraft)),
                        executeAcquisitionItems: acquisitionSession?.executeAcquisitionItems,
                        executeAcquisitionCurrency: acquisitionSession?.executeAcquisitionCurrency,
                        verifyAcquisitionOutcome: acquisitionSession?.verifyAcquisitionOutcome,
                        readCurrentAcquisitionHistory: acquisitionSession?.readCurrentAcquisitionHistory,
                        onCheckpoint: acquisitionSmokeCheckpointHook,
                    }).then(() => undefined);
                },
                finalizeRecoveredDraft: (recoveryActorUpdate, buildFinalActorUpdate) => {
                    return finalizeRecoveredDraftOnActor(this.actor, {
                        beforeFinalize: async () => {
                            this.#assertPersistedApplyCandidateCurrent();
                            await assertApplyCandidateCurrent({
                                actorSnapshot: snapshot,
                                stateSnapshot: state,
                                draftSnapshot: draft,
                                stepSnapshots: steps,
                                currentDraft: () => this.#draft,
                                inspectCurrentActor: () => inspectActor(this.actor),
                                readCurrentState: () => normalizeState(this.actor.getFlag(MODULE_ID, "state")),
                                buildCurrentSteps: async (currentSnapshot, currentDraft) => (await this.#buildPlan(currentSnapshot, currentDraft)).steps,
                            });
                        },
                        resolveFinalActorUpdate: (evidence) => buildFinalActorUpdate(normalizeState(this.actor.getFlag(MODULE_ID, "state")), evidence),
                        beforeFinalActorUpdate: () => this.#assertPersistedApplyCandidateCurrent(),
                        persistFinalActorUpdate: (actorUpdate) => updateActorWithPersistedDraftPrecondition(this.actor, actorUpdate, capturePersistedDraftPrecondition(this.actor, inspectActor(this.actor).level, this.#draftWriteGuard)),
                        recoveryActorUpdate,
                        validateActorAuthority: canUseWayfinder,
                        assertAcquisitionApplyAuthority: (actor) => {
                            if (!draft.acquisition)
                                return;
                            assertEquipmentApplyAuthority({ actor, acquisition: draft.acquisition });
                        },
                        classGrantRecovery: draft.acquisition
                            ? {
                                kind: "required",
                                preparePlan: (actor) => prepareCurrentClassGrantPlan(actor, draft, steps, currentClassGrantProjectionOptions(actor, draft)),
                                verifyAcquisitionRecovery: ({ actor, plan, finalClassGrantReconciliation }) => acquisitionSession.prepareRecoveredAcquisitionOutcome({
                                    actor,
                                    draft,
                                    classGrantPlan: plan,
                                    finalClassGrantReconciliation,
                                }),
                            }
                            : { kind: "none" },
                        onCheckpoint: acquisitionSmokeCheckpointHook,
                    }).then(() => undefined);
                },
            });
        }
        catch (error) {
            this.#draftPersistence.resume();
            const persistedApplyCandidate = applyCandidate.value;
            let draftWriteConflict = error instanceof WayfinderDraftWriteConflictError
                ? error
                : error instanceof DraftApplyPhaseError && error.cause instanceof WayfinderDraftWriteConflictError
                    ? error.cause
                    : null;
            if (!draftWriteConflict && persistedApplyCandidate) {
                const currentSnapshot = inspectActor(this.actor);
                const currentDraft = readPersistedDraftSnapshot(this.actor, currentSnapshot.level);
                try {
                    assertFailedApplyRecoveryCandidateCurrent(this.#draftWriteGuard, currentDraft, error instanceof DraftApplyPhaseError ? error.phase : null);
                }
                catch (candidateConflict) {
                    if (candidateConflict instanceof WayfinderDraftWriteConflictError) {
                        draftWriteConflict = candidateConflict;
                    }
                    else {
                        throw candidateConflict;
                    }
                }
            }
            if (draftWriteConflict) {
                this.#draftPersistence.reportConflict(draftWriteConflict);
                this.#setStartingEquipmentFailure(game.i18n.localize("wayfinder-pf2e.App.DraftConflict"));
                this.render(false);
                return false;
            }
            if (persistedApplyCandidate) {
                this.#invalidatePlanning();
                const currentSnapshot = inspectActor(this.actor);
                const currentState = normalizeState(this.actor.getFlag(MODULE_ID, "state"));
                const confirmedAfterBoundary = error instanceof DraftApplyPhaseError &&
                    (error.checkpoint?.checkpointId === "write:final-actor-update:after" ||
                        error.checkpoint?.checkpointId === "phase:finalize-actor:after");
                const completedAcquisitionManifest = currentState.completedAcquisitionManifest;
                const intendedAcquisitionManifest = error instanceof DraftApplyPhaseError && error.intendedFinalActorUpdate
                    ? normalizeState(error.intendedFinalActorUpdate[STATE_FLAG]).completedAcquisitionManifest
                    : null;
                const acquisitionConverged = persistedApplyCandidate.acquisition
                    ? !currentState.completedAcquisitionManifestCorrupt &&
                        completedAcquisitionManifest !== null &&
                        intendedAcquisitionManifest !== null &&
                        manifestsDescribeSameOutcome(completedAcquisitionManifest, intendedAcquisitionManifest)
                    : true;
                finalizedDespiteApplyError =
                    confirmedAfterBoundary &&
                        this.actor.getFlag(MODULE_ID, "draft") == null &&
                        currentSnapshot.level === persistedApplyCandidate.targetLevel &&
                        currentState.lastTargetLevel === persistedApplyCandidate.targetLevel &&
                        acquisitionConverged &&
                        [...persistedApplyCandidate.applyCompletedStepIds, ...persistedApplyCandidate.applyAttemptStepIds].every((stepId) => currentState.completedStepIds.includes(stepId));
                if (finalizedDespiteApplyError) {
                    this.#draft = createEmptyDraft(currentSnapshot.level);
                }
                else {
                    this.#draftWriteGuard.acceptCurrent(readPersistedDraftSnapshot(this.actor, currentSnapshot.level));
                    let recoverableDraft = cloneData(persistedApplyCandidate);
                    if (error instanceof DraftApplyPhaseError) {
                        recoverableDraft.applyRecoveryActorUpdate = cloneData(error.recoveryActorUpdate);
                        if (recoverableDraft.acquisition) {
                            recoverableDraft.acquisition = recordClassGrantReconciliations(recoverableDraft.acquisition, error.completedClassGrantReconciliations);
                            if (error.acquisitionCurrencyConvergenceWitness) {
                                recoverableDraft.acquisition = recordAcquisitionCurrencyConvergenceWitness(recoverableDraft.acquisition, error.acquisitionCurrencyConvergenceWitness);
                            }
                        }
                    }
                    if (currentSnapshot.level < recoverableDraft.targetLevel) {
                        try {
                            const pendingPlan = await this.#buildPlan(currentSnapshot, recoverableDraft);
                            recoverableDraft = buildApplyAttemptDraft(recoverableDraft, pendingPlan.steps);
                        }
                        catch (recoveryError) {
                            console.error("PF2E Wayfinder could not classify the partial Apply draft", recoveryError);
                        }
                    }
                    this.#draft = recoverableDraft;
                    try {
                        this.#draftPersistence.schedule(recoverableDraft, { force: true });
                        await this.#draftPersistence.flush();
                    }
                    catch (persistenceError) {
                        console.error("PF2E Wayfinder could not restore the failed Apply draft", persistenceError);
                    }
                }
            }
            if (error instanceof WayfinderDraftNotReadyError) {
                const blocker = error.blockers[0];
                this.#activeStepId = blocker?.stepId ?? this.#activeStepId;
                this.#pendingStepFocusId = blocker?.stepId ?? null;
                this.#pendingActiveStepVisibility = Boolean(blocker?.stepId);
                const message = blocker?.code === "equipment-review"
                    ? localizeAcquisition("wayfinder-pf2e.StartingEquipment.Apply.NotReady")
                    : (blocker?.message ?? error.message);
                this.#setStartingEquipmentFailure(message);
                ui.notifications.warn(game.i18n.localize("wayfinder-pf2e.Notifications.MissingSelections"));
                this.render(false);
                return false;
            }
            if (error instanceof WayfinderActorAuthorityError) {
                this.#setStartingEquipmentFailure(error.message);
                ui.notifications.warn(error.message);
                this.render(false);
                return false;
            }
            if (error instanceof WayfinderApplyDriftError) {
                this.#setStartingEquipmentFailure(error.message);
                ui.notifications.warn(error.message);
                this.render(false);
                return false;
            }
            console.error("PF2E Wayfinder failed to apply draft", error);
            const failureMessage = draft.acquisition
                ? localizeStartingEquipmentError(localizeAcquisition, error, finalizedDespiteApplyError
                    ? "wayfinder-pf2e.StartingEquipment.Apply.LateError"
                    : hasApplyRecoveryState(this.#requireDraft())
                        ? "wayfinder-pf2e.StartingEquipment.Apply.Partial"
                        : "wayfinder-pf2e.StartingEquipment.Apply.Failed")
                : finalizedDespiteApplyError
                    ? "The actor reached the reviewed final state, but Foundry reported a late Apply error. Review the actor before closing."
                    : hasApplyRecoveryState(this.#requireDraft())
                        ? "Wayfinder could not finish this Apply attempt. The draft was kept for recovery. Retry Apply without changing choices; details are in the console."
                        : "Wayfinder could not apply this draft. The draft was kept for review; details are in the console.";
            this.#setStartingEquipmentFailure(failureMessage);
            ui.notifications.error(game.i18n.localize("wayfinder-pf2e.Notifications.ApplyFailed"));
            this.render(false);
            acquisitionSmokeApplyFailureHandledFor(this.actor, draft, error);
            return false;
        }
        if (result.kind === "warning") {
            this.#draftPersistence.resume();
            const blocker = result.blockers[0];
            if (blocker?.code === "selection-ineligible") {
                this.#activeStepId = blocker.stepId;
                this.#pendingStepFocusId = blocker.stepId;
                this.#pendingActiveStepVisibility = true;
            }
            const warningMessage = blocker?.code === "equipment-review"
                ? localizeAcquisition("wayfinder-pf2e.StartingEquipment.Apply.NotReady")
                : (blocker?.message ?? null);
            if (warningMessage) {
                this.#setStartingEquipmentFailure(warningMessage);
            }
            const notificationKey = result.warning === "no-pending-steps"
                ? "wayfinder-pf2e.Notifications.NoPendingSteps"
                : "wayfinder-pf2e.Notifications.MissingSelections";
            ui.notifications.warn(game.i18n.localize(notificationKey));
            this.render(false);
            return false;
        }
        if (result.kind === "cancelled") {
            this.#draftPersistence.resume();
            ui.notifications.info(game.i18n.localize("wayfinder-pf2e.Notifications.ApplyCancelled"));
            return false;
        }
        this.#draftPersistence.completeTerminalOperation();
        this.#semanticCommands.completeTerminalOperation();
        this.#invalidatePlanning();
        this.#draft = result.nextDraft;
        this.#recentlyInvalidatedStepIds.clear();
        ui.notifications.info(game.i18n.localize("wayfinder-pf2e.Notifications.Applied"));
        return true;
    }
    #createAcquisitionExecutionSession(characterDraft) {
        const applyingUser = currentApplyingUser();
        const environment = currentAcquisitionEnvironment();
        return createEquipmentAcquisitionExecutionSession({
            characterDraft,
            runtime: getFoundryEquipmentAcquisitionRuntime(),
            readHistory: () => normalizeState(this.actor.getFlag(MODULE_ID, "state")),
            assertApplyAuthority: ({ actor, draft }) => assertEquipmentApplyAuthority({ actor, acquisition: draft }),
            readApplyingUser: () => applyingUser,
            readEnvironment: () => environment,
        });
    }
    #assertPersistedApplyCandidateCurrent() {
        const currentSnapshot = inspectActor(this.actor);
        this.#draftWriteGuard.assertCurrent(readPersistedDraftSnapshot(this.actor, currentSnapshot.level));
    }
    #spellRarityAccessGranted(draft, step) {
        return evaluateSpellRarityAttestation(this.actor.id, draft, step, getSpellRarityCeilingSetting()).granted;
    }
    #applySpellRarityCeiling(draft, step, recovering) {
        if (recovering && step.kind === "spell-choice" && draft.spellRarityAttestations[step.slotId]) {
            const frozen = frozenSpellRarityAttestationForStep(this.actor.id, draft, step);
            if (frozen)
                return frozen.subject.worldRarityCeiling;
            return getSpellRarityCeilingSetting() === "unique" ? "unique" : null;
        }
        return getSpellRarityCeilingSetting();
    }
    async #validateSelectionEligibility(selection, step, draft, steps, skillRanks, spellRarityCeiling = getSpellRarityCeilingSetting(), skillProgression, projection) {
        if (spellRarityCeiling === null)
            return false;
        const normalizedUuid = selection.uuid.trim().toLowerCase();
        const actorItems = listActorItems(this.actor);
        const alreadyApplied = isSelectionMaterializedOnActor(actorItems, selection, step) ||
            (step.kind === "spell-choice" &&
                actorItems.some((item) => {
                    if (sourceIdOf(item)?.trim().toLowerCase() !== normalizedUuid)
                        return false;
                    const entry = findSpellcastingEntryForChoice(this.actor, step.spellChoice);
                    return typeof entry?.id === "string" && actorItemLocationId(item) === entry.id;
                }));
        if (alreadyApplied) {
            const requiredTraits = step.kind === "spell-choice" ? (step.spellChoice.requiredTraits ?? []) : [];
            if (requiredTraits.length === 0 ||
                actorItems.some((item) => {
                    const traits = item.system?.traits?.value;
                    return (sourceIdOf(item)?.trim().toLowerCase() === normalizedUuid &&
                        Array.isArray(traits) &&
                        requiredTraits.every((trait) => traits.includes(trait)));
                }))
                return true;
        }
        if ((step.kind !== "pick-item" && step.kind !== "class-branch" && step.kind !== "spell-choice") || !step.filters) {
            return true;
        }
        const optionContext = await (projection?.optionContext(step) ??
            buildOptionContext({
                draft,
                steps,
                excludedFeatSlotId: step.slotId,
                maximumFeatLevel: step.level,
                skillRanks,
                skillProgression,
                resolveDocument: (itemType) => this.#resolveDraftOrActorDocument(itemType, draft),
                listActorItems: () => listActorItems(this.actor),
                fetchSelectionDocument,
                extractDocumentSlug,
            }));
        const optionStep = step.kind === "spell-choice"
            ? withRestrictedSpellRarityAccess(step, spellRarityCeiling, evaluateSpellRarityAttestation(this.actor.id, draft, step, spellRarityCeiling).granted)
            : step;
        const { options } = await getOptionQueryForStep(optionStep, optionContext, selection);
        return options.some((option) => option.uuid.trim().toLowerCase() === normalizedUuid);
    }
    async #importExistingHistory() {
        const history = await buildExistingCharacterHistory(this.actor, {
            gradualBoostsEnabled: inspectActor(this.actor).gradualBoostsEnabled,
        });
        let importedDraft = null;
        await this.#draftPersistence.discardAndRun(() => enqueueActorOperation(this.actor, async () => {
            const currentLevel = inspectActor(this.actor).level;
            assertDraftSideEffectAllowed(this.actor, currentLevel, this.#draftWriteGuard);
            importedDraft = await persistExistingCharacterImport({
                actor: this.actor,
                currentLevel,
                guard: this.#draftWriteGuard,
                draft: this.#requireDraft(),
                state: normalizeState(this.actor.getFlag(MODULE_ID, "state")),
                history,
            });
        }));
        if (!importedDraft) {
            throw new Error("Wayfinder did not persist the imported character history.");
        }
        this.#invalidatePlanning();
        this.#draft = importedDraft;
        this.#draftPersistence.reset(importedDraft);
        const mappedCount = history.entries.filter((entry) => entry.status === "mapped").length;
        const reviewCount = history.entries.length - mappedCount;
        this.#statusNote = `Mapped ${mappedCount} observable choices; ${reviewCount} historical decisions need review.`;
        ui.notifications.info("Wayfinder mapped the source-backed history it could verify from this actor.");
        this.render(false);
    }
    async #clearDraft() {
        this.#statusNote = null;
        const snapshot = inspectActor(this.actor);
        const draft = this.#requireDraft();
        let result;
        try {
            result = await clearDraftLifecycle({
                currentLevel: snapshot.level,
                draft,
                confirmClear: confirmWayfinderClear,
                clearPersistedDraft: () => this.#draftPersistence.discardAndRun(() => enqueueActorOperation(this.actor, async () => {
                    await clearDraftWithWriteGuard(this.actor, snapshot.level, this.#draftWriteGuard);
                })),
            });
        }
        catch (error) {
            console.error("PF2E Wayfinder failed to clear draft", error);
            this.#statusNote =
                "Wayfinder could not clear this draft. Nothing was removed; retry the save or Clear Draft again.";
            ui.notifications.error("Wayfinder could not clear the draft. Your choices are still open for review.");
            this.render(false);
            return;
        }
        if (result.kind === "cancelled") {
            return;
        }
        this.#invalidatePlanning();
        this.#draft = result.nextDraft;
        this.#draftPersistence.reset(result.nextDraft);
        this.#searchByStepId.clear();
        this.#pickerFiltersByStepId.clear();
        this.#pickerTraitSearch.clear();
        this.#openPickerFilterMenu = null;
        this.#previewValueByStepId.clear();
        this.#recentlyInvalidatedStepIds.clear();
        ui.notifications.info(game.i18n.localize("wayfinder-pf2e.Notifications.ClearedDraft"));
        this.render(false);
    }
    #refreshPickerFilters(stepId) {
        this.#pickerSearchScheduler.schedule(stepId, this.#searchByStepId.get(stepId) ?? "", "immediate");
    }
    #togglePickerFilterMenu(stepId, filterKind) {
        if (this.#openPickerFilterMenu?.stepId === stepId && this.#openPickerFilterMenu.filterKind === filterKind) {
            this.#openPickerFilterMenu = null;
        }
        else {
            this.#openPickerFilterMenu = { stepId, filterKind };
        }
        this.#refreshPickerFilters(stepId);
    }
    #togglePickerFilter(stepId, filterKind, value) {
        const next = togglePickerFilterValue(this.#pickerFiltersByStepId.get(stepId) ?? emptyPickerFilterState(), filterKind, value);
        if (!next.levelRange && activePickerFilterCount(next) === 0) {
            this.#pickerFiltersByStepId.delete(stepId);
        }
        else {
            this.#pickerFiltersByStepId.set(stepId, next);
        }
        this.#refreshPickerFilters(stepId);
    }
    #setPickerLevelRange(stepId, minimum, maximum) {
        const current = normalizePickerFilterState(this.#pickerFiltersByStepId.get(stepId) ?? emptyPickerFilterState());
        this.#pickerFiltersByStepId.set(stepId, {
            ...current,
            levelRange: { minimum, maximum },
        });
        this.#refreshPickerFilters(stepId);
    }
    #clearPickerFilters(stepId) {
        if (this.#pickerFiltersByStepId.get(stepId)?.traits) {
            this.#pendingControlFocusId = "picker-traits-trigger";
        }
        this.#pickerTraitSearch.clear(stepId);
        if (this.#pickerFiltersByStepId.delete(stepId)) {
            this.#refreshPickerFilters(stepId);
        }
    }
}
_a = WayfinderApp;
function isPickerSearchRender(options) {
    return pickerSearchRequest(options) !== null;
}
function pickerSearchRequest(options) {
    if (options.parts?.length !== PICKER_SEARCH_PARTS.length ||
        !PICKER_SEARCH_PARTS.every((partId, index) => options.parts?.[index] === partId)) {
        return null;
    }
    const candidate = options.wayfinderPickerRequest;
    if (!candidate ||
        !Number.isInteger(candidate.viewRevision) ||
        !Number.isInteger(candidate.sourceRevision) ||
        typeof candidate.stepId !== "string" ||
        typeof candidate.query !== "string") {
        return null;
    }
    return candidate;
}
function startingEquipmentRenderRequest(options) {
    const candidate = options.wayfinderEquipmentRequest;
    if (!candidate ||
        !Number.isInteger(candidate.viewRevision) ||
        !Number.isInteger(candidate.sourceRevision) ||
        typeof candidate.stepId !== "string" ||
        typeof candidate.query !== "string" ||
        !Number.isSafeInteger(candidate.criteriaRevision) ||
        candidate.criteriaRevision < 0 ||
        typeof candidate.announceWindow !== "boolean" ||
        !Number.isSafeInteger(candidate.offset) ||
        candidate.offset < 0 ||
        !Number.isSafeInteger(candidate.limit) ||
        candidate.limit < STARTING_EQUIPMENT_RESULT_WINDOW.baselineSize ||
        candidate.limit > STARTING_EQUIPMENT_RESULT_WINDOW.maximumSize ||
        !isStartingEquipmentRenderIntent(candidate.intent)) {
        return null;
    }
    const expectedParts = startingEquipmentPartsForIntent(candidate.intent);
    if (options.parts?.length !== expectedParts.length ||
        !expectedParts.every((partId, index) => options.parts?.[index] === partId)) {
        return null;
    }
    return candidate;
}
function isStartingEquipmentRenderIntent(value) {
    return (value === "search" ||
        value === "facet" ||
        value === "window" ||
        value === "preview" ||
        value === "cart" ||
        value === "quantity" ||
        value === "recipe");
}
function numericRenderOption(value) {
    return Number.isInteger(value) ? Number(value) : -1;
}
function hasPickerPartTargets(root, stepId) {
    const countTargets = [...root.querySelectorAll(`[data-application-part="${PICKER_COUNT_PART}"]`)];
    const resultTargets = [...root.querySelectorAll(`[data-application-part="${PICKER_RESULTS_PART}"]`)];
    return (countTargets.length === 1 &&
        resultTargets.length === 1 &&
        countTargets[0]?.dataset.stepId === stepId &&
        resultTargets[0]?.dataset.stepId === stepId);
}
function hasStartingEquipmentPartTargets(root, stepId, parts) {
    return parts.every((part) => {
        const targets = [...root.querySelectorAll(`[data-application-part="${part}"]`)];
        return targets.length === 1 && targets[0]?.dataset.stepId === stepId;
    });
}
function actorItemLocationId(item) {
    const rawLocation = item?.system?.location;
    if (typeof rawLocation === "string") {
        return rawLocation;
    }
    if (rawLocation && typeof rawLocation === "object" && "value" in rawLocation) {
        return typeof rawLocation.value === "string" ? rawLocation.value : null;
    }
    return null;
}
function draftFingerprint(draft) {
    return draft ? JSON.stringify(draft) : "null";
}
function getPf2eConfig() {
    return globalThis.CONFIG?.PF2E ?? null;
}
function currentApplyingUser() {
    return {
        userId: requiredRuntimeLabel(game.user?.id, "applying user ID"),
        userName: requiredRuntimeLabel(game.user?.name, "applying user name"),
    };
}
function currentClassGrantProjectionOptions(actor, draft) {
    const acquisition = draft.acquisition;
    if (!acquisition)
        return {};
    return {
        resolveCharacterAccessRef: (sourceUuid) => getFoundryEquipmentAcquisitionRuntime().resolveCurrentCharacterAccessRef({
            actor,
            characterDraft: draft,
            acquisition,
            sourceUuid,
        }),
    };
}
function currentAcquisitionEnvironment() {
    return {
        foundryVersion: requiredRuntimeLabel(game.version, "Foundry version"),
        pf2eVersion: requiredRuntimeLabel(game.system?.id === "pf2e" ? game.system.version : null, "PF2E version"),
        moduleVersion: requiredRuntimeLabel(game.modules?.get?.(MODULE_ID)?.version, "Wayfinder version"),
    };
}
function requiredRuntimeLabel(value, label) {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new Error(`Starting-equipment Apply requires the current ${label}.`);
    }
    return value.trim();
}
async function confirmWayfinderApply(message) {
    const foundryApi = foundry;
    const dialog = foundryApi.applications?.api?.DialogV2;
    if (dialog) {
        return confirmDraftDecision(dialog, message, "wayfinder-pf2e.App.ApplyConfirmTitle", {
            label: "wayfinder-pf2e.App.ApplyConfirmYes",
            icon: "fa-solid fa-check",
        });
    }
    return typeof globalThis.confirm === "function" ? globalThis.confirm(message) : true;
}
async function confirmDraftDecision(dialog, message, title, yes) {
    const escapeHTML = foundry.utils?.escapeHTML ?? fallbackEscapeHtml;
    const focusHandoff = createWayfinderApplyConfirmationFocusHandoff();
    try {
        const result = await dialog.confirm({
            window: { title },
            content: `<div data-wayfinder-apply-confirmation="${focusHandoff.marker}"><p style="white-space: pre-line">${escapeHTML(message)}</p></div>`,
            modal: true,
            render: (_event, renderedDialog) => focusHandoff.onRender(renderedDialog),
            yes,
            no: { label: "wayfinder-pf2e.App.ApplyConfirmNo", icon: "fa-solid fa-xmark", default: true },
        });
        await focusHandoff.waitForClose();
        return result === true;
    }
    finally {
        focusHandoff.cancel();
    }
}
async function requestSpellRarityAttestationInput() {
    const foundryApi = foundry;
    const dialog = foundryApi.applications?.api?.DialogV2;
    if (dialog?.input) {
        const result = await dialog.input({
            window: { title: "Write an access note" },
            modal: true,
            content: `
        <fieldset class="wayfinder-attestation-input">
          <legend>Where does the access come from?</legend>
          <label><input type="radio" name="claimedBasis" value="rules-access" checked> A character or rules Access</label>
          <label><input type="radio" name="claimedBasis" value="reported-gm-permission"> My GM said yes</label>
        </fieldset>
        <label class="wayfinder-attestation-reason">
          Say a bit more
          <textarea name="reason" required maxlength="500" aria-describedby="wayfinder-attestation-disclaimer"></textarea>
        </label>
        <p id="wayfinder-attestation-disclaimer">This goes on the record as your word. Wayfinder does not check it.</p>
      `,
            ok: { label: "Save note", icon: "fa-solid fa-pen" },
        });
        if (!isRecord(result))
            return null;
        return normalizeSpellRarityAttestationInput(result.claimedBasis, result.reason);
    }
    if (typeof globalThis.prompt !== "function")
        return null;
    const reason = globalThis.prompt("Where does the access for this spell come from? This goes on the record as your word, not as GM approval.");
    return normalizeSpellRarityAttestationInput("rules-access", reason);
}
function normalizeSpellRarityAttestationInput(claimedBasis, reason) {
    if ((claimedBasis !== "rules-access" && claimedBasis !== "reported-gm-permission") ||
        typeof reason !== "string" ||
        reason.trim().length === 0 ||
        reason.trim().length > 500) {
        ui.notifications.warn("Write a reason before saving this note.");
        return null;
    }
    return { claimedBasis, reason: reason.trim() };
}
async function confirmTargetLevelChange({ level, removesSpells, resetsEquipment, }) {
    const title = game.i18n.format("wayfinder-pf2e.App.ChangeTargetTitle", { level });
    const message = [
        removesSpells && game.i18n.localize("wayfinder-pf2e.App.TargetSpellWarning"),
        resetsEquipment && game.i18n.localize("wayfinder-pf2e.App.TargetEquipmentWarning"),
    ]
        .filter(Boolean)
        .join(" ");
    const foundryApi = foundry;
    const dialog = foundryApi.applications?.api?.DialogV2;
    if (!dialog)
        return globalThis.confirm?.(`${title}\n${message}`) === true;
    return confirmDraftDecision(dialog, message, title, {
        label: "wayfinder-pf2e.App.ChangeTargetYes",
        icon: "fa-solid fa-check",
    });
}
function draftSaveErrorMessage(state) {
    const view = buildDraftSaveView(state);
    return view.message ?? game.i18n.localize(view.conflict ? view.labelKey : "wayfinder-pf2e.App.DraftSaveFailed");
}
async function confirmDraftReload(local, saved) {
    const foundryApi = foundry;
    const dialog = foundryApi.applications?.api?.DialogV2;
    if (!dialog)
        return false;
    const message = describeDraftConflict(local, saved, localizeAcquisition);
    return confirmDraftDecision(dialog, message, "wayfinder-pf2e.App.DraftConflictTitle", {
        label: "wayfinder-pf2e.App.DraftConflictReload",
        icon: "fa-solid fa-rotate",
    });
}
async function confirmWayfinderClear(message) {
    const foundryApi = foundry;
    const dialog = foundryApi.applications?.api?.DialogV2;
    if (dialog) {
        const escapeHTML = foundryApi.utils?.escapeHTML ?? fallbackEscapeHtml;
        const result = await dialog.confirm({
            window: { title: "Clear This Draft" },
            content: `<p>${escapeHTML(message)}</p>`,
            modal: true,
            yes: { label: "Clear Draft", icon: "fa-solid fa-trash" },
            no: { label: "Cancel", icon: "fa-solid fa-xmark", default: true },
        });
        return result === true;
    }
    return typeof globalThis.confirm === "function" ? globalThis.confirm(message) : false;
}
function fallbackEscapeHtml(value) {
    return value.replace(/[&<>"']/g, (character) => {
        switch (character) {
            case "&":
                return "&amp;";
            case "<":
                return "&lt;";
            case ">":
                return "&gt;";
            case '"':
                return "&quot;";
            default:
                return "&#39;";
        }
    });
}
function localizeAcquisition(key, values) {
    return values ? String(game.i18n.format(key, values)) : String(game.i18n.localize(key));
}
function isStartingEquipmentViewOnlyAction(action) {
    return (action.type === "preview-equipment-item" ||
        action.type === "toggle-equipment-filter" ||
        action.type === "toggle-equipment-filter-panel" ||
        action.type === "set-equipment-level-range" ||
        action.type === "clear-equipment-filters" ||
        action.type === "set-equipment-result-window");
}
function parseGoldToCopper(value) {
    const normalized = value.trim();
    if (!/^\d+(?:\.\d{1,2})?$/u.test(normalized))
        return null;
    const [gold, fractional = ""] = normalized.split(".");
    const copper = Number(gold) * 100 + Number(fractional.padEnd(2, "0"));
    return Number.isSafeInteger(copper) && copper >= 0 ? copper : null;
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isWizardArcaneSchoolItem(item) {
    const candidate = item;
    if (candidate?.type !== "feat" || candidate.system?.category !== "classfeature") {
        return false;
    }
    const otherTags = Array.isArray(candidate.system?.traits?.otherTags) ? candidate.system.traits.otherTags : [];
    return otherTags.some((tag) => typeof tag === "string" && tag.trim().toLowerCase() === "wizard-arcane-school");
}
//# sourceMappingURL=app-shell.js.map