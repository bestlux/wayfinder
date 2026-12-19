import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { expect, it } from "vitest";

const chromePath = [
  process.env.FOUNDRY_CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find((entry): entry is string => Boolean(entry && existsSync(entry)));

const browserIt = chromePath ? it : it.skip;

const stylesheetEntry = readFileSync(resolve("styles/wayfinder.css"), "utf8");
const styles = [...stylesheetEntry.matchAll(/@import\s+"(?<path>[^"]+)";/gu)]
  .map((match) => match.groups?.path)
  .filter((path): path is string => typeof path === "string")
  .map((path) => readFileSync(resolve("styles", path.replace(/^\.\//u, "")), "utf8"))
  .join("\n");

browserIt(
  "keeps acquisition and ordinary panes reachable at every frozen app width",
  async () => {
    const browser = await chromium.launch({ executablePath: chromePath, headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      for (const width of [1240, 1180, 980, 760]) {
        await page.setContent(layoutFixture(width, "starting-equipment-pane", equipmentContent));
        const equipment = await page.evaluate(measureLayout);

        expect(equipment.rootOverflow, `root horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
        expect(equipment.stageOverflow, `stage horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
        expect(equipment.paneOverflow, `equipment horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
        expect(equipment.mountedResultCount, `mounted result contract at ${width}px`).toBe(36);
        expect(equipment.targetReachable, `review controls unreachable at ${width}px`).toBe(true);
        if (width <= 980) {
          expect(equipment.stageOverflowY).toBe("auto");
          expect(equipment.stageScrollHeight).toBeLessThanOrEqual(equipment.stageClientHeight + 1);
          expect(equipment.measuredRowHeight, `missing measured row at ${width}px`).toBeGreaterThan(0);
          expect(equipment.listClientHeight, `collapsed result viewport at ${width}px`).toBeGreaterThanOrEqual(
            equipment.measuredRowHeight
          );
          expect(equipment.cartClientHeight, `collapsed cart at ${width}px`).toBe(equipment.cartScrollHeight);
        }

        await page.setContent(layoutFixture(width, "ordinary-pane", ordinaryContent));
        const ordinary = await page.evaluate(measureLayout);
        expect(ordinary.rootOverflow, `ordinary root overflow at ${width}px`).toBeLessThanOrEqual(1);
        expect(ordinary.stageOverflow, `ordinary stage overflow at ${width}px`).toBeLessThanOrEqual(1);
        expect(ordinary.targetReachable, `ordinary controls unreachable at ${width}px`).toBe(true);
      }
    } finally {
      await browser.close();
    }
  },
  20_000
);

browserIt(
  "keeps the kit and three full rows in view while the compact step list opens locally",
  async () => {
    const browser = await chromium.launch({ executablePath: chromePath, headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      await page.setContent(layoutFixture(760, "starting-equipment-pane", equipmentContent));
      // Foundry unwraps the root template and reserves space for the window bar.
      await page.evaluate(() => {
        const shell = document.querySelector(".wayfinder-shell")!;
        shell.replaceWith(...shell.childNodes);
        document.querySelector<HTMLElement>(".wayfinder-app")!.style.paddingTop = "36px";
      });
      const actions = readFileSync(resolve("scripts/wayfinder/actions.js"), "utf8").replaceAll("export ", "");
      await page.addScriptTag({
        content: `${actions}\nbindWayfinderInteractions(document.querySelector(".wayfinder-app"), {}, new Map(), null);`,
      });
      const toggle = page.locator(".rail-toggle");
      const list = page.locator(".wizard-step-list");
      const shelf = page.locator(".equipment-result-list");
      const before = await shelf.boundingBox();
      expect(await list.isVisible()).toBe(false);
      expect(await toggle.getAttribute("aria-controls")).toBe(await list.getAttribute("id"));
      expect(await page.locator(".equipment-selection-record").isVisible()).toBe(false);
      expect(await page.locator(".equipment-policy-details summary").isVisible()).toBe(true);
      expect(await page.locator(".equipment-term").first().isVisible()).toBe(true);
      expect(
        await shelf.evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          return Array.from(element.children).filter((child) => {
            const row = child.getBoundingClientRect();
            return row.height > 0 && row.top >= bounds.top && row.bottom <= bounds.bottom;
          }).length;
        })
      ).toBeGreaterThanOrEqual(3);
      for (const selector of [".equipment-purse", ".equipment-cart footer button:last-child"]) {
        expect(
          await page.locator(selector).evaluate((element) => {
            const rect = element.getBoundingClientRect();
            const stage = element.closest(".wizard-stage")!.getBoundingClientRect();
            return rect.height > 0 && rect.top >= stage.top && rect.bottom <= stage.bottom;
          })
        ).toBe(true);
      }

      await toggle.press("Enter");
      expect(await list.isVisible()).toBe(true);
      expect(await list.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
      expect(await shelf.boundingBox()).toEqual(before);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Escape");
      expect(await list.isVisible()).toBe(false);
      expect(await toggle.evaluate((element) => document.activeElement === element)).toBe(true);
      await toggle.click();
      await page.locator(".equipment-search-row input").focus();
      expect(await list.isVisible()).toBe(false);
      await page.locator(".equipment-policy-details summary").click();
      expect(await page.locator(".equipment-selection-record").isVisible()).toBe(true);
      await page.locator(".wayfinder-app").evaluate((element) => {
        element.style.width = "1240px";
      });
      expect(await toggle.isVisible()).toBe(false);
      expect(await list.isVisible()).toBe(true);
    } finally {
      await browser.close();
    }
  },
  20_000
);

function layoutFixture(width: number, paneClass: string, content: string): string {
  const steps = '<div class="dummy-step">Step with a translated title</div>'.repeat(20);
  return `
    <style>
      html, body { margin: 0; }
      * { box-sizing: border-box; }
      .wayfinder-app { display: flex; width: ${width}px; height: 820px; }
      .wayfinder-app .window-content { width: 100%; height: 100%; }
      .dummy-step { height: 30px; flex: none; }
      .equipment-result-row { flex: none; height: var(--wayfinder-equipment-result-row-height); }
      .${paneClass} { min-width: 0; padding: 10px; }
      .ordinary-row { min-height: 56px; }
    </style>
    <style>${styles}</style>
    <div class="wayfinder-app">
      <div class="window-content">
        <section class="wayfinder-shell">
          <div class="status-note">Check items and coin on the character sheet after applying this build.</div>
          <section class="wizard-frame">
            <aside class="wizard-rail">
              <header class="rail-header">
                <h2 class="rail-actor-name">Example</h2>
                <div class="rail-status-row"><button class="rail-toggle" aria-expanded="false">Steps</button></div>
              </header>
              <div class="wizard-step-list">${steps}<button class="step-link active">Current</button></div>
            </aside>
            <main class="wizard-stage">
              <header class="stage-bar">Stage heading</header>
              <section class="${paneClass}">${content}</section>
            </main>
          </section>
          <footer class="wayfinder-footer">
            <div class="footer-support">Support controls</div>
            <button class="footer-readiness"><span>A long translated blocker that must remain readable</span></button>
            <div class="footer-actions">Apply controls</div>
          </footer>
        </section>
      </div>
    </div>`;
}

const results = Array.from(
  { length: 36 },
  (_, index) => `
    <article class="equipment-result-row" data-result-index="${index}" data-source-uuid="item-${index}">
      <button class="equipment-result">
        <span class="equipment-result-art"></span>
        <span class="equipment-result-copy"><strong>A long translated equipment item name ${index}</strong><small>Level 0 · Common · Player Core</small></span>
        <span class="equipment-result-price">100 gp</span>
      </button>
    </article>`
).join("");

const cartLine = `
  <article class="equipment-cart-line">
    <span><strong>A long translated cart item name</strong><small>Funding and configuration details</small></span>
    <div class="equipment-quantity">1</div><button>Remove</button>
  </article>`;

const equipmentContent = `
  <section class="equipment-policy-summary">
    <dl class="equipment-policy-primary">
      <div class="equipment-term"><dt>Authority</dt><dd>Owner chooses and applies</dd></div>
      <div class="equipment-term"><dt>Funding</dt><dd>Permanent items and coin</dd></div>
      <div class="equipment-term"><dt>Eligibility</dt><dd>Common gear from one approved source</dd></div>
      <div class="equipment-term"><dt>Budget</dt><dd>50 gp</dd></div>
      <div class="equipment-term equipment-selection-record"><dt>Chosen by</dt><dd>Example</dd></div>
    </dl>
    <div class="equipment-allowance-summary"><ul>${'<li class="equipment-allowance-chip">Level 1 permanent item</li>'.repeat(6)}</ul></div>
    <details class="equipment-policy-details"><summary>How this works</summary>
      <p class="equipment-policy-context">Existing gear stays on the actor sheet</p>
    </details>
  </section>
  <div class="equipment-workspace">
    <section class="equipment-catalogue">
      <div class="equipment-search-row"><label class="search-shell"><i></i><input type="search" value="" /></label><button class="secondary compact">Clear filters</button></div>
      <div class="equipment-catalogue-projection">
        <div class="equipment-filter-row">${["Available", "Armor", "Weapons", "Gear", "Level", "Rarity", "Source"].map((label) => `<button class="equipment-type-chip"><span>${label}</span><span class="equipment-filter-count">36</span></button>`).join("")}</div>
        <p class="equipment-result-count"><span>Showing 36 of 500</span><small>Common equipment</small></p>
        <div class="equipment-result-list">${results}</div>
      </div>
    </section>
    <aside class="equipment-detail">Equipment detail</aside>
    <section class="equipment-cart">
      <header class="equipment-cart-summary"><span class="equipment-purse">Remaining 15 gp</span></header>
      <div class="equipment-cart-lines">${cartLine.repeat(10)}</div>
      <footer data-reachability-target><span>Review the complete acquisition</span><div><button>Keep all</button><button>Confirm</button></div></footer>
    </section>
  </div>`;

const ordinaryContent = `${'<div class="ordinary-row">A translated non-equipment choice row</div>'.repeat(
  24
)}<button data-reachability-target>Continue ordinary workflow</button>`;

function measureLayout() {
  const root = document.querySelector<HTMLElement>(".wayfinder-shell")!;
  const stage = document.querySelector<HTMLElement>(".wizard-stage")!;
  const pane = stage.querySelector<HTMLElement>("section")!;
  const target = stage.querySelector<HTMLElement>("[data-reachability-target]")!;
  const resultList = stage.querySelector<HTMLElement>(".equipment-result-list");
  const measuredRow = resultList?.querySelector<HTMLElement>("[data-result-index]");
  const cart = stage.querySelector<HTMLElement>(".equipment-cart");
  stage.scrollTop = stage.scrollHeight;
  const stageRect = stage.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  return {
    rootOverflow: root.scrollWidth - root.clientWidth,
    stageOverflow: stage.scrollWidth - stage.clientWidth,
    paneOverflow: pane.scrollWidth - pane.clientWidth,
    stageOverflowY: getComputedStyle(stage).overflowY,
    stageClientHeight: stage.clientHeight,
    stageScrollHeight: stage.scrollHeight,
    listClientHeight: resultList?.clientHeight ?? 0,
    measuredRowHeight: measuredRow?.clientHeight ?? 0,
    mountedResultCount: resultList?.querySelectorAll("[data-result-index]").length ?? 0,
    cartClientHeight: cart?.clientHeight ?? 0,
    cartScrollHeight: cart?.scrollHeight ?? 0,
    targetReachable: targetRect.top < stageRect.bottom && targetRect.bottom > stageRect.top,
  };
}
