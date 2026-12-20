import type { StartingEquipmentCataloguePaneRow } from "../view-models.js";

export interface EquipmentStableCatalogueRow {
  readonly sourceUuid: string;
  readonly name: string;
  readonly previewAriaLabel: string;
  readonly previewFocusId: string;
  readonly levelLabel: string;
  readonly rarity: string;
  readonly rarityLabel: string;
  readonly itemType: string;
  readonly itemTypeLabel: string;
  readonly typeIcon: string;
  readonly sourceLabel: string;
  readonly comparisonLabel: string | null;
  readonly unavailableReason: string | null;
  readonly priceLabel: string;
  readonly pricePending?: boolean;
  readonly canAdd: boolean;
  readonly quickAdd?: StartingEquipmentCataloguePaneRow["quickAdd"];
  readonly previewing: boolean;
}

export interface EquipmentStableCatalogueProjection {
  readonly keepViewport?: boolean;
  /** Changes for any visible row state change. */
  readonly key: string;
  /** Identifies the ordered source UUID sequence; equal keys guarantee equal order. */
  readonly orderKey: string;
  readonly stepId: string;
  /** Authoritative render identity mirrored onto the durable host and viewport. */
  readonly renderedQuery: string;
  readonly totalResultCount: number;
  readonly resultOffset: number;
  readonly resultLimit: number;
  readonly viewRevision: number;
  readonly sourceRevision: number;
  readonly criteriaRevision: number;
  readonly sourceUuids: readonly string[];
  readonly rowAt: (index: number) => EquipmentStableCatalogueRow;
}

export interface EquipmentStableCatalogueOptions {
  readonly host: HTMLElement;
  readonly viewport: HTMLElement;
  readonly canvas: HTMLElement;
  readonly rowHeightPx?: number;
  readonly rowsBehind?: number;
  readonly rowsAhead?: number;
  readonly previousPageButton?: HTMLButtonElement | null;
  readonly nextPageButton?: HTMLButtonElement | null;
  readonly onPreview?: (row: EquipmentStableCatalogueRow, button: HTMLButtonElement, stepId: string) => void;
  readonly onQuickAdd?: (event: Event) => void;
}

interface EquipmentStableCatalogueRange {
  readonly start: number;
  readonly end: number;
}

interface MountedEquipmentRow {
  readonly add: HTMLButtonElement;
  readonly root: HTMLElement;
  readonly button: HTMLButtonElement;
  readonly name: HTMLElement;
  readonly level: HTMLElement;
  readonly rarity: HTMLElement;
  readonly comparison: HTMLElement;
  readonly meta: HTMLElement;
  readonly price: HTMLElement;
  readonly icon: HTMLElement;
  row: EquipmentStableCatalogueRow;
  index: number;
}

const DEFAULT_ROW_HEIGHT_PX = 72;
// Large jumps already mount their destination synchronously. Keep a short buffer for ordinary scrolling.
const DEFAULT_ROWS_BEHIND = 3;
const DEFAULT_ROWS_AHEAD = 6;
const ROW_HEIGHT_CUSTOM_PROPERTY = "--wayfinder-equipment-result-row-height";

/**
 * A fixed-height catalogue renderer whose viewport and canvas survive scroll changes.
 *
 * Rows are mounted directly from a complete lightweight projection. The controller
 * never asks Foundry to render, hydrate, prepare, or price an item. Transaction and
 * exact-price authority remain outside this browse-only boundary.
 */
export class EquipmentStableCatalogue {
  readonly #host: HTMLElement;
  readonly #viewport: HTMLElement;
  readonly #canvas: HTMLElement;
  #rowHeightPx: number;
  readonly #heightProbe: HTMLElement | null;
  readonly #rowsBehind: number;
  readonly #rowsAhead: number;
  readonly #resizeObserver: ResizeObserver | null;
  readonly #previousPageButton: HTMLButtonElement | null;
  readonly #nextPageButton: HTMLButtonElement | null;
  readonly #onPreview: EquipmentStableCatalogueOptions["onPreview"];
  readonly #onQuickAdd: EquipmentStableCatalogueOptions["onQuickAdd"];
  readonly #mountedBySourceUuid = new Map<string, MountedEquipmentRow>();
  #projection: EquipmentStableCatalogueProjection | null = null;
  #indexBySourceUuid = new Map<string, number>();
  #mountedRange: EquipmentStableCatalogueRange = { start: 0, end: 0 };
  #orderIndexBuildCount = 0;
  #lastScrollTop = 0;
  #direction: -1 | 0 | 1 = 0;
  #frame: number | null = null;
  #disposed = false;

