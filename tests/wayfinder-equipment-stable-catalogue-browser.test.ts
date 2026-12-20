import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { expect, it, vi } from "vitest";
import type { updateEquipmentFilterBar } from "../src/wayfinder/application/equipment-filter-bar";
import type { EquipmentStableCatalogue as StableCatalogue } from "../src/wayfinder/application/equipment-stable-catalogue";
import type { EquipmentStableCatalogueHost as StableCatalogueHost } from "../src/wayfinder/application/equipment-stable-catalogue-host";

const chromePath = [
  process.env.FOUNDRY_CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((entry): entry is string => Boolean(entry && existsSync(entry)));

const browserIt = chromePath ? it : it.skip;
const BROWSER_INTEGRATION_TEST_TIMEOUT_MS = 20_000;
vi.setConfig({ testTimeout: BROWSER_INTEGRATION_TEST_TIMEOUT_MS });
const productionStyles = readFileSync(resolve("styles/wayfinder/starting-equipment.css"), "utf8");
const previewStyles = readFileSync(resolve("styles/wayfinder/picker-preview.css"), "utf8");
const stableCatalogueScript = readFileSync(
  resolve("scripts/wayfinder/application/equipment-stable-catalogue.js"),
  "utf8"
)
  .replaceAll("export ", "")
  .concat("\nwindow.EquipmentStableCatalogue = EquipmentStableCatalogue;");
const stableCatalogueHostScript = readFileSync(
  resolve("scripts/wayfinder/application/equipment-stable-catalogue-host.js"),
  "utf8"
)
  .replace(/^import[^\n]+\n/u, "")
  .replaceAll("export ", "")
  .concat("\nwindow.EquipmentStableCatalogueHost = EquipmentStableCatalogueHost;");

browserIt(
  "updates matching filter controls in place and leaves other Foundry parts untouched on fallback",
  async () => {
    const browser = await chromium.launch({ executablePath: chromePath, headless: true });
    try {
      const page = await browser.newPage();
      const scripts = ["foundry-keyboard-focus-service", "starting-equipment-render-session", "equipment-filter-bar"]
        .map((file) => readFileSync(resolve(`scripts/wayfinder/application/${file}.js`), "utf8"))
        .join("\n")
        .replace(/^import[^\n]+\n/gmu, "")
        .replaceAll("export ", "");
      await page.addScriptTag({ content: scripts });
      await page.setContent(`<section data-application-part="equipment-catalogue" data-step-id="gear" data-wayfinder-view-revision="1">
      <div class="equipment-filter-row">
        <button data-wayfinder-focus-id="policy" data-filter-key="availability" data-value="available" aria-pressed="false" data-keyboard-focus="true">Policy</button>
        <button data-wayfinder-focus-id="weapon" data-filter-key="type" data-value="weapon">Weapon <span>12</span></button>
      </div>
      <p class="equipment-result-count" aria-live="off">20</p>
    </section><aside data-application-part="equipment-detail"><button data-keyboard-focus="true">Buy 1 gp</button></aside>`);
      const result = await page.evaluate(() => {
        const bar = document.querySelector("section")!;
        const detail = document.querySelector("aside")!;
        const button = bar.querySelector("button")!;
        button.focus();
        let clicks = 0;
        button.addEventListener("click", () => clicks++);
        const apply = (change?: (next: HTMLElement, preview: HTMLElement) => void) => {
          const next = bar.cloneNode(true) as HTMLElement;
          const preview = detail.cloneNode(true) as HTMLElement;
          for (const part of [preview, next]) part.querySelector("button")!.removeAttribute("data-keyboard-focus");
          next.dataset.wayfinderViewRevision = "2";
          const policy = next.querySelector("button")!;
          policy.classList.add("is-selected");
          policy.setAttribute("aria-pressed", "true");
          next.querySelector("span")!.textContent = "5";
          next.querySelector("p")!.setAttribute("aria-live", "polite");
          next.querySelector("p")!.textContent = "8";
          change?.(next, preview);
          return window.updateEquipmentFilterBar(document.body, {
            "equipment-catalogue": next,
            "equipment-detail": preview,
          });
        };
        const prior = bar.outerHTML;
        const fallbacks = [
          apply((_, preview) => {
            preview.querySelector("button")!.textContent = "Buy 2 gp";
          }),
          apply((next) => {
            next.querySelectorAll("button")[1]!.dataset.value = "armor";
          }),
          apply((next) => {
            next.append(document.createElement("div"));
          }),
          apply((next) => {
            next.dataset.stepId = "other";
          }),
          apply((next) => {
            next.querySelector("button")!.disabled = true;
          }),
        ];
        const untouched = bar.outerHTML === prior;
        const updated = apply();
        button.click();
        return {
          fallbacks,
          untouched,
          updated,
          clicks,
          focused: document.activeElement === button,
          marked: button.dataset.keyboardFocus,
          pressed: button.ariaPressed,
          selected: button.classList.contains("is-selected"),
          weaponCount: bar.querySelector("span")!.textContent,
          total: bar.querySelector("p")!.textContent,
          live: bar.querySelector("p")!.getAttribute("aria-live"),
          revision: bar.dataset.wayfinderViewRevision,
        };
      });
      expect(result).toEqual({
        fallbacks: [false, false, false, false, false],
        untouched: true,
        updated: true,
        clicks: 1,
        focused: true,
        marked: "true",
        pressed: "true",
        selected: true,
        weaponCount: "5",
        total: "8",
        live: "polite",
        revision: "2",
      });
    } finally {
      await browser.close();
    }
  }
);

browserIt("mounts real rows synchronously across jumps and pins the focused row", async () => {
  const browser = await chromium.launch({ executablePath: chromePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
    await page.setContent(fixture());
    await page.addScriptTag({ content: stableCatalogueScript });

    const evidence = await page.evaluate(async () => {
      const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const maximumVisibleGap = (viewport: HTMLElement): number => {
        const bounds = viewport.getBoundingClientRect();
        const coverage = [...viewport.querySelectorAll<HTMLElement>("[role='listitem']")]
          .map((row) => row.getBoundingClientRect())
          .filter((row) => row.bottom > bounds.top && row.top < bounds.bottom)
          .map((row) => ({ start: Math.max(bounds.top, row.top), end: Math.min(bounds.bottom, row.bottom) }))
          .sort((left, right) => left.start - right.start);
        let cursor = bounds.top;
        let gap = 0;
        for (const interval of coverage) {
          gap = Math.max(gap, interval.start - cursor);
          cursor = Math.max(cursor, interval.end);
        }
        return Math.max(gap, bounds.bottom - cursor);
      };
      const viewport = document.querySelector<HTMLElement>("[data-stable-list]")!;
      const canvas = document.querySelector<HTMLElement>("[data-stable-canvas]")!;
      const host = viewport.closest<HTMLElement>("[data-stable-host]")!;
      const previousPageButton = document.querySelector<HTMLButtonElement>("[data-stable-page='previous']")!;
      const nextPageButton = document.querySelector<HTMLButtonElement>("[data-stable-page='next']")!;
      let previewedSourceUuid: string | null = null;
      const purchases: string[] = [];
      const controller = new window.EquipmentStableCatalogue({
        host,
        viewport,
        canvas,
        rowHeightPx: 72,
        previousPageButton,
        nextPageButton,
        onPreview: (row) => {
          previewedSourceUuid = row.sourceUuid;
        },
        onQuickAdd: (event) => {
          const { stepId, sourceUuid, equipmentQuickAdd } = (event.currentTarget as HTMLButtonElement).dataset;
          purchases.push(`${stepId}:${sourceUuid}:${equipmentQuickAdd}`);
        },
      });
      const rows = Array.from({ length: 1_138 }, (_, index) => ({
        stepId: "starting-equipment-level-1",
        sourceUuid: `Compendium.pf2e.equipment-srd.Item.${index}`,
        name: `Equipment ${index}`,
        previewAriaLabel: `Preview Equipment ${index}`,
        previewFocusId: `preview:${index}`,
        levelLabel: `Level ${index % 21}`,
        rarity: index % 11 === 0 ? "uncommon" : "common",
        rarityLabel: "Uncommon",
        itemType: index % 3 === 0 ? "weapon" : "equipment",
        itemTypeLabel: index % 3 === 0 ? "Weapon" : "Equipment",
        typeIcon: "fa-box",
        sourceLabel: "Player Core",
        comparisonLabel: index % 3 === 0 ? "Damage: 1d8 slashing" : null,
        unavailableReason: null,
        priceLabel: index === 5 ? "View for exact price" : `${index + 1} cp`,
        pricePending: index === 5,
        canAdd: index !== 5 && index !== 6,
        quickAdd:
          index === 0
            ? { label: "Add", priceCopper: 1, ariaLabel: "Buy Equipment 0 with coin · 1 cp", focusId: "add:0" }
            : undefined,
        previewing: false,
      }));
      let rowProjectionCalls = 0;
      controller.setProjection({
        key: "fixture",
        orderKey: "fixture-order",
        stepId: "starting-equipment-level-1",
        renderedQuery: "",
        totalResultCount: rows.length,
        resultOffset: 0,
        resultLimit: 120,
        viewRevision: 1,
        sourceRevision: 1,
        criteriaRevision: 0,
        sourceUuids: rows.map((row) => row.sourceUuid),
        rowAt: (index) => {
          rowProjectionCalls += 1;
          return rows[index]!;
        },
      });
      await nextFrame();
      const initialRowProjectionCalls = rowProjectionCalls;
      const firstRoot = viewport.querySelector<HTMLElement>("[data-result-index='0']")!;
      const add = firstRoot.querySelector<HTMLButtonElement>("[data-equipment-quick-add]")!;
      add.focus();
      add.click();
      const quickAdd = {
        purchases,
        previewedSourceUuid,
        keyboard: add.dataset.keyboardFocus,
        ariaLabel: add.ariaLabel,
        nodeCount: 1 + firstRoot.querySelectorAll("*").length,
      };
      const initialKeyboardFocusMarker = firstRoot.querySelector("button")?.getAttribute("data-keyboard-focus");
      const updatedRows = [...rows];
      updatedRows[0] = {
        ...rows[0]!,
        name: "Updated Equipment 0",
        previewing: true,
        canAdd: false,
        quickAdd: undefined,
      };
      // A purchase should re-evaluate the mounted controls without forcing synchronous layout.
      let heightReads = 0;
      const height = viewport.clientHeight;
      Object.defineProperty(viewport, "clientHeight", {
        configurable: true,
        get: () => {
          heightReads += 1;
          return height;
        },
      });
      controller.setProjection(
        {
          keepViewport: true,
          key: "fixture:preview",
          orderKey: "fixture-order",
          stepId: "starting-equipment-level-1",
          renderedQuery: "",
          totalResultCount: updatedRows.length,
          resultOffset: 0,
          resultLimit: 120,
          viewRevision: 2,
          sourceRevision: 1,
          criteriaRevision: 0,
          sourceUuids: updatedRows.map((row) => row.sourceUuid),
          rowAt: (index) => {
            rowProjectionCalls += 1;
            return updatedRows[index]!;
          },
        },
        0
      );
      Reflect.deleteProperty(viewport, "clientHeight");
      const volatilePatchProjectionCalls = rowProjectionCalls - initialRowProjectionCalls;
      const stableOrderUpdate = {
        heightReads,
        selected: firstRoot.querySelector("[data-equipment-item]")?.getAttribute("aria-pressed"),
        quickAdd,
        inactive: add.hidden && add.disabled && !add.hasAttribute("data-equipment-quick-add"),
        focusedPreview: document.activeElement === firstRoot.querySelector("[data-equipment-item]"),
        indexBuilds: viewport.dataset.orderIndexBuildCount,
        nodePreserved: firstRoot === viewport.querySelector("[data-result-index='0']"),
        updatedName: firstRoot.querySelector(".equipment-result-name")?.textContent,
      };
      const pendingRoot = viewport.querySelector<HTMLElement>("[data-result-index='5']")!;
      const blockedRoot = viewport.querySelector<HTMLElement>("[data-result-index='6']")!;
      const pendingPresentation = {
        blocked: pendingRoot.classList.contains("is-blocked"),
        pricePending: pendingRoot.dataset.pricePending,
        unaffordable: pendingRoot.querySelector(".equipment-result-price")!.classList.contains("is-unaffordable"),
      };
      const blockedPresentation = {
        blocked: blockedRoot.classList.contains("is-blocked"),
        unaffordable: blockedRoot.querySelector(".equipment-result-price")!.classList.contains("is-unaffordable"),
      };
      const pagingAtStart = { previousDisabled: previousPageButton.disabled, nextDisabled: nextPageButton.disabled };
      nextPageButton.click();
      await nextFrame();
      const pagingFocusedPosition =
        document.activeElement?.closest<HTMLElement>("[data-result-index]")?.dataset.resultIndex;
      const pagingScrollTop = viewport.scrollTop;
      viewport.scrollTop = 0;
      viewport.dispatchEvent(new Event("scroll"));
      await nextFrame();
      viewport.style.height = "960px";
      await nextFrame();
      await nextFrame();
      const expandedGapPx = maximumVisibleGap(viewport);
      viewport.style.height = "480px";
      await nextFrame();

      const stableViewport = viewport;
      viewport.scrollTop = 720 * 72;
      viewport.dispatchEvent(new Event("scroll"));
      const immediateGapPx = maximumVisibleGap(viewport);
      const immediateRows = viewport.querySelectorAll("[role='listitem']").length;
      const destination = viewport.querySelector<HTMLElement>("[data-result-index='720']")!;
      destination.querySelector<HTMLButtonElement>("button")!.click();
      const destinationA11y = {
        position: destination.getAttribute("aria-posinset"),
        setSize: destination.getAttribute("aria-setsize"),
      };
      const destinationKeyboardFocusMarker = destination.querySelector("button")?.getAttribute("data-keyboard-focus");
      await nextFrame();

      const focusButton = viewport.querySelector<HTMLButtonElement>("[data-result-index='720'] button")!;
      focusButton.focus({ preventScroll: true });
      viewport.scrollTop = 950 * 72;
      viewport.dispatchEvent(new Event("scroll"));
      const focusPinnedImmediately = document.activeElement === focusButton && focusButton.isConnected;
      await nextFrame();
      const focusPinnedAfterFrame = document.activeElement === focusButton && focusButton.isConnected;
      viewport.focus({ preventScroll: true });
      await nextFrame();
      await nextFrame();

      const outcome = {
        destinationA11y,
        destinationKeyboardFocusMarker,
        expandedGapPx,
        focusPinnedAfterFrame,
        focusPinnedImmediately,
        immediateGapPx,
        immediateRows,
        initialKeyboardFocusMarker,
        mountedAfterFrame: viewport.querySelectorAll("[role='listitem']").length,
        pagingAtStart,
        pendingPresentation,
        blockedPresentation,
        pagingFocusedPosition,
        pagingScrollTop,
        pinnedRemovedAfterBlur: !focusButton.isConnected,
        previewedSourceUuid,
        initialRowProjectionCalls,
        volatilePatchProjectionCalls,
        stableViewport: stableViewport === document.querySelector("[data-stable-list]"),
        stableOrderUpdate,
        totalCanvasHeight: canvas.style.height,
      };
      controller.dispose();
      return outcome;
    });

    expect(evidence).toMatchObject({
      destinationA11y: { position: "721", setSize: "1138" },
      destinationKeyboardFocusMarker: "true",
      expandedGapPx: 0,
      focusPinnedAfterFrame: true,
      focusPinnedImmediately: true,
      immediateGapPx: 0,
      initialKeyboardFocusMarker: "true",
      pagingAtStart: { previousDisabled: true, nextDisabled: false },
      pendingPresentation: { blocked: false, pricePending: "true", unaffordable: false },
      blockedPresentation: { blocked: true, unaffordable: true },
      pinnedRemovedAfterBlur: true,
      previewedSourceUuid: "Compendium.pf2e.equipment-srd.Item.720",
      stableViewport: true,
      stableOrderUpdate: {
        heightReads: 0,
        selected: "true",
        indexBuilds: "1",
        nodePreserved: true,
        updatedName: "Updated Equipment 0",
        inactive: true,
        focusedPreview: true,
        quickAdd: {
          purchases: ["starting-equipment-level-1:Compendium.pf2e.equipment-srd.Item.0:1"],
          previewedSourceUuid: null,
          keyboard: "true",
          ariaLabel: "Buy Equipment 0 with coin · 1 cp",
          nodeCount: 12,
        },
      },
      totalCanvasHeight: `${1_138 * 72}px`,
    });
    expect(evidence.immediateRows).toBeLessThanOrEqual(20);
    expect(evidence.mountedAfterFrame).toBeLessThanOrEqual(48);
    expect(evidence.initialRowProjectionCalls).toBeGreaterThan(0);
    expect(evidence.initialRowProjectionCalls).toBeLessThanOrEqual(48);
    expect(evidence.volatilePatchProjectionCalls).toBeGreaterThan(0);
    expect(evidence.volatilePatchProjectionCalls).toBeLessThanOrEqual(48);
    expect(Number(evidence.pagingFocusedPosition)).toBeGreaterThan(0);
    expect(evidence.pagingScrollTop).toBeGreaterThan(0);
  } finally {
    await browser.close();
  }
});

browserIt("keeps comparison facts visible across widths, locales, and text zoom", async () => {
  const browser = await chromium.launch({ executablePath: chromePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    await page.setContent(responsiveFixture());
    await page.addScriptTag({ content: stableCatalogueScript });

    const evidence = await page.evaluate(async () => {
      const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const stage = document.querySelector<HTMLElement>("[data-responsive-stage]")!;
      const viewport = document.querySelector<HTMLElement>("[data-stable-list]")!;
      const canvas = document.querySelector<HTMLElement>("[data-stable-canvas]")!;
      const host = viewport.closest<HTMLElement>("[data-stable-host]")!;
      const comparisons = [
        "Damage: 3d12 bludgeoning · effects",
        "伤害：3d12 钝击 · 附加效果",
        "AC +2 when raised",
        "Damage — see details",
      ];
      const rows = Array.from({ length: 200 }, (_, index) => ({
        stepId: "starting-equipment-level-1",
        sourceUuid: `Compendium.pf2e.equipment-srd.Item.localized-${index}`,
        name:
          index % 2 === 0
            ? `超长的中文装备名称用于验证在放大和狭窄布局中不会被无声裁切 ${index}`
            : `An extraordinarily long localized equipment name for narrow and magnified layouts ${index}`,
        previewAriaLabel: `查看超长的中文装备名称 ${index} · ${comparisons[index % comparisons.length]}`,
        previewFocusId: `localized-preview:${index}`,
        levelLabel: `等级 ${index % 21}`,
        rarity: "uncommon",
        rarityLabel: "罕见",
        itemType: index % comparisons.length === 2 ? "shield" : "weapon",
        itemTypeLabel: index % comparisons.length === 2 ? "Shield" : "Weapon",
        typeIcon: "fa-box",
        comparisonLabel: comparisons[index % comparisons.length]!,
        sourceLabel:
          index % 2 === 0
            ? "极其冗长的规则书与补充资料来源名称"
            : "An Extremely Long Rules Source and Supplemental Publication Name",
        unavailableReason:
          index % 2 === 0
            ? "此物品需要游戏主持人批准一个同样非常长的例外理由"
            : "This item requires Game Master approval for a deliberately long exception reason",
        priceLabel: index % 2 === 0 ? "1 gp" : "查看以核对准确价格",
        canAdd: index % 2 === 0,
        quickAdd:
          index % 2 === 0
            ? { label: "添加", priceCopper: 100, ariaLabel: "购买 · 1 gp", focusId: `add:${index}` }
            : undefined,
        previewing: false,
      }));
      const controller = new window.EquipmentStableCatalogue({ host, viewport, canvas });
      const projection = {
        key: "localized",
        orderKey: "localized-order",
        stepId: "starting-equipment-level-1",
        renderedQuery: "",
        totalResultCount: rows.length,
        resultOffset: 0,
        resultLimit: 120,
        viewRevision: 1,
        sourceRevision: 1,
        criteriaRevision: 0,
        sourceUuids: rows.map((row) => row.sourceUuid),
        rowAt: (index: number) => rows[index]!,
      };
      controller.setProjection(projection);
      await nextFrame();
      await nextFrame();

      const geometry = () => {
        const mounted = [...viewport.querySelectorAll<HTMLElement>("[role='listitem']")];
        const buttons = mounted.map((row) => row.querySelector<HTMLElement>("button")!);
        return {
          canvasHeight: Number.parseFloat(canvas.style.height),
          rowHeight: mounted[0]?.getBoundingClientRect().height ?? 0,
          rowsBounded: buttons.every((button) => button.scrollHeight <= button.clientHeight),
          pricesBounded: mounted.every((row) => {
            const price = row.querySelector<HTMLElement>(".equipment-result-price")!;
            return getComputedStyle(price).overflowWrap === "anywhere" && price.scrollHeight <= price.clientHeight;
          }),
          comparisonFactsVisible: mounted.every((row) => {
            const index = Number(row.dataset.resultIndex);
            const comparison = row.querySelector<HTMLElement>(".equipment-result-comparison")!;
            const button = row.querySelector<HTMLElement>("button")!;
            const comparisonBounds = comparison.getBoundingClientRect();
            const buttonBounds = button.getBoundingClientRect();
            return (
              !comparison.hidden &&
              comparison.textContent === rows[index]!.comparisonLabel &&
              getComputedStyle(comparison).webkitLineClamp === "none" &&
              comparison.scrollWidth <= comparison.clientWidth + 1 &&
              comparison.scrollHeight <= comparison.clientHeight + 1 &&
              comparisonBounds.width > 0 &&
              comparisonBounds.height > 0 &&
              comparisonBounds.top >= buttonBounds.top &&
              comparisonBounds.bottom <= buttonBounds.bottom + 1 &&
              comparisonBounds.left >= buttonBounds.left &&
              comparisonBounds.right <= buttonBounds.right + 1
            );
          }),
          maximumRowElements: Math.max(...mounted.map((row) => row.querySelectorAll("*").length + 1)),
        };
      };

      const layouts = [];
      for (const fontSize of [16, 32]) {
        document.documentElement.style.fontSize = `${fontSize}px`;
        for (const stageWidth of [1240, 1180, 980, 761, 760]) {
          stage.style.width = `${stageWidth}px`;
          await nextFrame();
          await nextFrame();
          controller.setProjection(projection);
          layouts.push({ fontSize, stageWidth, ...geometry() });
        }
      }
      const at200Percent = geometry();
      const restoredTarget = 80 * at200Percent.rowHeight;
      controller.setProjection(projection, restoredTarget);
      const restoredIndex = Math.floor(viewport.scrollTop / at200Percent.rowHeight);
      const restoredHasDestination = Boolean(viewport.querySelector(`[data-result-index='${restoredIndex}']`));
      const restoredScrollTop = viewport.scrollTop;
      controller.setProjection(projection, 0);
      await nextFrame();
      const neighbours = [...canvas.querySelectorAll("[role=listitem]")];
      // Commit a filter before the pending scroll event reaches the catalogue.
      viewport.scrollTop = restoredTarget;
      controller.setProjection(
        {
          ...projection,
          orderKey: "filtered",
          sourceUuids: projection.sourceUuids.slice(0, 100),
          totalResultCount: 100,
        },
        0
      );
      const reset = {
        top: viewport.scrollTop,
        retained:
          neighbours.length > 0 &&
          neighbours.every((el) => el.isConnected && el.getAttribute("aria-setsize") === "100"),
        first: canvas.querySelector("[role=listitem]")?.getAttribute("aria-posinset"),
      };
      controller.dispose();
      return { layouts, at200Percent, restoredHasDestination, restoredIndex, restoredScrollTop, reset };
    });

    expect(evidence.layouts).toHaveLength(10);
    for (const layout of evidence.layouts) {
      expect(layout, `${layout.stageWidth}px stage at ${layout.fontSize}px text`).toMatchObject({
        rowsBounded: true,
        pricesBounded: true,
        comparisonFactsVisible: true,
        maximumRowElements: 12,
      });
      const expectedRowHeight =
        layout.fontSize === 32 ? (layout.stageWidth === 761 ? 272 : 224) : layout.stageWidth > 980 ? 72 : 88;
      expect(layout.rowHeight).toBe(expectedRowHeight);
      expect(layout.canvasHeight).toBe(200 * expectedRowHeight);
    }
    expect(evidence.restoredIndex).toBe(80);
    expect(evidence.restoredHasDestination).toBe(true);
    expect(evidence.reset).toEqual({ top: 0, retained: true, first: "1" });
    expect(evidence.restoredScrollTop).toBe(80 * evidence.at200Percent.rowHeight);
  } finally {
    await browser.close();
  }
});

browserIt("keeps browse and preview comparisons visible with enlarged controls", async () => {
  const browser = await chromium.launch({ executablePath: chromePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1240, height: 1000 } });
    await page.setContent(zoomChromeFixture());
    await page.addScriptTag({ content: stableCatalogueScript });
    const evidence = await page.evaluate(async () => {
      const viewport = document.querySelector<HTMLElement>("[data-stable-list]")!;
      const canvas = document.querySelector<HTMLElement>("[data-stable-canvas]")!;
      const host = viewport.closest<HTMLElement>("[data-stable-host]")!;
      const row = {
        sourceUuid: "item-longsword",
        name: "Longsword",
        previewAriaLabel: "Preview Longsword · Damage: 1d8 slashing",
        previewFocusId: "preview:item-longsword",
        levelLabel: "Lvl 0",
        rarity: "common",
        rarityLabel: "Common",
        itemType: "weapon",
        itemTypeLabel: "Weapon",
        typeIcon: "fa-hammer",
        sourceLabel: "Player Core",
        comparisonLabel: "Damage: 1d8 slashing",
        unavailableReason: null,
        priceLabel: "1 gp",
        canAdd: true,
        previewing: false,
      };
      const controller = new window.EquipmentStableCatalogue({ host, viewport, canvas });
      const projection = {
        key: "zoomed-chrome",
        orderKey: "zoomed-chrome",
        stepId: "starting-equipment-level-5",
        renderedQuery: "Longsword",
        totalResultCount: 1,
        resultOffset: 0,
        resultLimit: 120,
        viewRevision: 1,
        sourceRevision: 1,
        criteriaRevision: 1,
        sourceUuids: [row.sourceUuid],
        rowAt: () => row,
      };
      controller.setProjection(projection);
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const comparison = viewport.querySelector<HTMLElement>(".equipment-result-comparison")!;
      const bounds = comparison.getBoundingClientRect();
      const viewportBounds = viewport.getBoundingClientRect();
      const catalogueBounds = document.querySelector(".equipment-catalogue")!.getBoundingClientRect();
      const cartBounds = document.querySelector(".equipment-cart")!.getBoundingClientRect();
      const rowHeight = viewport.querySelector("[role='listitem']")!.getBoundingClientRect().height;
      const measured = {
        completeRowFits: viewport.clientHeight >= rowHeight,
        comparisonVisible: bounds.top >= viewportBounds.top && bounds.bottom <= viewportBounds.bottom,
        comparisonText: comparison.textContent,
        cartFollowsCatalogue: cartBounds.top >= catalogueBounds.bottom,
        rowHeight,
        viewportHeight: viewport.clientHeight,
      };
      document.querySelector<HTMLElement>(".wayfinder-stage")!.style.width = "760px";
      document.querySelector<HTMLElement>(".equipment-workspace")!.style.width = "486px";
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      controller.setProjection(projection);
      const detail = document.querySelector<HTMLElement>(".equipment-detail")!;
      const detailBounds = detail.getBoundingClientRect();
      const detailComparison = detail.querySelector<HTMLElement>(".equipment-detail-comparison dd")!;
      const detailComparisonBounds = detailComparison.getBoundingClientRect();
      const stacked = {
        detailViewportHeight: detail.clientHeight,
        detailComparisonVisible:
          detailComparisonBounds.top >= detailBounds.top && detailComparisonBounds.bottom <= detailBounds.bottom,
        detailComparisonText: detailComparison.textContent,
        cartFollowsDetail:
          document.querySelector(".equipment-cart")!.getBoundingClientRect().top >= detailBounds.bottom,
      };
      controller.dispose();
      return { measured, stacked };
    });
    expect(evidence.measured).toMatchObject({
      completeRowFits: true,
      comparisonVisible: true,
      comparisonText: "Damage: 1d8 slashing",
      cartFollowsCatalogue: true,
      rowHeight: 224,
    });
    expect(evidence.stacked).toMatchObject({
      detailComparisonVisible: true,
      detailComparisonText: "Damage: 1d8 slashing",
      cartFollowsDetail: true,
    });
    expect(evidence.stacked.detailViewportHeight).toBeGreaterThanOrEqual(440);
  } finally {
    await browser.close();
  }
});

browserIt("preserves the durable host across projections and disposes it only after full replacement", async () => {
  const browser = await chromium.launch({ executablePath: chromePath, headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
    await page.setContent(hostLifecycleFixture());
    await page.addScriptTag({ content: stableCatalogueScript });
    await page.addScriptTag({ content: stableCatalogueHostScript });

    const evidence = await page.evaluate(async () => {
      const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const root = document.querySelector<HTMLElement>("[data-lifecycle-root]")!;
      const controllerHost = new window.EquipmentStableCatalogueHost();
      const row = (sourceUuid: string, name = sourceUuid, comparisonLabel: string | null = null) => ({
        sourceUuid,
        name,
        previewAriaLabel: `Preview ${name}${comparisonLabel ? ` · ${comparisonLabel}` : ""}`,
        previewFocusId: `preview:${sourceUuid}`,
        levelLabel: "Level 1",
        rarity: "common",
        rarityLabel: "Common",
        itemType: "equipment",
        itemTypeLabel: "Equipment",
        typeIcon: "fa-box",
        sourceLabel: "Player Core",
        comparisonLabel,
        unavailableReason: null,
        priceLabel: "1 gp",
        canAdd: true,
        previewing: false,
      });
      const projection = (
        key: string,
        orderKey: string,
        rows: ReturnType<typeof row>[],
        revisions: {
          view: number;
          source?: number;
          criteria?: number;
          query?: string;
          offset?: number;
          total?: number;
        } = {
          view: 1,
        }
      ) => ({
        key,
        orderKey,
        stepId: "starting-equipment-level-1",
        renderedQuery: revisions.query ?? "",
        totalResultCount: revisions.total ?? rows.length,
        resultOffset: revisions.offset ?? 0,
        resultLimit: 120,
        viewRevision: revisions.view,
        sourceRevision: revisions.source ?? 4,
        criteriaRevision: revisions.criteria ?? 0,
        sourceUuids: rows.map((entry) => entry.sourceUuid),
        rowAt: (index: number) => rows[index]!,
      });
      const initialRows = [row("a", "Alpha"), row("b", "Beta", "Damage: 1d8 slashing"), row("c", "Gamma")];
      controllerHost.update({ root, projection: projection("initial", "abc", initialRows) });
      await nextFrame();
      const initialHost = root.querySelector<HTMLElement>("[data-equipment-stable-host]")!;
      const initialViewport = root.querySelector<HTMLElement>("[data-wayfinder-equipment-virtual-list]")!;
      const initialCanvas = root.querySelector<HTMLElement>("[data-equipment-stable-canvas]")!;
      const betaButton = initialViewport.querySelector<HTMLButtonElement>("[data-source-uuid='b'] button")!;
      const comparison = betaButton.querySelector<HTMLElement>(".equipment-result-comparison")!;
      const ordinaryComparison = initialViewport.querySelector<HTMLElement>(
        "[data-source-uuid='a'] .equipment-result-comparison"
      )!;
      const ordinaryItem = {
        comparisonHidden: ordinaryComparison.hidden,
        comparisonText: ordinaryComparison.textContent,
      };
      betaButton.focus({ preventScroll: true });

      root.querySelector("[data-application-part='equipment-catalogue']")!.outerHTML =
        `<div data-application-part="equipment-catalogue"><button data-filter aria-pressed="true">Available <span data-count>2</span></button></div>`;
      const updatedRows = [
        initialRows[0]!,
        row("b", "Beta revised", "Damage: 3d12 slashing · effects"),
        initialRows[2]!,
      ];
      controllerHost.update({
        root,
        projection: projection("updated", "abc", updatedRows, {
          view: 7,
          source: 5,
          criteria: 3,
          query: "beta",
          offset: 12,
          total: 47,
        }),
      });
      const sameOrder = {
        filterCount: root.querySelector("[data-count]")?.textContent,
        filterPressed: root.querySelector("[data-filter]")?.getAttribute("aria-pressed"),
        focused: document.activeElement === betaButton,
        hostPreserved: root.querySelector("[data-equipment-stable-host]") === initialHost,
        name: betaButton.querySelector(".equipment-result-name")?.textContent,
        comparison: comparison.textContent,
        comparisonHidden: comparison.hidden,
        comparisonNodePreserved: betaButton.querySelector(".equipment-result-comparison") === comparison,
        ariaLabel: betaButton.ariaLabel,
        nodePreserved: initialViewport.querySelector("[data-source-uuid='b'] button") === betaButton,
        viewportPreserved: root.querySelector("[data-wayfinder-equipment-virtual-list]") === initialViewport,
      };
      const hostDatasets = { ...initialHost.dataset };
      const viewportDatasets = { ...initialViewport.dataset };

      controllerHost.update({
        root,
        projection: projection("reordered", "cab", [initialRows[2]!, initialRows[0]!, updatedRows[1]!], {
          view: 8,
          source: 5,
          criteria: 3,
          query: "beta",
        }),
      });
      const reordered = {
        focused: document.activeElement === betaButton,
        index: betaButton.closest<HTMLElement>("[data-result-index]")?.dataset.resultIndex,
        nodePreserved: initialViewport.querySelector("[data-source-uuid='b'] button") === betaButton,
      };

      controllerHost.update({
        root,
        projection: projection(
          "comparison-cleared",
          "cab",
          [initialRows[2]!, initialRows[0]!, row("b", "Beta ordinary")],
          {
            view: 9,
            source: 6,
          }
        ),
      });
      const clearedComparison = {
        focused: document.activeElement === betaButton,
        nodePreserved: betaButton.querySelector(".equipment-result-comparison") === comparison,
        hidden: comparison.hidden,
        text: comparison.textContent,
        ariaLabel: betaButton.ariaLabel,
      };

      controllerHost.update({ root, projection: projection("empty", "empty", [], { view: 9, criteria: 4 }) });
      const empty = {
        canvasChildren: initialCanvas.childElementCount,
        focusedViewport: document.activeElement === initialViewport,
        total: initialViewport.dataset.totalResults,
      };
      controllerHost.update({
        root,
        projection: projection("restored", "ca", [initialRows[2]!, initialRows[0]!], { view: 10, criteria: 5 }),
      });
      const restored = {
        hasAlpha: Boolean(initialViewport.querySelector("[data-source-uuid='a']")),
        hasGamma: Boolean(initialViewport.querySelector("[data-source-uuid='c']")),
        viewportPreserved: root.querySelector("[data-wayfinder-equipment-virtual-list]") === initialViewport,
      };

      const replacementHost = initialHost.cloneNode(true) as HTMLElement;
      replacementHost.querySelector("[data-equipment-stable-canvas]")?.replaceChildren();
      initialHost.replaceWith(replacementHost);
      const nextViewport = root.querySelector<HTMLElement>("[data-wayfinder-equipment-virtual-list]")!;
      nextViewport.classList.remove("is-stable-catalogue");
      controllerHost.update({
        root,
        projection: projection("full-replacement", "d", [row("d", "Delta")], { view: 11, source: 6 }),
      });
      const fullReplacement = {
        newHostMounted: nextViewport.classList.contains("is-stable-catalogue"),
        oldCanvasCleared: initialCanvas.childElementCount === 0,
        oldControllerDisposed: !initialViewport.classList.contains("is-stable-catalogue"),
        viewportReplaced: nextViewport !== initialViewport,
      };
      controllerHost.dispose();
      return {
        clearedComparison,
        empty,
        fullReplacement,
        hostDatasets,
        ordinaryItem,
        reordered,
        restored,
        sameOrder,
        viewportDatasets,
      };
    });

    expect(evidence.sameOrder).toEqual({
      filterCount: "2",
      filterPressed: "true",
      focused: true,
      hostPreserved: true,
      name: "Beta revised",
      comparison: "Damage: 3d12 slashing · effects",
      comparisonHidden: false,
      comparisonNodePreserved: true,
      ariaLabel: "Preview Beta revised · Damage: 3d12 slashing · effects",
      nodePreserved: true,
      viewportPreserved: true,
    });
    expect(evidence.hostDatasets).toMatchObject({
      orderKey: "abc",
      projectionKey: "updated",
      resultLimit: "120",
      resultOffset: "12",
      totalResults: "47",
      wayfinderCriteriaRevision: "3",
      wayfinderRenderedQuery: "beta",
      wayfinderSourceRevision: "5",
      wayfinderViewRevision: "7",
    });
    expect(evidence.viewportDatasets).toMatchObject({
      orderKey: evidence.hostDatasets.orderKey,
      projectionKey: evidence.hostDatasets.projectionKey,
      resultLimit: evidence.hostDatasets.resultLimit,
      resultOffset: evidence.hostDatasets.resultOffset,
      stepId: evidence.hostDatasets.stepId,
      totalResults: evidence.hostDatasets.totalResults,
      wayfinderCriteriaRevision: evidence.hostDatasets.wayfinderCriteriaRevision,
      wayfinderRenderedQuery: evidence.hostDatasets.wayfinderRenderedQuery,
      wayfinderSourceRevision: evidence.hostDatasets.wayfinderSourceRevision,
      wayfinderViewRevision: evidence.hostDatasets.wayfinderViewRevision,
    });
    expect(evidence.reordered).toEqual({ focused: true, index: "2", nodePreserved: true });
    expect(evidence.ordinaryItem).toEqual({ comparisonHidden: true, comparisonText: "" });
    expect(evidence.clearedComparison).toEqual({
      focused: true,
      nodePreserved: true,
      hidden: true,
      text: "",
      ariaLabel: "Preview Beta ordinary",
    });
    expect(evidence.empty).toEqual({ canvasChildren: 0, focusedViewport: true, total: "0" });
    expect(evidence.restored).toEqual({ hasAlpha: true, hasGamma: true, viewportPreserved: true });
    expect(evidence.fullReplacement).toEqual({
      newHostMounted: true,
      oldCanvasCleared: true,
      oldControllerDisposed: true,
      viewportReplaced: true,
    });
  } finally {
    await browser.close();
  }
});

function fixture(): string {
  return `<style>${productionStyles}
    .wayfinder-app, .wayfinder-app * { box-sizing: border-box; }
    .wayfinder-app .equipment-result-list { flex:none; width:700px; height:480px; }
  </style>
  <div class="wayfinder-app">
    <div data-stable-host>
      <div class="equipment-result-list" role="list" tabindex="-1" data-stable-list>
        <div class="equipment-stable-catalogue-canvas" role="presentation" data-stable-canvas></div>
      </div>
    </div>
    <button type="button" data-stable-page="previous">Previous</button>
    <button type="button" data-stable-page="next">Next</button>
  </div>`;
}

function responsiveFixture(): string {
  return `<style>${productionStyles}
    .wayfinder-app, .wayfinder-app * { box-sizing: border-box; }
    .wayfinder-stage { container: wayfinder-stage / inline-size; width:980px; }
    .wayfinder-app .equipment-result-list { flex:none; width:100%; height:480px; }
  </style>
  <div class="wayfinder-stage" data-responsive-stage>
    <div class="wayfinder-app">
      <div class="equipment-workspace">
        <section class="equipment-catalogue">
          <div data-stable-host>
            <div class="equipment-result-list" role="list" tabindex="-1" data-stable-list>
              <div class="equipment-stable-catalogue-canvas" role="presentation" data-stable-canvas></div>
            </div>
          </div>
        </section>
        <aside class="equipment-detail"></aside>
      </div>
    </div>
  </div>`;
}

function zoomChromeFixture(): string {
  return `<style>${previewStyles}${productionStyles}
    :root { font-size:32px; }
    .wayfinder-app, .wayfinder-app * { box-sizing:border-box; }
    .wayfinder-stage { container:wayfinder-stage / inline-size; width:980px; }
    .wayfinder-app .equipment-workspace { width:942px; height:16rem; }
    .wayfinder-app .equipment-search-row { min-height:3.1rem; }
    .wayfinder-app .equipment-filter-row { min-height:3.375rem; }
    .wayfinder-app .equipment-result-count { min-height:1.2rem; margin:0; }
    .wayfinder-app .equipment-cart { min-height:7.5rem; }
  </style>
  <div class="wayfinder-stage"><div class="wayfinder-app">
    <div class="equipment-workspace">
      <section class="equipment-catalogue">
        <div class="equipment-search-row">Search controls</div>
        <div class="equipment-filter-row">Equipment filters</div>
        <p class="equipment-result-count">Showing 1–1 of 1</p>
        <div class="equipment-catalogue-host" data-stable-host>
          <div class="equipment-result-list" role="list" tabindex="-1" data-stable-list>
            <div class="equipment-stable-catalogue-canvas" role="presentation" data-stable-canvas></div>
          </div>
        </div>
      </section>
      <aside class="equipment-detail">
        <header class="equipment-detail-banner">
          <span class="equipment-detail-art" aria-hidden="true"></span>
          <div class="equipment-detail-heading">
            <h4>Longsword</h4><p class="equipment-detail-source">Player Core</p>
            <ul class="preview-tags"><li class="tag">Common</li><li class="tag">Weapon</li></ul>
          </div>
          <span class="equipment-detail-price">1 gp</span>
        </header>
        <dl class="detail-grid equipment-detail-stats">
          <div class="detail-row equipment-detail-comparison"><dt>Damage &amp; protection</dt><dd>Damage: 1d8 slashing</dd></div>
        </dl>
        <p class="equipment-detail-comparison-explanation">Listed default damage. Character abilities and additional effects can change its damage.</p>
      </aside>
      <section class="equipment-cart">Your kit</section>
    </div>
  </div></div>`;
}

function hostLifecycleFixture(): string {
  return `<style>${productionStyles}
    .wayfinder-app, .wayfinder-app * { box-sizing: border-box; }
    .wayfinder-app .equipment-result-list { flex:none; width:700px; height:128px; }
  </style>
  <div class="wayfinder-app" data-lifecycle-root>
    <div data-application-part="equipment-catalogue"><button data-filter aria-pressed="false">Available <span data-count>3</span></button></div>
    ${stableHostMarkup()}
  </div>`;
}

function stableHostMarkup(): string {
  return `<div data-equipment-stable-host data-step-id="starting-equipment-level-1">
    <div class="equipment-result-list" role="list" tabindex="-1" data-wayfinder-equipment-virtual-list data-step-id="starting-equipment-level-1">
      <div class="equipment-stable-catalogue-canvas" role="presentation" data-equipment-stable-canvas></div>
    </div>
    <button type="button" data-equipment-stable-page="previous">Previous</button>
    <button type="button" data-equipment-stable-page="next">Next</button>
  </div>`;
}

declare global {
  interface Window {
    updateEquipmentFilterBar: typeof updateEquipmentFilterBar;
    EquipmentStableCatalogue: typeof StableCatalogue;
    EquipmentStableCatalogueHost: typeof StableCatalogueHost;
  }
}
