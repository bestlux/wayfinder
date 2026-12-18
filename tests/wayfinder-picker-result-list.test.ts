import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { expect, it } from "vitest";
import type { PickerResultListHost } from "../src/wayfinder/application/picker-result-list";
import type { PickStepPane, SpellChoiceStepPane } from "../src/wayfinder/view-models";

const chrome = [
  process.env.FOUNDRY_CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((path) => path && existsSync(path));

it("renders only a window host above forty matches, keeping the full count and regular short-list markup", () => {
  for (const file of ["pick-results", "spell-choice-results"]) {
    const template = readFileSync(resolve("templates/wayfinder/" + file + ".hbs"), "utf8");
    expect(template).toContain('data-wayfinder-result-count="{{activePane.resultCount}}"');
    expect(template).toMatch(
      /#if \(lookup activePane.options 40\).*data-wayfinder-virtual-list.*else if activePane.options.length.*#each activePane.options/s
    );
  }
});

declare global {
  interface Window {
    PickerResultListHost: typeof PickerResultListHost;
    pickerHost: PickerResultListHost;
    mountPicker: (spell: boolean, search?: string) => void;
    lastAction: string[];
  }
}

it.skipIf(!chrome)(
  "keeps variable-height picker rows usable during jumps, resize, keyboard actions and replacement",
  async () => {
    const browser = await chromium.launch({ executablePath: chrome, headless: true });
    try {
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const styles = readFileSync(resolve("styles/wayfinder/picker-preview.css"), "utf8");
      const script = readFileSync(resolve("scripts/wayfinder/application/picker-result-list.js"), "utf8")
        .replaceAll("export ", "")
        .concat("\nwindow.PickerResultListHost = PickerResultListHost;");
      await page.setContent(`<style>${styles}
      * {box-sizing:border-box}
      .option-browser-scroll {width:340px;height:500px}
      .browser-header {height:80px}
    </style>
    <div class="wayfinder-app"><div class="option-browser-scroll" data-step-id="test" data-wayfinder-scroll-id="test:options">
      <header class="browser-header"><input data-wayfinder-search></header>
      <div data-wayfinder-option-list><div style="height:100px"></div><div class="option-list" data-wayfinder-virtual-list></div></div>
    </div><button id="next">Next</button></div>`);
      await page.addScriptTag({ content: script });
      await page.evaluate(() => {
        const host = (window.pickerHost = new window.PickerResultListHost());
        window.mountPicker = (spell, search = "") => {
          const viewport = document.querySelector<HTMLElement>(".option-browser-scroll")!;
          const scroll = new Map([["test:options", viewport.scrollTop]]);
          host.captureFocus(document.body);
          const list = viewport.querySelector(".option-list")!;
          list.replaceWith(list.cloneNode(false));
          const options = Array.from({ length: 401 }, (_, i) => ({
            name: i === 0 ? "<b>Plain text</b>" : "Arcane option " + i,
            img: "data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=",
            value: "value-" + i,
            sourceLabel: "Test source",
            selected: i === 400,
            previewing: i === 0,
            level: 1,
            rarity: "common",
            ...(spell
              ? { rankLabel: "Rank 1" }
              : {
                  disclosure:
                    i % 3 === 0 ? "Some choices may require manual setup on the PF2E sheet. ".repeat(3) : null,
                }),
          }));
          const pane = { stepId: "test", search, kind: spell ? "spell-choice" : "pick-item", options } as
            | SpellChoiceStepPane
            | PickStepPane;
          host.mount(
            document.body,
            pane,
            (event) => {
              const { wayfinderAction, value, spellIntent } = (event.currentTarget as HTMLButtonElement).dataset;
              window.lastAction = [wayfinderAction!, value!, spellIntent ?? ""];
            },
            scroll
          );
        };
        window.mountPicker(false);
      });
      const main = page.locator(".option-main");
      expect(await main.count()).toBeLessThan(40);
      expect(await main.first().getAttribute("data-keyboard-focus")).toBe("true");
      expect(await page.locator(".option-name").first().textContent()).toBe("<b>Plain text</b>");
      expect(await page.locator(".option-name b").count()).toBe(0);
      await main.first().focus();
      const coverage = await page.evaluate(async () => {
        const observerErrors: string[] = [];
        window.addEventListener("error", (event) => observerErrors.push(event.message));
        const viewport = document.querySelector<HTMLElement>(".option-browser-scroll")!;
        const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const gaps: number[] = [];
        let max = 0;
        for (const width of [340, 280, 440]) {
          viewport.style.width = width + "px";
          viewport.style.height = width + 120 + "px";
          for (const y of [1300, 8200, 12200, 2100, 13000, 100000]) {
            viewport.scrollTop = y;
            viewport.dispatchEvent(new Event("scroll"));
            for (let i = 0; i < 3; i++) {
              const rows = [...viewport.querySelectorAll(".option-row")];
              max = Math.max(max, rows.length);
              const box = viewport.getBoundingClientRect();
              let bottom = box.top + 80;
              for (const row of rows) {
                const bounds = row.getBoundingClientRect();
                if (bounds.bottom <= bottom || bounds.top >= box.bottom) continue;
                gaps.push(bounds.top - bottom);
                bottom = bounds.bottom;
              }
              gaps.push(box.bottom - bottom);
              await frame();
            }
          }
        }
        return {
          max,
          observerErrors,
          gap: Math.max(...gaps),
          focused: (document.activeElement as HTMLElement)?.dataset.value,
          lastVisible: viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight,
        };
      });
      expect(coverage.max).toBeLessThanOrEqual(32);
      expect(coverage.observerErrors).toEqual([]);
      expect(coverage.gap).toBeLessThanOrEqual(1);
      expect(coverage.focused).toBe("value-0");
      expect(coverage.lastVisible).toBeLessThanOrEqual(1);
      await page.keyboard.press("End");
      const focused = page.locator("button:focus");
      expect(await focused.getAttribute("data-value")).toBe("value-400");
      expect(await page.locator('[aria-posinset="401"]').getAttribute("aria-setsize")).toBe("401");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      expect(await page.evaluate(() => window.lastAction)).toEqual(["select-option", "value-400", ""]);
      await page.keyboard.press("ArrowUp");
      expect(await focused.getAttribute("data-value")).toBe("value-399");
      await page.evaluate(() => window.mountPicker(true));
      expect(await focused.getAttribute("data-value")).toBe("value-399");
      await page.keyboard.press("Enter");
      expect(await page.evaluate(() => window.lastAction)).toEqual(["toggle-spell-choice", "value-399", "add"]);
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      expect(await page.evaluate(() => window.lastAction)).toEqual(["toggle-spell-choice", "value-400", "remove"]);
      await page.evaluate(() =>
        document
          .querySelector("[data-wayfinder-option-list]")!
          .dispatchEvent(new CustomEvent("wayfinder-picker-preview", { detail: "value-1" }))
      );
      await page.keyboard.press("Home");
      expect(await page.locator(".option-row.previewing .option-main").getAttribute("data-value")).toBe("value-1");
      await page.keyboard.press("PageDown");
      expect(await focused.getAttribute("data-value")).not.toBe("value-0");
      await page.keyboard.press("Tab");
      expect(await focused.getAttribute("id")).toBe("next");
      const after = await page.evaluate(() => {
        const viewport = document.querySelector<HTMLElement>(".option-browser-scroll")!;
        viewport.querySelector("input")!.focus();
        viewport.scrollTop = 5400;
        window.mountPicker(true);
        const restored = viewport.scrollTop;
        window.mountPicker(true, "arcane");
        const reset = viewport.scrollTop;
        window.pickerHost.dispose();
        const first = viewport.querySelector(".option-row");
        viewport.scrollTop = 14000;
        viewport.dispatchEvent(new Event("scroll"));
        return { restored, reset, firstPreserved: first === viewport.querySelector(".option-row") };
      });
      expect(after).toEqual({ restored: 5400, reset: 0, firstPreserved: true });
      expect(errors).toEqual([]);
    } finally {
      await browser.close();
    }
  },
  20_000
);