  constructor(options: EquipmentStableCatalogueOptions) {
    this.#host = options.host;
    this.#viewport = options.viewport;
    this.#canvas = options.canvas;
    this.#heightProbe = options.rowHeightPx === undefined ? createHeightProbe(this.#viewport) : null;
    this.#rowHeightPx = positiveInteger(options.rowHeightPx, DEFAULT_ROW_HEIGHT_PX);
    this.#rowsBehind = nonNegativeInteger(options.rowsBehind, DEFAULT_ROWS_BEHIND);
    this.#rowsAhead = nonNegativeInteger(options.rowsAhead, DEFAULT_ROWS_AHEAD);
    this.#previousPageButton = options.previousPageButton ?? null;
    this.#nextPageButton = options.nextPageButton ?? null;
    this.#onPreview = options.onPreview;
    this.#onQuickAdd = options.onQuickAdd;

    this.#viewport.classList.add("is-stable-catalogue");
    this.#viewport.addEventListener("scroll", this.#onScroll, { passive: true });
    this.#viewport.addEventListener("focusout", this.#onFocusOut);
    this.#canvas.addEventListener("click", this.#onCanvasClick);
    this.#previousPageButton?.addEventListener("click", this.#onPreviousPage);
    this.#nextPageButton?.addEventListener("click", this.#onNextPage);
    const ResizeObserverConstructor = this.#viewport.ownerDocument.defaultView?.ResizeObserver;
    this.#resizeObserver = ResizeObserverConstructor ? new ResizeObserverConstructor(this.#onResize) : null;
    this.#resizeObserver?.observe(this.#viewport);
    if (this.#heightProbe) this.#resizeObserver?.observe(this.#heightProbe);
  }

  setProjection(projection: EquipmentStableCatalogueProjection, restoreScrollTop?: number): void {
    this.#assertActive();
    const preservesOrder =
      this.#projection !== null &&
      this.#projection.orderKey === projection.orderKey &&
      this.#projection.sourceUuids.length === projection.sourceUuids.length;
    // Cart and preview updates change row facts without moving the viewport. ResizeObserver
    // handles any subsequent change to available height, including a taller cart.
    if (
      projection.keepViewport &&
      preservesOrder &&
      this.#resizeObserver &&
      this.#projection?.criteriaRevision === projection.criteriaRevision &&
      this.#projection.sourceRevision === projection.sourceRevision &&
      restoreScrollTop === this.#lastScrollTop
    ) {
      this.#projection = projection;
      this.#patchProjectionDatasets(projection);
      for (const mounted of this.#mountedBySourceUuid.values()) {
        const row = this.#rowAt(mounted.index);
        if (row !== mounted.row) patchMountedRow(mounted, row);
      }
      return;
    }
    if (!preservesOrder) {
      const indices = new Map<string, number>();
      projection.sourceUuids.forEach((sourceUuid, index) => {
        if (!sourceUuid || indices.has(sourceUuid)) {
          throw new TypeError("Stable equipment catalogue rows require unique source UUIDs.");
        }
        indices.set(sourceUuid, index);
      });
      this.#indexBySourceUuid = indices;
    }

    // Read geometry before changing the canvas. Restore the final window in the same pass.
    const priorHeight = this.#rowHeightPx;
    const height = this.#measuredRowHeight();
    const viewportHeight = this.#viewport.clientHeight;
    // A filter can reset the window before the browser dispatches a pending scroll event.
    const scrollTop = this.#viewport.scrollTop;
    const totalHeight = projection.sourceUuids.length * height;
    const requested = restoreScrollTop ?? (scrollTop / priorHeight) * height;
    const target = clamp(Number.isFinite(requested) ? requested : 0, 0, Math.max(0, totalHeight - viewportHeight));
    const focused = this.#focusedSourceUuid();
    this.#projection = projection;
    this.#rowHeightPx = height;
    this.#patchProjectionDatasets(projection);
    if (!preservesOrder) this.#viewport.dataset.orderIndexBuildCount = String(++this.#orderIndexBuildCount);
    if (!preservesOrder || priorHeight !== height) this.#canvas.style.height = `${totalHeight}px`;
    if (target !== scrollTop) this.#viewport.scrollTop = target;
    this.#lastScrollTop = target;
    if (focused && !this.#indexBySourceUuid.has(focused)) this.#viewport.focus({ preventScroll: true });

    const visible = this.#visibleRange(target, viewportHeight);
    // Keep already mounted neighbours when the filter changes. Dropping the overscan
    // would destroy and recreate the very same controls on the next frame.
    const reuse = containsRange(this.#mountedRange, visible) && this.#mountedRange.end > 0;
    this.#bindRange(reuse ? this.#overscanRange(visible) : this.#emergencyRange(visible), visible);
    if (!reuse) this.#scheduleFrame();
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#viewport.removeEventListener("scroll", this.#onScroll);
    this.#viewport.removeEventListener("focusout", this.#onFocusOut);
    this.#canvas.removeEventListener("click", this.#onCanvasClick);
    this.#previousPageButton?.removeEventListener("click", this.#onPreviousPage);
    this.#nextPageButton?.removeEventListener("click", this.#onNextPage);
    this.#resizeObserver?.disconnect();
    this.#heightProbe?.remove();
    if (this.#frame !== null) cancelAnimationFrame(this.#frame);
    this.#frame = null;
    this.#mountedBySourceUuid.clear();
    this.#canvas.replaceChildren();
    this.#viewport.classList.remove("is-stable-catalogue");
  }

  #onScroll = (): void => {
    if (!this.#projection || this.#disposed) return;
    const currentScrollTop = this.#viewport.scrollTop;
    this.#direction = currentScrollTop === this.#lastScrollTop ? 0 : currentScrollTop > this.#lastScrollTop ? 1 : -1;
    this.#lastScrollTop = currentScrollTop;
    const visible = this.#visibleRange();
    if (!containsRange(this.#mountedRange, visible)) {
      // Large jumps get real browse rows synchronously; no frame or async work gates coverage.
      this.#bindRange(this.#emergencyRange(visible));
    }
    this.#scheduleFrame();
  };

  #onFocusOut = (): void => {
    requestAnimationFrame(() => {
      const active = this.#viewport.ownerDocument.activeElement;
      if (this.#disposed || (active !== this.#viewport && this.#viewport.contains(active))) return;
      this.#bindRange(this.#overscanRange(this.#visibleRange()));
    });
  };

  #onResize = (): void => {
    if (!this.#projection || this.#disposed) return;
    this.#refreshRowHeight();
    const visible = this.#visibleRange();
    if (!containsRange(this.#mountedRange, visible)) this.#bindRange(this.#emergencyRange(visible));
    this.#scheduleFrame();
  };

  #onCanvasClick = (event: Event): void => {
    const target = event.target;
    const ElementConstructor = this.#canvas.ownerDocument.defaultView?.Element;
    if (!ElementConstructor || !(target instanceof ElementConstructor)) return;
    const button = target.closest<HTMLButtonElement>("[data-equipment-item]");
    if (!button || !this.#canvas.contains(button)) return;
    const mounted = this.#mountedBySourceUuid.get(button.dataset.sourceUuid ?? "");
    const projection = this.#projection;
    if (!mounted || !projection) return;
    event.preventDefault();
    this.#onPreview?.(mounted.row, button, projection.stepId);
  };

  #onPreviousPage = (event: Event): void => {
    event.preventDefault();
    this.#scrollPage(-1);
  };

  #onNextPage = (event: Event): void => {
    event.preventDefault();
    this.#scrollPage(1);
  };

  #scheduleFrame(): void {
    if (this.#frame !== null || this.#disposed) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = null;
      if (!this.#projection || this.#disposed) return;
      this.#bindRange(this.#overscanRange(this.#visibleRange()));
    });
  }

  #visibleRange(
    scrollTop = this.#viewport.scrollTop,
    viewportHeight = this.#viewport.clientHeight
  ): EquipmentStableCatalogueRange {
    const total = this.#projection?.sourceUuids.length ?? 0;
    if (total === 0) return { start: 0, end: 0 };
    const start = clamp(Math.floor(scrollTop / this.#rowHeightPx), 0, total - 1);
    const visibleCount = Math.max(1, Math.ceil(viewportHeight / this.#rowHeightPx) + 1);
    return { start, end: Math.min(total, start + visibleCount) };
  }

  #emergencyRange(visible: EquipmentStableCatalogueRange): EquipmentStableCatalogueRange {
    const total = this.#projection?.sourceUuids.length ?? 0;
    return {
      start: Math.max(0, visible.start - 1),
      end: Math.min(total, visible.end + 1),
    };
  }

  #overscanRange(visible: EquipmentStableCatalogueRange): EquipmentStableCatalogueRange {
    const total = this.#projection?.sourceUuids.length ?? 0;
    const before = this.#direction < 0 ? this.#rowsAhead : this.#rowsBehind;
    const after = this.#direction < 0 ? this.#rowsBehind : this.#rowsAhead;
    return {
      start: Math.max(0, visible.start - before),
      end: Math.min(total, visible.end + after),
    };
  }

  #bindRange(range: EquipmentStableCatalogueRange, visible = this.#visibleRange()): void {
    const projection = this.#projection;
    if (!projection) return;
    const focusedSourceUuid = this.#focusedSourceUuid();
    const wanted = new Set<string>();
    const mounted: MountedEquipmentRow[] = [];

    for (let index = range.start; index < range.end; index += 1) {
      const row = this.#rowAt(index);
      wanted.add(row.sourceUuid);
      mounted.push(this.#mountOrPatch(row, index, projection.sourceUuids.length));
    }

    if (focusedSourceUuid && !wanted.has(focusedSourceUuid)) {
      const focusedIndex = this.#indexBySourceUuid.get(focusedSourceUuid);
      const focusedRow = focusedIndex === undefined ? undefined : this.#rowAt(focusedIndex);
      if (focusedRow && focusedIndex !== undefined) {
        wanted.add(focusedSourceUuid);
        mounted.push(this.#mountOrPatch(focusedRow, focusedIndex, projection.sourceUuids.length));
      }
    }

    for (const [sourceUuid, row] of this.#mountedBySourceUuid) {
      if (wanted.has(sourceUuid)) continue;
      row.root.remove();
      this.#mountedBySourceUuid.delete(sourceUuid);
    }

    mounted.sort((left, right) => left.index - right.index);
    let cursor = this.#canvas.firstChild;
    for (const row of mounted) {
      if (row.root === cursor) {
        cursor = cursor.nextSibling;
        continue;
      }
      this.#canvas.insertBefore(row.root, cursor);
    }
    this.#mountedRange = range;
    this.#updatePagingFallback(visible);
  }

  #scrollPage(direction: -1 | 1): void {
    const projection = this.#projection;
    if (!projection || projection.sourceUuids.length === 0) return;
    const visible = this.#visibleRange();
    const pageSize = Math.max(1, visible.end - visible.start - 1);
    const targetIndex = clamp(visible.start + direction * pageSize, 0, projection.sourceUuids.length - 1);
    this.#viewport.scrollTop = targetIndex * this.#rowHeightPx;
    this.#onScroll();
    requestAnimationFrame(() => {
      this.#mountedBySourceUuid.get(projection.sourceUuids[targetIndex]!)?.button.focus({ preventScroll: true });
    });
  }

  #updatePagingFallback(visible: EquipmentStableCatalogueRange): void {
    const total = this.#projection?.sourceUuids.length ?? 0;
    if (this.#previousPageButton) this.#previousPageButton.disabled = visible.start === 0;
    if (this.#nextPageButton) this.#nextPageButton.disabled = visible.end >= total;
  }

  #mountOrPatch(row: EquipmentStableCatalogueRow, index: number, total: number): MountedEquipmentRow {
    let mounted = this.#mountedBySourceUuid.get(row.sourceUuid);
    if (!mounted) {
      mounted = createMountedRow(this.#canvas.ownerDocument, row, index, this.#projection!.stepId, this.#onQuickAdd);
      this.#mountedBySourceUuid.set(row.sourceUuid, mounted);
    }
    if (mounted.row !== row) patchMountedRow(mounted, row);
    mounted.index = index;
    mounted.root.dataset.resultIndex = String(index);
    mounted.root.setAttribute("aria-posinset", String(index + 1));
    mounted.root.setAttribute("aria-setsize", String(total));
    mounted.root.style.transform = `translateY(${index * this.#rowHeightPx}px)`;
    mounted.root.style.height = `${this.#rowHeightPx}px`;
    return mounted;
  }

  #focusedSourceUuid(): string | null {
    const active = this.#viewport.ownerDocument.activeElement;
    const HTMLElementConstructor = this.#viewport.ownerDocument.defaultView?.HTMLElement;
    if (!HTMLElementConstructor || !(active instanceof HTMLElementConstructor) || !this.#viewport.contains(active)) {
      return null;
    }
    return active.closest<HTMLElement>("[data-source-uuid]")?.dataset.sourceUuid ?? null;
  }

  #assertActive(): void {
    if (this.#disposed) throw new Error("Cannot update a disposed stable equipment catalogue.");
  }

  #patchProjectionDatasets(projection: EquipmentStableCatalogueProjection): void {
    const datasets = [this.#host.dataset, this.#viewport.dataset];
    for (const dataset of datasets) {
      dataset.stepId = projection.stepId;
      dataset.totalResults = String(projection.totalResultCount);
      dataset.resultOffset = String(projection.resultOffset);
      dataset.resultLimit = String(projection.resultLimit);
      dataset.wayfinderRenderedQuery = projection.renderedQuery;
      dataset.wayfinderViewRevision = String(projection.viewRevision);
      dataset.wayfinderSourceRevision = String(projection.sourceRevision);
      dataset.wayfinderCriteriaRevision = String(projection.criteriaRevision);
      dataset.projectionKey = projection.key;
      dataset.orderKey = projection.orderKey;
    }
    this.#viewport.setAttribute("aria-busy", "false");
  }

  #measuredRowHeight(): number {
    const measured = this.#heightProbe?.getBoundingClientRect().height;
    return measured && Number.isFinite(measured) && measured > 0 ? measured : this.#rowHeightPx;
  }

  #refreshRowHeight(): void {
    const next = this.#measuredRowHeight();
    if (Math.abs(next - this.#rowHeightPx) < 0.5) return;
    const prior = this.#rowHeightPx;
    const anchor = prior > 0 ? this.#viewport.scrollTop / prior : 0;
    this.#rowHeightPx = next;
    this.#canvas.style.height = `${(this.#projection?.sourceUuids.length ?? 0) * next}px`;
    this.#viewport.scrollTop = anchor * next;
    this.#lastScrollTop = this.#viewport.scrollTop;
    this.#mountedRange = { start: 0, end: 0 };
  }

  #rowAt(index: number): EquipmentStableCatalogueRow {
    const projection = this.#projection;
    if (!projection) throw new Error("Stable equipment catalogue has no active projection.");
    const sourceUuid = projection.sourceUuids[index];
    if (!sourceUuid) throw new RangeError(`Stable equipment catalogue row ${index} is outside the projection.`);
    const row = projection.rowAt(index);
    if (row.sourceUuid !== sourceUuid) {
      throw new Error("Stable equipment catalogue row drifted from its ordered source identity.");
    }
    return row;
  }
}

function createMountedRow(
  document: Document,
  row: EquipmentStableCatalogueRow,
  index: number,
  stepId: string,
  onQuickAdd: EquipmentStableCatalogueOptions["onQuickAdd"]
): MountedEquipmentRow {
  const root = document.createElement("article");
  root.className = "equipment-result-row equipment-stable-result-row";
  root.setAttribute("role", "listitem");
  root.dataset.sourceUuid = row.sourceUuid;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "equipment-result";
  button.dataset.equipmentItem = "";
  // Stable rows are mounted after the app's render-boundary focus pass. Foundry
  // reserves Tab unless dynamically created controls opt into keyboard focus.
  button.dataset.keyboardFocus = "true";
  button.dataset.sourceUuid = row.sourceUuid;
  button.dataset.wayfinderAction = "preview-equipment-item";

  const icon = document.createElement("i");
  icon.setAttribute("aria-hidden", "true");

  const copy = document.createElement("span");
  copy.className = "equipment-result-copy";
  const title = document.createElement("span");
  title.className = "equipment-result-title";
  const name = document.createElement("span");
  name.className = "equipment-result-name";
  const level = document.createElement("span");
  level.className = "tag equipment-result-level";
  const rarity = document.createElement("span");
  title.append(name, level, rarity);
  const comparison = document.createElement("span");
  comparison.className = "equipment-result-comparison";
  const meta = document.createElement("span");
  meta.className = "equipment-result-meta";
  copy.append(title, comparison, meta);

  const price = document.createElement("span");
  price.className = "equipment-result-price";
  button.append(icon, copy, price);

  const add = document.createElement("button");
  add.type = "button";
  add.className = "equipment-quick-add";
  add.dataset.keyboardFocus = "true";
  add.dataset.sourceUuid = row.sourceUuid;
  add.dataset.stepId = stepId;
  if (onQuickAdd) add.addEventListener("click", onQuickAdd);
  root.append(button, add);

  const mounted = { root, button, add, name, level, rarity, comparison, meta, price, icon, row, index };
  patchMountedRow(mounted, row);
  return mounted;
}

function patchMountedRow(mounted: MountedEquipmentRow, row: EquipmentStableCatalogueRow): void {
  mounted.row = row;
  const visuallyBlocked = !row.canAdd && row.pricePending !== true;
  mounted.root.classList.toggle("is-previewing", row.previewing);
  mounted.root.classList.toggle("is-blocked", visuallyBlocked);
  mounted.root.dataset.pricePending = row.pricePending ? "true" : "false";
  mounted.button.ariaLabel = row.previewAriaLabel;
  mounted.button.setAttribute("aria-pressed", row.previewing ? "true" : "false");
  mounted.button.dataset.filterRarity = row.rarity;
  mounted.button.dataset.filterSource = row.sourceLabel;
  mounted.button.dataset.filterType = row.itemType;
  mounted.button.dataset.wayfinderFocusId = row.previewFocusId;
  mounted.icon.className = `equipment-result-art fa-solid ${row.typeIcon}`;
  mounted.name.textContent = row.name;
  mounted.level.textContent = row.levelLabel;
  mounted.rarity.className = `tag rarity-${row.rarity}`;
  mounted.rarity.textContent = row.rarity === "common" ? "" : row.rarityLabel;
  mounted.rarity.hidden = row.rarity === "common";
  mounted.comparison.textContent = row.comparisonLabel ?? "";
  mounted.comparison.hidden = row.comparisonLabel === null;
  mounted.meta.textContent = `${row.itemTypeLabel} · ${row.sourceLabel}${row.unavailableReason ? ` · ${row.unavailableReason}` : ""}`;
  mounted.price.classList.toggle("is-unaffordable", visuallyBlocked);
  mounted.price.textContent = row.priceLabel;
  const { add, button } = mounted;
  if (row.quickAdd) {
    add.dataset.wayfinderAction = "quick-add-equipment-item";
    add.dataset.equipmentQuickAdd = String(row.quickAdd.priceCopper);
    add.dataset.wayfinderFocusId = row.quickAdd.focusId;
    add.ariaLabel = row.quickAdd.ariaLabel;
    add.title = row.quickAdd.ariaLabel;
    add.textContent = row.quickAdd.label;
  } else {
    if (add.ownerDocument.activeElement === add) button.focus({ preventScroll: true });
    delete add.dataset.wayfinderAction;
    delete add.dataset.equipmentQuickAdd;
    delete add.dataset.wayfinderFocusId;
  }
  add.disabled = add.hidden = !row.quickAdd;
}

function containsRange(container: EquipmentStableCatalogueRange, candidate: EquipmentStableCatalogueRange): boolean {
  return container.start <= candidate.start && container.end >= candidate.end;
}

function positiveInteger(value: number | undefined, fallback: number): number {
  return Number.isSafeInteger(value) && Number(value) > 0 ? Number(value) : fallback;
}

function nonNegativeInteger(value: number | undefined, fallback: number): number {
  return Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : fallback;
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function createHeightProbe(viewport: HTMLElement): HTMLElement {
  const probe = viewport.ownerDocument.createElement("div");
  probe.style.cssText = `position:absolute;bottom:100%;visibility:hidden;pointer-events:none;height:var(${ROW_HEIGHT_CUSTOM_PROPERTY}, ${DEFAULT_ROW_HEIGHT_PX}px)`;
  viewport.append(probe);
  return probe;
}
