export const EQUIPMENT_POLICY_PART = "equipment-policy";
export const EQUIPMENT_CATALOGUE_PART = "equipment-catalogue";
export const EQUIPMENT_DETAIL_PART = "equipment-detail";
export const EQUIPMENT_CART_PART = "equipment-cart";
export const EQUIPMENT_STATUS_PART = "equipment-status";
export const EQUIPMENT_RENDER_PARTS = [
    EQUIPMENT_POLICY_PART,
    EQUIPMENT_CATALOGUE_PART,
    EQUIPMENT_DETAIL_PART,
    EQUIPMENT_CART_PART,
    EQUIPMENT_STATUS_PART,
];
export function startingEquipmentRenderIdentity(draft, stepId, sourceRevision) {
    const acquisition = draft.acquisition;
    return {
        stepId,
        targetLevel: draft.targetLevel,
        policyRevision: acquisition
            ? `${acquisition.draftId}:${acquisition.batchId}:${acquisition.policySnapshot?.fingerprint ?? "awaiting-authority"}`
            : "not-initialized",
        sourceRevision,
    };
}
export function createStartingEquipmentRenderSession(args) {
    return {
        identity: { ...args.identity },
        viewRevision: args.viewRevision,
        step: args.step,
        evaluation: args.evaluation,
        pane: args.pane,
    };
}
export function canDeriveStartingEquipmentRender(session, identity, request) {
    return (sameStartingEquipmentRenderIdentity(session.identity, identity) &&
        request.stepId === identity.stepId &&
        request.sourceRevision === identity.sourceRevision &&
        request.viewRevision > session.viewRevision);
}
export function advanceStartingEquipmentRenderSession(session, request, pane) {
    if (request.stepId !== session.identity.stepId || request.sourceRevision !== session.identity.sourceRevision) {
        throw new Error("Starting-equipment render request belongs to another prepared session.");
    }
    if (request.viewRevision <= session.viewRevision) {
        throw new Error("Starting-equipment render request is stale.");
    }
    return { ...session, viewRevision: request.viewRevision, pane };
}
/**
 * A preview or cart update does not replace the catalogue. Keep its last ready
 * session authoritative so the stable host is not reprojected from an error
 * pane's deliberately empty records and the selected row remains retryable.
 */
export function commitStartingEquipmentRenderSession(current, prepared, request) {
    if ((request.intent === "preview" || request.intent === "cart") && prepared?.pane.catalogue.state !== "ready") {
        return current;
    }
    return prepared;
}
/** Carry cancelled filter changes into a later preview and pending cart edits into any later update. */
export function startingEquipmentPartialIntent(intent, pendingCart, pendingView) {
    if (pendingCart || (intent === "cart" && pendingView))
        return "quantity";
    if (intent === "preview" && pendingView)
        return "facet";
    return intent;
}
export function startingEquipmentPartsForIntent(intent) {
    switch (intent) {
        case "search":
        case "facet":
        case "window":
            return [EQUIPMENT_CATALOGUE_PART, EQUIPMENT_DETAIL_PART];
        case "preview":
            return [EQUIPMENT_DETAIL_PART];
        case "recipe":
            return [EQUIPMENT_POLICY_PART, EQUIPMENT_STATUS_PART];
        case "cart":
            return [EQUIPMENT_DETAIL_PART, EQUIPMENT_CART_PART, EQUIPMENT_STATUS_PART];
        case "quantity":
            return [...EQUIPMENT_RENDER_PARTS];
    }
}
/** Coin changes patch affordability in the stable host. Allowances also change the policy summary. */
export function startingEquipmentCartIntent(draft, command) {
    const line = command.type === "add-line"
        ? command.line
        : command.type === "remove-line" || command.type === "set-quantity"
            ? draft.acquisition?.lines.find((candidate) => candidate.lineId === command.lineId)
            : null;
    if (line?.funding.lane === "currency")
        return "cart";
    if (line?.funding.lane === "allowance")
        return "quantity";
    return undefined;
}
export function canUseStartingEquipmentCommandPartial(draft, intent) {
    const acquisition = draft.acquisition;
    if (!acquisition || draft.acquisitionCorrupt)
        return false;
    if (intent === "recipe")
        return acquisition.policySnapshot === null;
    return acquisition.policySnapshot !== null && acquisition.disposition.kind === "unreviewed";
}
function sameStartingEquipmentRenderIdentity(left, right) {
    return (left.stepId === right.stepId &&
        left.targetLevel === right.targetLevel &&
        left.policyRevision === right.policyRevision &&
        left.sourceRevision === right.sourceRevision);
}
//# sourceMappingURL=starting-equipment-render-session.js.map