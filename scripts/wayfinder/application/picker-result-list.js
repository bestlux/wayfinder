/** Own only the mounted result window. Queries, selection and preview authority stay with the picker session. */
export class PickerResultListHost {
    #window = null;
    #focus = null;
    #previous = null;
    captureFocus(content) {
        const button = content.querySelector(".option-row button:focus");
        this.#focus =
            button?.dataset.stepId && button.dataset.value
                ? {
                    stepId: button.dataset.stepId,
                    value: button.dataset.value,
                    select: button.classList.contains("option-select"),
                }
                : null;
    }
    mount(root, pane, onClick, scrollById, preview) {
        const previous = this.#previous;
        const focus = this.#focus;
        const heights = this.#window?.heights;
        this.dispose();
        if (pane?.kind !== "spell-choice" && pane?.kind !== "pick-item")
            return;
        const viewport = root.querySelector(".option-browser-scroll");
        if (!viewport || viewport.dataset.stepId !== pane.stepId)
            return;
        this.#previous = pane;
        const sameStep = previous?.stepId === pane.stepId;
        const changed = sameStep &&
            (previous.search !== pane.search ||
                previous.options.length !== pane.options.length ||
                previous.options.some((option, index) => option.value !== pane.options[index]?.value));
        const id = viewport.dataset.wayfinderScrollId;
        if (changed && id)
            scrollById.set(id, 0);
        const list = viewport.querySelector("[data-wayfinder-virtual-list]");
        if (list) {
            this.#window = new PickerWindow(viewport, list, pane, onClick, preview, sameStep ? heights : undefined);
            this.#window.restore(id ? (scrollById.get(id) ?? 0) : 0);
        }
        else if (changed) {
            viewport.scrollTop = 0;
        }
        if (focus?.stepId === pane.stepId) {
            const index = pane.options.findIndex((option) => option.value === focus.value);
            if (index < 0) {
                viewport.querySelector("[data-wayfinder-search]")?.focus({ preventScroll: true });
            }
            else if (this.#window) {
                this.#window.focus(index, focus.select);
            }
            else {
                const selector = focus.select ? ".option-select" : ".option-main";
                viewport.querySelectorAll(selector)[index]?.focus({ preventScroll: true });
            }
        }
    }
    dispose() {
        this.#window?.dispose();
        this.#window = null;
        this.#previous = null;
        this.#focus = null;
    }
}
// This lower bound matches the CSS min-height. A wrapping name, source or disclosure can only increase it.
const MIN_HEIGHT = 46;
const OVERSCAN = 8;
/** The list uses normal-flow rows between two padding bands. Keep measured heights so a scrolled
 * disclosure remains readable without fixing every result to the tallest possible row. */
