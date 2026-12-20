import { markWayfinderKeyboardFocus } from "./foundry-keyboard-focus-service.js";
import { EQUIPMENT_CATALOGUE_PART, EQUIPMENT_DETAIL_PART } from "./starting-equipment-render-session.js";
/** Patch only the closed filter bar. Foundry owns structural changes, panels and diagnostics. */
export function updateEquipmentFilterBar(root, result) {
    const current = root.querySelector(`[data-application-part="${EQUIPMENT_CATALOGUE_PART}"]`);
    const detail = root.querySelector(`[data-application-part="${EQUIPMENT_DETAIL_PART}"]`);
    const next = result[EQUIPMENT_CATALOGUE_PART];
    const nextDetail = result[EQUIPMENT_DETAIL_PART];
    if (!current || !detail || !next || !nextDetail)
        return false;
    // A new preview, a changed price or a lost purchase action must update the detail pane.
    markWayfinderKeyboardFocus(nextDetail);
    if (!detail.isEqualNode(nextDetail))
        return false;
    const bar = current.firstElementChild;
    const freshBar = next.firstElementChild;
    const count = current.lastElementChild;
    const freshCount = next.lastElementChild;
    if (current.dataset.stepId !== next.dataset.stepId ||
        current.childElementCount !== 2 ||
        next.childElementCount !== 2 ||
        !bar?.matches(".equipment-filter-row") ||
        !freshBar?.matches(".equipment-filter-row") ||
        !count?.matches(".equipment-result-count") ||
        !freshCount?.matches(".equipment-result-count") ||
        bar.childElementCount !== freshBar.childElementCount) {
        return false;
    }
    // Validate the entire row before writing. Position alone cannot identify a filter.
    const controls = [...bar.children].map((control, i) => [control, freshBar.children[i]]);
    for (const [control, fresh] of controls) {
        if (control.isEqualNode(fresh))
            continue;
        if (!(control instanceof HTMLButtonElement && fresh instanceof HTMLButtonElement) ||
            control.disabled !== fresh.disabled ||
            !control.dataset.wayfinderFocusId ||
            control.dataset.wayfinderFocusId !== fresh.dataset.wayfinderFocusId ||
            control.dataset.wayfinderAction !== fresh.dataset.wayfinderAction ||
            control.dataset.filterKey !== fresh.dataset.filterKey ||
            control.dataset.value !== fresh.dataset.value) {
            return false;
        }
    }
    // Use the newly rendered template for labels, counts and accessibility state.
    // Keeping the actual buttons avoids blur, scroll restoration and a second focus layout.
    Object.assign(current.dataset, next.dataset);
    for (const [control, fresh] of [...controls, [count, freshCount]]) {
        if (control.className !== fresh.className)
            control.className = fresh.className;
        for (const name of ["aria-pressed", "aria-expanded", "aria-live"]) {
            const value = fresh.getAttribute(name);
            if (value === control.getAttribute(name))
                continue;
            if (value === null)
                control.removeAttribute(name);
            else
                control.setAttribute(name, value);
        }
        if (control.innerHTML !== fresh.innerHTML)
            control.replaceChildren(...fresh.childNodes);
    }
    return true;
}
//# sourceMappingURL=equipment-filter-bar.js.map