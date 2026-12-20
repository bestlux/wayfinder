export function bindWayfinderInteractions(root, handlers, scrollById, pendingSearchFocus) {
    const rail = root.querySelector(".wizard-rail");
    if (rail)
        bindCompactRail(rail);
    for (const element of root.querySelectorAll("[data-wayfinder-action]")) {
        const event = element.dataset.wayfinderAction === "set-target-level" ? "change" : "click";
        element.addEventListener(event, handlers.onActionClick);
    }
    const search = root.querySelector("[data-wayfinder-search]");
    if (search) {
        search.addEventListener("input", handlers.onSearchInput);
    }
    const equipmentSearch = root.querySelector("[data-wayfinder-equipment-search]");
    if (equipmentSearch) {
        equipmentSearch.addEventListener("input", handlers.onEquipmentSearchInput);
        equipmentSearch.addEventListener("compositionend", handlers.onEquipmentSearchInput);
    }
    const equipmentSourceSearch = root.querySelector("[data-wayfinder-equipment-source-search], [data-wayfinder-equipment-trait-search]");
    if (equipmentSourceSearch) {
        equipmentSourceSearch.addEventListener("input", handlers.onEquipmentSourceSearchInput);
    }
    for (const input of root.querySelectorAll("[data-wayfinder-equipment-quantity]")) {
        input.dataset.wayfinderCommittedValue = input.value;
        const commit = (event) => {
            if (input.dataset.wayfinderCommittedValue === input.value)
                return;
            input.dataset.wayfinderCommittedValue = input.value;
            void handlers.onEquipmentQuantityCommit(event);
        };
        input.addEventListener("change", commit);
        input.addEventListener("blur", commit);
    }
    const scrollables = [
        ...(root.matches("[data-wayfinder-scroll-id]") ? [root] : []),
        ...root.querySelectorAll("[data-wayfinder-scroll-id]"),
    ];
    for (const scrollable of scrollables) {
        const scrollId = scrollable.dataset.wayfinderScrollId;
        if (!scrollId) {
            continue;
        }
        const previousScrollTop = scrollById.get(scrollId);
        // Freshly rendered containers already start at zero. Writing scrollTop forces layout.
        if (previousScrollTop) {
            scrollable.scrollTop = previousScrollTop;
        }
        scrollable.addEventListener("scroll", handlers.onScrollableScroll, { passive: true });
    }
    const manual = root.querySelector("[data-wayfinder-manual]");
    if (manual) {
        manual.addEventListener("change", handlers.onManualChange);
    }
    for (const loreInput of root.querySelectorAll("[data-wayfinder-training-lore]")) {
        loreInput.addEventListener("change", handlers.onLoreInputChange);
    }
    if (pendingSearchFocus) {
        const nextSearch = root.querySelector(`[data-wayfinder-search][data-step-id="${pendingSearchFocus.stepId}"], [data-wayfinder-equipment-search][data-step-id="${pendingSearchFocus.stepId}"]`);
        if (nextSearch) {
            nextSearch.focus();
            const caret = Math.min(pendingSearchFocus.cursor, nextSearch.value.length);
            nextSearch.setSelectionRange(caret, caret);
        }
    }
    return { pendingSearchFocus: null };
}
let railSequence = 0;
// The rail and the active pane stay mounted when the compact step list opens.
function bindCompactRail(rail) {
    const toggle = rail.querySelector(".rail-toggle");
    const steps = rail.querySelector(".wizard-step-list");
    if (!toggle || !steps)
        return;
    steps.id = `wayfinder-steps-${++railSequence}`;
    toggle.setAttribute("aria-controls", steps.id);
    const close = () => toggle.setAttribute("aria-expanded", "false");
    toggle.addEventListener("click", () => {
        if (toggle.getAttribute("aria-expanded") === "true")
            return close();
        toggle.setAttribute("aria-expanded", "true");
        scrollActiveStepIntoView(rail, true);
    });
    rail.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || toggle.getAttribute("aria-expanded") !== "true" || !toggle.offsetWidth)
            return;
        event.preventDefault();
        event.stopPropagation();
        close();
        toggle.focus();
    });
    rail.addEventListener("focusout", (event) => {
        if (!(event.relatedTarget instanceof Node && rail.contains(event.relatedTarget)))
            close();
    });
}
export function scrollActiveStepIntoView(root, reduceMotion = prefersReducedMotion()) {
    root.querySelector(".wizard-step-list .step-link.active")?.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "nearest",
        inline: "nearest",
    });
}
export function parseWayfinderAction(element) {
    const action = element?.dataset.wayfinderAction;
    if (!action) {
        return null;
    }
    switch (action) {
        case "select-step":
            return element.dataset.stepId
                ? {
                    type: action,
                    stepId: element.dataset.stepId,
                    ...(element.dataset.focusId ? { focusId: element.dataset.focusId } : {}),
                }
                : null;
        case "toggle-rail-level": {
            const level = Number(element.dataset.level);
            const open = element.dataset.levelOpen;
            return Number.isInteger(level) && level >= 1 && (open === "true" || open === "false")
                ? { type: action, level, expanded: open !== "true" }
                : null;
        }
        case "set-target-level": {
            const level = Number(element.value);
            return Number.isInteger(level) && level >= 1 && level <= 20 ? { type: action, level } : null;
        }
        case "previous-step":
        case "next-step":
            return element.dataset.stepId ? { type: action, stepId: element.dataset.stepId } : null;
        case "target-up":
        case "target-down":
        case "save-draft":
        case "retry-draft-save":
        case "review-draft-conflict":
        case "apply-draft":
        case "import-existing-history":
        case "open-inventory":
        case "open-feedback":
        case "clear-draft":
            return { type: action };
        case "preview-option":
        case "select-option":
        case "toggle-language-choice":
        case "select-singleton-choice":
        case "select-class-archetype":
        case "select-class-choice":
            return element.dataset.stepId && element.dataset.value
                ? { type: action, stepId: element.dataset.stepId, value: element.dataset.value }
                : null;
        case "toggle-spell-choice": {
            const { stepId, value, spellIntent } = element.dataset;
            return stepId && value && (spellIntent === "add" || spellIntent === "remove")
                ? { type: action, stepId, value, intent: spellIntent }
                : null;
        }
        case "toggle-picker-filter-menu":
            return element.dataset.stepId && element.dataset.filterKind
                ? {
                    type: action,
                    stepId: element.dataset.stepId,
                    filterKind: element.dataset.filterKind,
                }
                : null;
        case "toggle-picker-filter":
            return element.dataset.stepId && element.dataset.filterKind && element.dataset.value
                ? {
                    type: action,
                    stepId: element.dataset.stepId,
                    filterKind: element.dataset.filterKind,
                    value: element.dataset.value,
                }
                : null;
        case "toggle-picker-trait":
            return element.dataset.stepId &&
                element.dataset.value &&
                (element.dataset.mode === "include" || element.dataset.mode === "exclude")
                ? { type: action, stepId: element.dataset.stepId, value: element.dataset.value, mode: element.dataset.mode }
                : null;
        case "set-picker-level-range": {
            const minimum = Number(element.dataset.minimum);
            const maximum = Number(element.dataset.maximum);
            return element.dataset.stepId && Number.isInteger(minimum) && Number.isInteger(maximum) && minimum <= maximum
                ? { type: action, stepId: element.dataset.stepId, minimum, maximum }
                : null;
        }
        case "clear-picker-filters":
        case "toggle-spell-rarity-access":
        case "remove-spell-rarity-attestation":
        case "clear-equipment-filters":
        case "set-custom-equipment-lump-sum":
        case "grant-extra-equipment-allowance":
        case "review-equipment-purchases":
        case "retain-all-equipment":
        case "acknowledge-equipment-handoff":
            return element.dataset.stepId ? { type: action, stepId: element.dataset.stepId } : null;
        case "initialize-starting-equipment": {
            const selectedRecipe = equipmentRecipe(element.dataset.recipe);
            return element.dataset.stepId
                ? {
                    type: action,
                    stepId: element.dataset.stepId,
                    ...(selectedRecipe ? { selectedRecipe } : {}),
                }
                : null;
        }
        case "select-equipment-recipe": {
            const selectedRecipe = equipmentRecipe(element.dataset.recipe);
            return element.dataset.stepId && selectedRecipe
                ? { type: action, stepId: element.dataset.stepId, selectedRecipe }
                : null;
        }
        case "activate-equipment-policy": {
            const startKind = element.dataset.startKind;
            return element.dataset.stepId && (startKind === "new-campaign" || startKind === "replacement-character")
                ? { type: action, stepId: element.dataset.stepId, startKind }
                : null;
        }
        case "request-equipment-start": {
            const startKind = element.dataset.startKind;
            return element.dataset.stepId && (startKind === "new-campaign" || startKind === "replacement-character")
                ? { type: action, stepId: element.dataset.stepId, startKind }
                : null;
        }
        case "approve-equipment-policy-request":
        case "decline-equipment-policy-request":
            return element.dataset.stepId && element.dataset.requestId
                ? { type: action, stepId: element.dataset.stepId, requestId: element.dataset.requestId }
                : null;
        case "request-equipment-item-exception":
        case "approve-equipment-item-exception":
            return element.dataset.stepId && element.dataset.sourceUuid
                ? { type: action, stepId: element.dataset.stepId, sourceUuid: element.dataset.sourceUuid }
                : null;
        case "revoke-equipment-policy-judgment":
            return element.dataset.stepId && element.dataset.judgmentId
                ? { type: action, stepId: element.dataset.stepId, judgmentId: element.dataset.judgmentId }
                : null;
        case "preview-equipment-item":
        case "choose-titan-mauler-equipment":
            return element.dataset.stepId && element.dataset.sourceUuid
                ? { type: action, stepId: element.dataset.stepId, sourceUuid: element.dataset.sourceUuid }
                : null;
        case "quick-add-equipment-item": {
            const { stepId, sourceUuid, equipmentQuickAdd } = element.dataset;
            if (!stepId || !sourceUuid || !equipmentQuickAdd || !/^\d+$/u.test(equipmentQuickAdd))
                return null;
            const quickAddPriceCopper = Number(equipmentQuickAdd);
            return Number.isSafeInteger(quickAddPriceCopper)
                ? { type: "add-equipment-item", stepId, sourceUuid, funding: "currency", quickAddPriceCopper }
                : null;
        }
        case "add-equipment-item": {
            const funding = element.dataset.funding;
            if (!element.dataset.stepId || !element.dataset.sourceUuid)
                return null;
            if (funding === undefined || funding === "currency") {
                return {
                    type: action,
                    stepId: element.dataset.stepId,
                    sourceUuid: element.dataset.sourceUuid,
                    funding: "currency",
                };
            }
            return funding === "allowance" && element.dataset.allowanceId
                ? {
                    type: action,
                    stepId: element.dataset.stepId,
                    sourceUuid: element.dataset.sourceUuid,
                    funding,
                    allowanceId: element.dataset.allowanceId,
                }
                : null;
        }
        case "remove-equipment-line":
            return element.dataset.stepId && element.dataset.lineId
                ? { type: action, stepId: element.dataset.stepId, lineId: element.dataset.lineId }
                : null;
        case "change-equipment-quantity": {
            const delta = Number(element.dataset.delta);
            return element.dataset.stepId && element.dataset.lineId && (delta === -1 || delta === 1)
                ? { type: action, stepId: element.dataset.stepId, lineId: element.dataset.lineId, delta }
                : null;
        }
        case "toggle-equipment-filter":
            return element.dataset.stepId && element.dataset.filterKey && element.dataset.value
                ? {
                    type: action,
                    stepId: element.dataset.stepId,
                    filterKey: element.dataset.filterKey,
                    value: element.dataset.value,
                }
                : null;
        case "toggle-equipment-filter-panel":
            return element.dataset.stepId &&
                (element.dataset.filterKey === "level" ||
                    element.dataset.filterKey === "rarity" ||
                    element.dataset.filterKey === "source" ||
                    element.dataset.filterKey === "trait")
                ? { type: action, stepId: element.dataset.stepId, filterKey: element.dataset.filterKey }
                : null;
        case "set-equipment-level-range": {
            const minimum = Number(element.dataset.minimum);
            const maximum = Number(element.dataset.maximum);
            return element.dataset.stepId &&
                Number.isSafeInteger(minimum) &&
                Number.isSafeInteger(maximum) &&
                minimum <= maximum
                ? { type: action, stepId: element.dataset.stepId, minimum, maximum }
                : null;
        }
        case "set-equipment-result-window": {
            const offset = Number(element.dataset.offset);
            return element.dataset.stepId && Number.isSafeInteger(offset) && offset >= 0
                ? { type: action, stepId: element.dataset.stepId, offset }
                : null;
        }
        case "toggle-ancestry-mode":
        case "toggle-voluntary-enabled":
        case "toggle-voluntary-legacy":
            return { type: action, stepId: element.dataset.stepId ?? null };
        case "toggle-boost-choice":
            return element.dataset.section && element.dataset.attribute && element.dataset.stepId
                ? {
                    type: action,
                    stepId: element.dataset.stepId,
                    section: element.dataset.section,
                    attribute: element.dataset.attribute,
                }
                : null;
        case "toggle-voluntary-choice":
            return element.dataset.attribute && element.dataset.choiceKind && element.dataset.stepId
                ? {
                    type: action,
                    stepId: element.dataset.stepId,
                    attribute: element.dataset.attribute,
                    choiceKind: element.dataset.choiceKind,
                }
                : null;
        case "select-skill-increase":
            return element.dataset.stepId && element.dataset.slug
                ? { type: action, stepId: element.dataset.stepId, slug: element.dataset.slug }
                : null;
        case "select-training-lore-suggestion":
            return element.dataset.stepId && element.dataset.key && element.dataset.value
                ? { type: action, stepId: element.dataset.stepId, key: element.dataset.key, value: element.dataset.value }
                : null;
        case "select-training-rule":
            return element.dataset.stepId && element.dataset.key && element.dataset.slug
                ? { type: action, stepId: element.dataset.stepId, key: element.dataset.key, slug: element.dataset.slug }
                : null;
        case "toggle-training-skill":
            return element.dataset.stepId && element.dataset.slug
                ? { type: action, stepId: element.dataset.stepId, slug: element.dataset.slug }
                : null;
        case "clear-option":
            return element.dataset.stepId ? { type: action, stepId: element.dataset.stepId } : null;
        default:
            return null;
    }
}
const pendingControls = new WeakMap();
export function isPendingChoice(control, action) {
    if (!pendingControls.has(control))
        return false;
    switch (action.type) {
        case "select-option":
        case "select-singleton-choice":
        case "select-class-archetype":
        case "select-class-choice":
        case "toggle-language-choice":
        case "toggle-spell-choice":
            return true;
        default:
            return false;
    }
}
/** Keep keyboard focus and show immediate feedback while a control's command is queued. */
export async function showPendingAction(control, command) {
    pendingControls.set(control, command);
    control.setAttribute("aria-busy", "true");
    try {
        await command;
    }
    finally {
        // Repeatable actions such as quantity increments can have more work queued.
        if (pendingControls.get(control) === command) {
            pendingControls.delete(control);
            control.removeAttribute("aria-busy");
        }
    }
}
export function isDraftMutationAction(action) {
    switch (action.type) {
        case "select-option":
        case "toggle-ancestry-mode":
        case "toggle-voluntary-enabled":
        case "toggle-voluntary-legacy":
        case "toggle-boost-choice":
        case "toggle-voluntary-choice":
        case "select-skill-increase":
        case "select-training-rule":
        case "toggle-training-skill":
        case "select-training-lore-suggestion":
        case "toggle-language-choice":
        case "select-singleton-choice":
        case "select-class-archetype":
        case "select-class-choice":
        case "toggle-spell-choice":
        case "toggle-spell-rarity-access":
        case "remove-spell-rarity-attestation":
        case "initialize-starting-equipment":
        case "select-equipment-recipe":
        case "activate-equipment-policy":
        case "request-equipment-start":
        case "approve-equipment-policy-request":
        case "decline-equipment-policy-request":
        case "request-equipment-item-exception":
        case "approve-equipment-item-exception":
        case "revoke-equipment-policy-judgment":
        case "set-custom-equipment-lump-sum":
        case "grant-extra-equipment-allowance":
        case "add-equipment-item":
        case "choose-titan-mauler-equipment":
        case "remove-equipment-line":
        case "change-equipment-quantity":
        case "review-equipment-purchases":
        case "retain-all-equipment":
        case "acknowledge-equipment-handoff":
        case "clear-option":
        case "target-up":
        case "target-down":
        case "set-target-level":
            return true;
        default:
            return false;
    }
}
function equipmentRecipe(value) {
    return value === "permanent-items" || value === "lump-sum" ? value : null;
}
function prefersReducedMotion() {
    return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}
//# sourceMappingURL=actions.js.map