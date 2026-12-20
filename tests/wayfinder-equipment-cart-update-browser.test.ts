import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, type Page } from "playwright-core";
import { expect, it } from "vitest";
import type { updateEquipmentCart } from "../src/wayfinder/application/equipment-cart-update";

const chromePath = [
  process.env.FOUNDRY_CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((entry): entry is string => Boolean(entry && existsSync(entry)));
const browserIt = chromePath ? it : it.skip;
const scripts = [
  "equipment-accessibility",
  "foundry-keyboard-focus-service",
  "starting-equipment-render-session",
  "equipment-cart-update",
]
  .map((file) => readFileSync(resolve(`scripts/wayfinder/application/${file}.js`), "utf8"))
  .join("\n")
  .replace(/^import[^\n]+\n/gmu, "")
  .replaceAll("export ", "");

function line(id: string) {
  return `<article class="equipment-cart-line" tabindex="-1" data-wayfinder-focus-id="${id}">
    <span class="equipment-cart-copy"><strong>${id}</strong></span><span class="equipment-cart-price">2 sp</span>
    <div class="equipment-quantity">
      <input type="number" data-wayfinder-equipment-quantity data-line-id="${id}" value="1">
      <button data-wayfinder-action="change-equipment-quantity" data-line-id="${id}" data-delta="1">+</button>
    </div>
    <button data-wayfinder-action="remove-equipment-line" data-line-id="${id}">Remove</button>
  </article>`;
}

async function withCart(run: (page: Page) => Promise<void>) {
  const browser = await chromium.launch({ executablePath: chromePath, headless: true });
  try {
    const page = await browser.newPage();
    await page.setContent(`<template>
      <section class="equipment-cart" data-application-part="equipment-cart" data-step-id="gear">
        <p role="status" aria-live="polite">Spent 4 sp</p>
        <header class="equipment-cart-summary"><span class="equipment-purse">1 sp left</span></header>
        <div class="equipment-cart-lines" data-wayfinder-scroll-id="gear:equipment-cart">${line("A")}${line("B")}</div>
        <footer tabindex="-1" data-wayfinder-focus-id="review"><button data-wayfinder-action="review-equipment-purchases">Review</button></footer>
      </section>
      <aside data-application-part="equipment-detail"><button data-wayfinder-action="add-equipment-item">Buy 2 sp</button></aside>
    </template>`);
    await page.addScriptTag({ content: scripts });
    await page.evaluate(() => {
      window.cartParts = () => {
        const parts = document.querySelector("template")!.content.cloneNode(true) as DocumentFragment;
        return { "equipment-cart": parts.querySelector("section")!, "equipment-detail": parts.querySelector("aside")! };
      };
      document.body.append(...Object.values(window.cartParts()));
      window.markWayfinderKeyboardFocus(document.body);
      for (const input of document.querySelectorAll("input")) input.dataset.wayfinderCommittedValue = input.value;
    });
    await run(page);
  } finally {
    await browser.close();
  }
}

browserIt(
  "updates the amount and purse while retaining controls, listeners and another pending edit",
  async () => {
    await withCart(async (page) => {
      const state = await page.evaluate(() => {
        const field = document.querySelector("input")!;
        const other = document.querySelectorAll("input")[1]!;
        const button = document.querySelector("button")!;
        const status = document.querySelector("p")!;
        let clicks = 0;
        button.addEventListener("click", () => clicks++);
        button.setAttribute("aria-busy", "true");
        other.setAttribute("style", "");
        other.value = "7";
        field.focus();
        const parts = window.cartParts();
        const cart = parts["equipment-cart"];
        cart.querySelector("input")!.defaultValue = "2";
        cart.querySelector(".equipment-cart-price")!.textContent = "4 sp";
        cart.querySelector("p")!.textContent = "Spent 6 sp";
        cart.querySelector(".equipment-purse")!.classList.add("is-overspent");
        cart.querySelector(".equipment-purse")!.textContent = "1 sp over";
        cart.querySelector("footer button")!.setAttribute("disabled", "");
        parts["equipment-detail"].querySelector("button")!.disabled = true;
        const targets = window.updateEquipmentCart(document.body, parts, null);
        document.querySelector("button")!.click();
        return {
          focused: document.activeElement === field,
          clicks,
          amount: [field.value, field.defaultValue, field.dataset.wayfinderCommittedValue],
          price: document.querySelector(".equipment-cart-price")?.textContent,
          unrelated: other.isConnected && other.value === "7",
          status: status.isConnected && status.textContent,
          purse: document.querySelector(".equipment-purse.is-overspent")?.textContent,
          review: document.querySelector<HTMLButtonElement>("footer button")?.disabled,
          bind: targets?.map((el) => el.tagName),
          replace: Object.keys(parts),
        };
      });
      expect(state).toEqual({
        focused: true,
        clicks: 1,
        amount: ["2", "2", "2"],
        price: "4 sp",
        unrelated: true,
        status: "Spent 6 sp",
        purse: "1 sp over",
        review: true,
        bind: ["FOOTER"],
        replace: ["equipment-detail"],
      });
    });
  },
  20_000
);

browserIt(
  "keeps the next line connected and moves focus off a removed row",
  async () => {
    await withCart(async (page) => {
      const result = await page.evaluate(() => {
        const input = document.querySelectorAll("input")[1]!;
        input.setAttribute("style", "");
        let blurs = 0;
        input.addEventListener("blur", () => blurs++);
        input.focus();
        const parts = window.cartParts();
        parts["equipment-cart"].querySelector("article")!.remove();
        const targets = window.updateEquipmentCart(document.body, parts, ["B", "review"]);
        const retained = document.activeElement === input && blurs === 0;
        const empty = window.cartParts();
        empty["equipment-cart"].querySelector(".equipment-cart-lines")!.replaceChildren();
        empty["equipment-cart"]
          .querySelector("header")!
          .insertAdjacentHTML("afterend", '<p class="equipment-cart-empty">Empty</p>');
        window.updateEquipmentCart(document.body, empty, ["review"]);
        const removed = {
          retained,
          bind: targets?.length,
          replace: Object.keys(parts),
          empty: !!document.querySelector(".equipment-cart-empty"),
          review: document.activeElement === document.querySelector("footer"),
        };
        const added = window.updateEquipmentCart(document.body, window.cartParts(), null);
        return { ...removed, added: added?.map((row) => row.isConnected && row.dataset.wayfinderFocusId) };
      });
      expect(result).toEqual({ retained: true, bind: 0, replace: [], empty: true, review: true, added: ["A", "B"] });
    });
  },
  20_000
);

browserIt(
  "leaves both parts untouched on invalid structure, duplicate keys or reordering",
  async () => {
    await withCart(async (page) => {
      const untouched = await page.evaluate(() => {
        const before = document.body.innerHTML;
        return ["missing", "duplicate", "reordered"].every((scenario) => {
          const parts = window.cartParts();
          const cart = parts["equipment-cart"];
          const rows = cart.querySelectorAll("article");
          if (scenario === "missing") cart.querySelector("footer")!.remove();
          if (scenario === "duplicate") rows[1]!.dataset.wayfinderFocusId = "A";
          if (scenario === "reordered") rows[0]!.before(rows[1]!);
          const result = window.updateEquipmentCart(document.body, parts, null);
          return result === null && Object.keys(parts).length === 2 && before === document.body.innerHTML;
        });
      });
      expect(untouched).toBe(true);
    });
  },
  20_000
);

declare global {
  interface Window {
    updateEquipmentCart: typeof updateEquipmentCart;
    markWayfinderKeyboardFocus(root: ParentNode): number;
    cartParts: () => { "equipment-cart": HTMLElement; "equipment-detail": HTMLElement };
  }
}
