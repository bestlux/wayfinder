import { MODULE_ID } from "../../constants.js";
import { renderHandlebarsTemplate } from "../../shared/foundry-compat.js";
import { markWayfinderKeyboardFocus } from "./foundry-keyboard-focus-service.js";
export async function hydratePickerPreview(inputs, option, buildPreview) {
    if (!option)
        return null;
    const spell = inputs.step.kind === "spell-choice";
    const selected = inputs.selectedValues.includes(option.value);
    const selectedValue = spell ? (selected ? option.value : "") : (inputs.selectedValues[0] ?? "");
    const preview = await buildPreview(option, selectedValue);
    if (!spell || !preview)
        return preview;
    return { ...preview, selected, selectedLabel: selected ? "Remove from draft" : "Add to draft" };
}
/** Keep mounted rows and the virtual list's next window in sync with the live preview. */
export function markPickerPreview(results, value) {
    results.querySelector(".option-row.previewing")?.classList.remove("previewing");
    results
        .querySelector(`[data-wayfinder-action="preview-option"][data-value="${CSS.escape(value)}"]`)
        ?.closest(".option-row")
        ?.classList.add("previewing");
    results.dispatchEvent(new CustomEvent("wayfinder-picker-preview", { detail: value }));
}
export function closePickerMenu(root) {
    const menu = root.querySelector("[data-wayfinder-filter-menu].is-open");
    if (!menu)
        return;
    menu.classList.remove("is-open");
    const trigger = menu.querySelector(".picker-filter-trigger");
    trigger?.classList.remove("is-open");
    trigger?.setAttribute("aria-expanded", "false");
    menu.querySelector(".picker-filter-panel")?.remove();
}
/** Document and enrichment waits must not occupy Foundry's render queue or replace the browser. */
export async function showPickerPreview(request) {
    const { root, session, value, previewValueByStepId, buildPreview, isCurrent, onActionClick } = request;
    const pane = root.querySelector(".preview-pane[data-wayfinder-preview-value]");
    const results = root.querySelector("[data-wayfinder-option-list]");
    const stepId = session.basePane.stepId;
    if (!pane || !results || pane.dataset.stepId !== stepId || results.dataset.stepId !== stepId || !isCurrent())
        return;
    closePickerMenu(results);
    if (pane.dataset.wayfinderPreviewValue === value)
        return;
    const option = session.options.find((entry) => entry.value === value);
    if (!option)
        return;
    session.previewValue = value;
    previewValueByStepId.set(stepId, value);
    markPickerPreview(results, value);
    pane.dataset.wayfinderPreviewValue = value;
    pane.setAttribute("aria-busy", "true");
    const pending = pane.ownerDocument.createElement("div");
    pending.className = "preview-empty";
    pending.setAttribute("role", "status");
    pending.textContent = `${option.name} · ${game.i18n.localize("wayfinder-pf2e.PickerPreview.Loading")}`;
    pane.replaceChildren(pending);
    // This node identifies the request even across A → B → A and a full render on the same step.
    const canCommit = () => pending.isConnected && pending.parentElement === pane && isCurrent();
    try {
        const preview = await hydratePickerPreview(session, option, buildPreview);
        if (!canCommit())
            return;
        if (!preview)
            throw new Error("Picker preview unavailable.");
        const html = await renderHandlebarsTemplate(`modules/${MODULE_ID}/templates/wayfinder/picker-preview.hbs`, {
            activePane: { ...session.basePane, preview },
        });
        if (!canCommit())
            return;
        pane.innerHTML = html;
        markWayfinderKeyboardFocus(pane);
        for (const button of pane.querySelectorAll(":scope > .preview-banner > .preview-actions > [data-wayfinder-action]")) {
            button.addEventListener("click", onActionClick);
        }
        pane.removeAttribute("aria-busy");
    }
    catch (error) {
        if (!canCommit())
            return;
        console.error("PF2E Wayfinder could not load the picker preview", error);
        pane.dataset.wayfinderPreviewValue = "";
        pending.textContent = `${option.name} · ${game.i18n.localize("wayfinder-pf2e.PickerPreview.Retry")}`;
        pane.removeAttribute("aria-busy");
    }
}
//# sourceMappingURL=picker-preview.js.map