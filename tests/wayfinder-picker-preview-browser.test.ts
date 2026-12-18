import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { expect, it } from "vitest";
import type { showPickerPreview } from "../src/wayfinder/application/picker-preview.js";
import type { PickerRenderSession } from "../src/wayfinder/application/picker-render-session.js";
import type { PreviewPane } from "../src/wayfinder/view-models.js";

const chromePath = [
  process.env.FOUNDRY_CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
].find((path): path is string => Boolean(path && existsSync(path)));

declare global {
  interface Window {
    showPickerPreview: typeof showPickerPreview;
  }
}

it.skipIf(!chromePath)(
  "keeps focus and rows while only the latest valid preview can commit",
  async () => {
    const browser = await chromium.launch({ executablePath: chromePath, headless: true });
    try {
      const page = await browser.newPage();
      const markup = `<script type="module">
        import { showPickerPreview } from "/wayfinder/application/picker-preview.js";
        window.showPickerPreview = showPickerPreview;
      </script>
      <div data-step-id="spells" data-wayfinder-option-list>
        <div data-wayfinder-filter-menu class="is-open">
          <button class="picker-filter-trigger is-open" aria-expanded="true"></button>
          <div class="picker-filter-panel"></div>
        </div>
        <article class="option-row previewing"><button data-wayfinder-action="preview-option" data-value="pack:a">A</button></article>
        <article class="option-row"><button data-wayfinder-action="preview-option" data-value="pack:b">B</button></article>
      </div>
      <section class="preview-pane" data-step-id="spells" data-wayfinder-preview-value="pack:a">
        <button>Old action</button>
      </section>`;
      await page.route("**/*", (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === "/") return route.fulfill({ contentType: "text/html", body: markup });
        if (
          ![
            "/wayfinder/application/picker-preview.js",
            "/wayfinder/application/foundry-keyboard-focus-service.js",
            "/constants.js",
            "/shared/foundry-compat.js",
          ].includes(path)
        ) {
          return route.abort();
        }
        return route.fulfill({ path: resolve("scripts", path.slice(1)), contentType: "text/javascript" });
      });
      await page.goto("https://picker.invalid/");
      const result = await page.evaluate(async () => {
        let current = true;
        let reads = 0;
        let clicks = 0;
        let releaseDocument!: () => void;
        const slow = new Promise<void>((done) => {
          releaseDocument = done;
        });
        const previewValueByStepId = new Map<string, string>();
        const session = {
          basePane: { stepId: "spells" },
          step: { kind: "spell-choice" },
          selectedValues: ["pack:b"],
          previewValue: "pack:a",
          options: [
            { value: "pack:a", name: "A" },
            { value: "pack:b", name: "B" },
          ],
        } as PickerRenderSession;
        Object.assign(window, {
          game: { i18n: { localize: (key: string) => key.split(".").at(-1) } },
          foundry: {
            applications: {
              handlebars: {
                renderTemplate: async (_path: string, { activePane }: { activePane: { preview: PreviewPane } }) =>
                  `<header class="preview-banner"><div class="preview-actions"><button data-wayfinder-action="toggle-spell-choice">${activePane.preview.title} ${activePane.preview.selectedLabel}</button></div></header>`,
              },
            },
          },
        });
        const root = document.body;
        const list = root.querySelector<HTMLElement>("[data-wayfinder-option-list]")!;
        const b = list.querySelector<HTMLButtonElement>('[data-value="pack:b"]')!;
        const pane = root.querySelector<HTMLElement>(".preview-pane")!;
        const highlighted: string[] = [];
        list.addEventListener("wayfinder-picker-preview", (event) => highlighted.push((event as CustomEvent).detail));
        b.focus();
        const show = (value: string, title: string, wait?: Promise<void>, fail = false) =>
          window.showPickerPreview({
            root,
            session,
            previewValueByStepId,
            value,
            isCurrent: () => current,
            onActionClick: () => clicks++,
            buildPreview: async () => {
              reads++;
              await wait;
              if (fail) throw new Error("Preview read failed");
              return { value, title } as PreviewPane;
            },
          });
        await show("pack:a", "Already displayed");
        await show("unknown", "Not a valid option");
        const first = show("pack:b", "Slow B", slow);
        const pending = {
          busy: pane.getAttribute("aria-busy"),
          highlighted: b.parentElement?.classList.contains("previewing"),
          noOldAction: !pane.querySelector("button"),
          menuClosed: !list.querySelector(".picker-filter-panel"),
        };
        await show("pack:b", "Duplicate");
        await show("pack:a", "A");
        const firstAction = pane.textContent;
        await show("pack:b", "Latest B");
        releaseDocument();
        await first;
        const lastAction = pane.textContent;
        const keyboard = pane.querySelector("button")?.dataset.keyboardFocus;
        pane.querySelector("button")?.click();
        const beforeRetry = { reads, clicks, highlighted: [...highlighted], value: previewValueByStepId.get("spells") };
        await show("pack:a", "Failed A", undefined, true);
        const retry = pane.textContent?.includes("Retry");
        await show("pack:a", "Retried A");
        const recovered = pane.textContent;
        const stale = show("pack:b", "Changed source", Promise.resolve());
        current = false;
        await stale;
        return {
          pending,
          firstAction,
          lastAction,
          keyboard,
          beforeRetry,
          retry,
          recovered,
          staleAction: !!pane.querySelector("button"),
          retained: list.isConnected && document.activeElement === b,
        };
      });
      expect(result).toEqual({
        pending: { busy: "true", highlighted: true, noOldAction: true, menuClosed: true },
        firstAction: "A Add to draft",
        lastAction: "Latest B Remove from draft",
        keyboard: "true",
        beforeRetry: { reads: 3, clicks: 1, highlighted: ["pack:b", "pack:a", "pack:b"], value: "pack:b" },
        retry: true,
        recovered: "Retried A Add to draft",
        staleAction: false,
        retained: true,
      });
    } finally {
      await browser.close();
    }
  },
  20_000
);