class PickerWindow {
    viewport;
    list;
    pane;
    onClick;
    preview;
    heights;
    #mounted = new Map();
    #offsets;
    #sizes;
    #header;
    #results;
    #first = 0;
    #tabStop = 0;
    #lastEnd = -1;
    #focused = -1;
    #refreshFrame = null;
    constructor(viewport, list, pane, onClick, preview, heights = new Map()) {
        this.viewport = viewport;
        this.list = list;
        this.pane = pane;
        this.onClick = onClick;
        this.preview = preview;
        this.heights = heights;
        this.#header = viewport.querySelector(".browser-header");
        this.#results = list.closest("[data-wayfinder-option-list]") ?? list;
        this.#offsets = new Float64Array(pane.options.length + 1);
        this.#reindex();
        list.style.paddingBottom = this.#offsets[pane.options.length] + "px";
        this.#sizes = new ResizeObserver(this.#resize);
        this.#sizes.observe(viewport);
        if (this.#header)
            this.#sizes.observe(this.#header);
        viewport.addEventListener("scroll", this.#sync, { passive: true });
        list.addEventListener("keydown", this.#onKey);
        list.addEventListener("focusin", this.#sync);
        list.addEventListener("focusout", this.#onFocusOut);
        this.#results.addEventListener("wayfinder-picker-preview", this.#onPreview);
    }
    dispose() {
        this.#sizes.disconnect();
        if (this.#refreshFrame !== null)
            cancelAnimationFrame(this.#refreshFrame);
        this.viewport.removeEventListener("scroll", this.#sync);
        this.list.removeEventListener("keydown", this.#onKey);
        this.list.removeEventListener("focusin", this.#sync);
        this.list.removeEventListener("focusout", this.#onFocusOut);
        this.#results.removeEventListener("wayfinder-picker-preview", this.#onPreview);
    }
    restore(scrollTop) {
        this.viewport.scrollTop = scrollTop;
        this.#sync();
    }
    #onPreview = (event) => {
        this.preview = event.detail;
        for (const [index, row] of this.#mounted)
            row.classList.toggle("previewing", this.pane.options[index].value === this.preview);
    };
    #reindex() {
        this.pane.options.forEach((option, index) => {
            this.#offsets[index + 1] = this.#offsets[index] + (this.heights.get(option.value) ?? MIN_HEIGHT);
        });
    }
    #resize = (entries) => {
        let changed = false;
        for (const entry of entries) {
            const index = Number(entry.target.dataset.pickerIndex);
            const option = this.pane.options[index];
            const height = entry.borderBoxSize[0]?.blockSize;
            if (!option || !height || height === (this.heights.get(option.value) ?? MIN_HEIGHT))
                continue;
            this.heights.set(option.value, height);
            changed = true;
        }
        if (changed) {
            // Adjust the viewport by the exact delta above the first visible option, including large jumps.
            const before = this.#offsets[this.#first];
            const atEnd = this.viewport.scrollTop + this.viewport.clientHeight >=
                Math.min(this.viewport.scrollHeight, this.list.offsetTop + this.#offsets[this.pane.options.length]) - 1;
            this.#reindex();
            this.#lastEnd = -1;
            const delta = this.#offsets[this.#first] - before;
            if (atEnd)
                this.viewport.scrollTop = this.viewport.scrollHeight;
            else if (delta)
                this.viewport.scrollTop += delta;
        }
        // An observer delivery must not register new observations at the same depth.
        // Rows already in the window flow naturally. Scrolls still update coverage synchronously.
        this.#refreshFrame ??= requestAnimationFrame(() => {
            this.#refreshFrame = null;
            this.#sync();
        });
    };
    #indexAt(y) {
        let low = 0, high = this.pane.options.length;
        while (high - low > 1) {
            const middle = Math.floor((low + high) / 2);
            if (this.#offsets[middle] <= y)
                low = middle;
            else
                high = middle;
        }
        return low;
    }
    #onFocusOut = (event) => {
        if (!this.list.contains(event.relatedTarget))
            this.#sync();
    };
    #sync = () => {
        const { viewport, list, pane } = this;
        const first = this.#indexAt(viewport.scrollTop + (this.#header?.offsetHeight ?? 0) - list.offsetTop);
        const start = Math.max(0, first - OVERSCAN);
        const end = Math.min(pane.options.length, first + Math.ceil(viewport.clientHeight / MIN_HEIGHT) + 1 + OVERSCAN);
        const focused = Number(list.querySelector(".option-row:focus-within")?.dataset.pickerIndex ?? -1);
        if (this.#first === first && this.#lastEnd === end && this.#focused === focused)
            return;
        this.#first = first;
        this.#lastEnd = end;
        this.#focused = focused;
        this.#tabStop = focused < 0 ? first : focused;
        const needed = new Set();
        for (let i = start; i < end; i++)
            needed.add(i);
        if (focused >= 0)
            needed.add(focused);
        for (const [i, row] of this.#mounted) {
            if (needed.has(i))
                continue;
            this.#sizes.unobserve(row);
            row.remove();
            this.#mounted.delete(i);
        }
        list.style.paddingTop = this.#offsets[start] + "px";
        list.style.paddingBottom = this.#offsets[pane.options.length] - this.#offsets[end] + "px";
        let cursor = list.firstChild;
        for (const i of [...needed].sort((a, b) => a - b)) {
            let row = this.#mounted.get(i);
            if (!row) {
                row = createPickerRow(list.ownerDocument, pane.options[i], pane.stepId, i, pane.options.length, this.onClick, this.preview);
                this.#mounted.set(i, row);
                list.insertBefore(row, cursor);
                this.#sizes.observe(row, { box: "border-box" });
            }
            // A focused control must never be recycled or detached during a pointer scroll.
            const pin = i < start || i >= end;
            row.toggleAttribute("data-focus-pin", pin);
            row.style.top = pin ? this.#offsets[i] + "px" : "";
            const tabIndex = i === this.#tabStop ? 0 : -1;
            for (const button of row.children) {
                const control = button;
                if (control.tabIndex !== tabIndex)
                    control.tabIndex = tabIndex;
            }
            cursor = row.nextSibling;
        }
    };
    focus(index, select) {
        const top = this.list.offsetTop + this.#offsets[index];
        const bottom = this.list.offsetTop + this.#offsets[index + 1];
        const header = this.#header?.offsetHeight ?? 0;
        if (top < this.viewport.scrollTop + header)
            this.viewport.scrollTop = top - header;
        else if (bottom > this.viewport.scrollTop + this.viewport.clientHeight)
            this.viewport.scrollTop = bottom - this.viewport.clientHeight;
        this.#sync();
        this.#mounted
            .get(index)
            ?.querySelector(select ? ".option-select" : ".option-main")
            ?.focus({ preventScroll: true });
    }
    #onKey = (event) => {
        if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey)
            return;
        const last = this.pane.options.length - 1;
        const page = Math.max(1, this.viewport.clientHeight - (this.#header?.offsetHeight ?? 0));
        const index = this.#tabStop;
        let next;
        switch (event.key) {
            case "Home":
                next = 0;
                break;
            case "End":
                next = last;
                break;
            case "ArrowUp":
                next = Math.max(0, index - 1);
                break;
            case "ArrowDown":
                next = Math.min(last, index + 1);
                break;
            case "PageUp":
                next = Math.max(0, Math.min(index - 1, this.#indexAt(this.#offsets[index] - page)));
                break;
            case "PageDown":
                next = Math.min(last, Math.max(index + 1, this.#indexAt(this.#offsets[index] + page)));
                break;
            default:
                return;
        }
        event.preventDefault();
        event.stopPropagation();
        this.focus(next, event.target.classList.contains("option-select"));
    };
}
function createPickerRow(doc, option, stepId, index, total, onClick, preview) {
    const row = doc.createElement("article");
    row.className = "option-row";
    row.classList.toggle("previewing", preview === undefined ? option.previewing : preview === option.value);
    row.classList.toggle("selected", option.selected);
    row.dataset.pickerIndex = String(index);
    row.classList.toggle("picker-even", index % 2 === 1);
    row.setAttribute("role", "listitem");
    row.setAttribute("aria-posinset", String(index + 1));
    row.setAttribute("aria-setsize", String(total));
    function button(className, action) {
        const node = doc.createElement("button");
        node.type = "button";
        node.className = className;
        node.dataset.wayfinderAction = action;
        node.dataset.stepId = stepId;
        node.dataset.value = option.value;
        node.dataset.keyboardFocus = "true";
        node.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown Home End PageUp PageDown");
        node.addEventListener("click", onClick);
        row.append(node);
        return node;
    }
    function span(target, className, text = "") {
        const node = doc.createElement("span");
        node.className = className;
        node.textContent = text;
        target.append(node);
        return node;
    }
    const main = button("option-main", "preview-option");
    const image = doc.createElement("img");
    image.alt = "";
    image.src = option.img;
    main.append(image);
    const copy = span(main, "option-copy");
    const title = span(copy, "option-title-row");
    span(title, "option-name", option.name);
    const spell = "rankLabel" in option;
    if (spell)
        span(title, "option-rank", option.rankLabel);
    else if (option.level)
        span(title, "option-rank", "Level " + option.level);
    if (option.rarity)
        span(title, "option-rarity rarity-" + option.rarity, option.rarity);
    span(copy, "option-source", option.sourceLabel);
    if (!spell && option.disclosure) {
        const disclosure = span(copy, "option-disclosure", option.disclosure);
        const icon = doc.createElement("i");
        icon.className = "fa-solid fa-triangle-exclamation";
        disclosure.prepend(icon);
    }
    const select = button("option-select", spell ? "toggle-spell-choice" : "select-option");
    select.classList.toggle("is-selected", option.selected);
    if (spell)
        select.dataset.spellIntent = option.selected ? "remove" : "add";
    select.textContent = spell ? (option.selected ? "Remove" : "Add") : option.selected ? "Chosen" : "Choose";
    select.setAttribute("aria-label", select.textContent + " " + option.name);
    if (!spell && option.selected) {
        const icon = doc.createElement("i");
        icon.className = "fa-solid fa-check";
        select.prepend(icon);
    }
    return row;
}
//# sourceMappingURL=picker-result-list.js.map