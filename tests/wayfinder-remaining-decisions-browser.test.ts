import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { expect, it } from "vitest";

const chromePath = [
  process.env.FOUNDRY_CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
].find((entry): entry is string => Boolean(entry && existsSync(entry)));

it.skipIf(!chromePath)(
  "opens on demand, dismisses locally and passes the correct step and focus to navigation",
  async () => {
    const styles = ["tokens-base", "footer-responsive", "remaining-decisions"]
      .map((name) => readFileSync(resolve("styles/wayfinder", name + ".css"), "utf8"))
      .join("\n");
    const browser = await chromium.launch({ executablePath: chromePath, headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 760, height: 820 } });
      const markup = `<style>body {margin:0} * {box-sizing:border-box} .window-content {height:820px} ${styles}</style>
      <main class="wayfinder-app"><div class="window-content">
        <div style="flex:1"><button id="outside">Rail</button></div>
        <footer class="wayfinder-footer">
          <div class="footer-support">Clear Draft · Feedback</div>
          <div class="wf-readiness-group">
            <button class="footer-readiness"><span>Class must be selected before you can apply the rest of the draft</span></button>
            <div data-wayfinder-decisions>
              <button data-wayfinder-decisions-toggle aria-expanded="false">24 left</button>
              <nav data-wayfinder-decisions-panel hidden>
                <header><h3>Remaining decisions</h3><button data-wayfinder-decisions-close>Close</button></header>
                <div data-wayfinder-decisions-list></div>
              </nav>
            </div>
          </div>
          <div class="footer-actions"><button>Save Draft</button><button>Apply Changes</button></div>
        </footer>
      </div></main>
      <script type="module">
        import {bindRemainingDecisions,buildRemainingDecisions} from "/decisions.js";
        window.game = { i18n: {localize: key => key.split(".").at(-1), format: (_, {level}) => "Level "+level} };
        const steps = Array.from({length:24},(_,i)=>({id:"step-"+i,slotId:"slot-"+i,level:Math.floor(i/2)+1,slotKind:"class"}));
        const issues = steps.map((step,i)=>({...step,stepId:step.id,focusId:"control-"+i,message:"<img> Choose "+i}));
        const view = buildRemainingDecisions("actor",steps,issues);
        bindRemainingDecisions(document.querySelector("main"),view,async event => {
          document.body.dataset.selected = JSON.stringify(event.currentTarget.dataset);
        });
      </script>`;
      await page.route("**/*", (route) =>
        new URL(route.request().url()).pathname === "/decisions.js"
          ? route.fulfill({
              path: resolve("scripts/wayfinder/application/remaining-decisions.js"),
              contentType: "text/javascript",
            })
          : route.fulfill({ body: markup, contentType: "text/html" })
      );
      await page.goto("https://decisions.invalid/");
      const toggle = page.locator("[data-wayfinder-decisions-toggle]");
      const list = page.locator("[data-wayfinder-decisions-list]");
      const rows = list.locator("button");
      expect(await rows.count()).toBe(0);
      await toggle.press("Enter");
      expect(await toggle.getAttribute("aria-expanded")).toBe("true");
      expect(await rows.count()).toBe(24);
      expect(await list.locator("img").count()).toBe(0);
      expect(await rows.first().evaluate((el) => el.matches(":focus"))).toBe(true);
      expect(await list.evaluate((el) => el.clientHeight > 0 && el.scrollHeight > el.clientHeight)).toBe(true);
      expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(760);
      await page.keyboard.press("Escape");
      expect(await toggle.evaluate((el) => el.matches(":focus"))).toBe(true);
      expect(await list.isVisible()).toBe(false);
      await toggle.click();
      await page.locator("[data-wayfinder-decisions-close]").click();
      expect(await toggle.evaluate((el) => el.matches(":focus"))).toBe(true);
      expect(await list.isVisible()).toBe(false);
      await toggle.click();
      await page.locator("#outside").click();
      expect(await list.isVisible()).toBe(false);
      await page.evaluate(() => {
        document.addEventListener("mouseup", () => {
          if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
        });
      });
      await toggle.click();
      await toggle.click();
      expect(await list.isVisible()).toBe(false);
      await toggle.click();
      await rows.last().click();
      expect(await rows.count()).toBe(24);
      expect(await list.isVisible()).toBe(false);
      expect(JSON.parse((await page.locator("body").getAttribute("data-selected"))!)).toMatchObject({
        wayfinderAction: "select-step",
        stepId: "step-23",
        focusId: "control-23",
        keyboardFocus: "true",
      });
      await toggle.click();
      await rows.first().evaluate((el) => {
        el.closest("footer")?.remove();
        (el as HTMLButtonElement).click();
      });
      expect(await page.locator("body").getAttribute("data-selected")).toContain("step-23");
    } finally {
      await browser.close();
    }
  },
  15_000
);
