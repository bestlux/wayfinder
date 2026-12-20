import { restoreEquipmentFocus } from "./equipment-accessibility.js";
import { markWayfinderKeyboardFocus } from "./foundry-keyboard-focus-service.js";
import { EQUIPMENT_CART_PART, EQUIPMENT_DETAIL_PART } from "./starting-equipment-render-session.js";
/** Keep the scroll container, surviving lines and review focus target during a coin edit. */
export function updateEquipmentCart(root, parts, focusIds) {
    const cart = root.querySelector(`[data-application-part="${EQUIPMENT_CART_PART}"]`);
    const next = parts[EQUIPMENT_CART_PART];
    const lines = cart?.querySelector(":scope > .equipment-cart-lines");
    const freshLines = next?.querySelector(":scope > .equipment-cart-lines");
    const footer = cart?.querySelector(":scope > footer");
    const freshFooter = next?.querySelector(":scope > footer");
    const announcement = cart?.firstElementChild;
    const freshAnnouncement = next?.firstElementChild;
    if (!cart ||
        !next ||
        !lines ||
        !freshLines ||
        !footer ||
        !freshFooter ||
        !announcement?.matches('[role="status"]') ||
        !freshAnnouncement?.matches('[role="status"]') ||
        cart.dataset.stepId !== next.dataset.stepId ||
        cart.className !== next.className ||
        lines.nextElementSibling !== footer ||
        freshLines.nextElementSibling !== freshFooter ||
        footer !== cart.lastElementChild ||
        freshFooter !== next.lastElementChild) {
        return null;
    }
    const existing = cartRows(lines);
    const incoming = cartRows(freshLines);
    if (!existing || !incoming)
        return null;
    // Purchases can add and remove lines. Leave unexpected reordering to Foundry.
    const retained = [...existing.keys()].filter((id) => incoming.has(id));
    if ([...incoming.keys()].filter((id) => existing.has(id)).some((id, i) => retained[i] !== id))
        return null;
    // A changed price, allowance, action or diagnostic still goes through Foundry.
    const detail = parts[EQUIPMENT_DETAIL_PART];
    if (detail) {
        markWayfinderKeyboardFocus(detail);
        if (detail.isEqualNode(root.querySelector(`[data-application-part="${EQUIPMENT_DETAIL_PART}"]`))) {
            delete parts[EQUIPMENT_DETAIL_PART];
        }
    }
    markWayfinderKeyboardFocus(next);
    const bind = [];
    for (const [id, removed] of existing) {
        if (incoming.has(id))
            continue;
        // Move focus directly to a surviving line or the review footer before disconnecting it.
        if (focusIds && removed.contains(cart.ownerDocument.activeElement))
            restoreEquipmentFocus(cart, focusIds);
        removed.remove();
    }
    let cursor = lines.firstElementChild;
    for (const [id, fresh] of incoming) {
        const line = existing.get(id);
        if (line)
            cursor = line.nextElementSibling;
        if (line && updateLine(line, fresh))
            continue;
        if (line)
            line.replaceWith(fresh);
        else
            lines.insertBefore(fresh, cursor);
        bind.push(fresh);
    }
    // Keep the live region connected when announcing the new totals.
    if (announcement.textContent !== freshAnnouncement.textContent) {
        announcement.textContent = freshAnnouncement.textContent;
    }
    while (announcement.nextSibling !== lines)
        announcement.nextSibling.remove();
    while (freshAnnouncement.nextSibling !== freshLines)
        cart.insertBefore(freshAnnouncement.nextSibling, lines);
    if (!footer.isEqualNode(freshFooter)) {
        footer.replaceChildren(...freshFooter.childNodes);
        bind.push(footer);
    }
    delete parts[EQUIPMENT_CART_PART];
    return bind;
}
function cartRows(container) {
    const rows = new Map();
    for (const child of container.children) {
        if (!(child instanceof HTMLElement) || !child.matches(".equipment-cart-line"))
            return null;
        const id = child.dataset.wayfinderFocusId;
        if (!id || rows.has(id))
            return null;
        rows.set(id, child);
    }
    return rows;
}
/** Only price and quantity may differ. A structural change needs fresh controls. */
function updateLine(line, fresh) {
    const field = line.querySelector("[data-wayfinder-equipment-quantity]");
    const price = line.querySelector(".equipment-cart-price");
    if (!field || !price)
        return line.isEqualNode(fresh);
    const nextField = fresh.querySelector("[data-wayfinder-equipment-quantity]");
    const nextPrice = fresh.querySelector(".equipment-cart-price");
    if (!nextField || !nextPrice)
        return false;
    nextField.dataset.wayfinderCommittedValue = nextField.defaultValue;
    if (line.isEqualNode(fresh))
        return true;
    const prior = line.cloneNode(true);
    const priorField = prior.querySelector("[data-wayfinder-equipment-quantity]");
    // Foundry can leave an empty inline style on a mounted quantity control.
    if (priorField.getAttribute("style") === "" && !nextField.hasAttribute("style"))
        priorField.removeAttribute("style");
    priorField.dataset.wayfinderCommittedValue = nextField.defaultValue;
    priorField.defaultValue = nextField.defaultValue;
    prior.querySelector(".equipment-cart-price").textContent = nextPrice.textContent;
    for (const button of prior.querySelectorAll("button[aria-busy]"))
        button.removeAttribute("aria-busy");
    if (!prior.isEqualNode(fresh))
        return false;
    if (price.textContent !== nextPrice.textContent)
        price.textContent = nextPrice.textContent;
    // Leave unfinished edits on other lines alone. The original change/blur listeners stay bound.
    if (field.defaultValue !== nextField.defaultValue) {
        field.value = field.defaultValue = field.dataset.wayfinderCommittedValue = nextField.defaultValue;
    }
    return true;
}
//# sourceMappingURL=equipment-cart-update.js.map