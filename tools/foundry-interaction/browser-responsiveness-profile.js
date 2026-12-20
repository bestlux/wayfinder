/* global Actor, document, game, MutationObserver, requestAnimationFrame, getComputedStyle */
/* global loadWayfinderModules, fixtureOwnershipFor, seedCreationDraft, completeDraft, buildPlan, executeCoreEquipmentCommand */
globalThis.__wfProfile = (() => {
  const spellStep = "spell-choice-wizard-spellbook-level-5";
  const gearStep = "starting-equipment-level-5";
  const ancestryStep = "ancestry-level-1";
  const browsing = (mode) => mode === "gearBrowse" || mode === "gearTyping";
  const previewPurchase = (mode) => mode === "gearPreview" || mode === "gearPreviewSaved";
  const purchasing = (mode) => mode === "gearCart" || previewPurchase(mode);
  const equipment = (mode) => browsing(mode) || purchasing(mode) || ["gear", "buy", "compact"].includes(mode);
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  let app;
  const q = (selector) => app.element.querySelector(selector);
  const all = (selector) => [...app.element.querySelectorAll(selector)];
  const list = () => q("[data-wayfinder-option-list]");
  const count = () => Number(list()?.dataset.wayfinderResultCount);
  const onStep = (id) => !!id && q(".step-link.active")?.dataset.stepId === id &&
    q("[data-wayfinder-step-heading]")?.dataset.wayfinderStepHeading === id;
  const gearHost = () => q("[data-equipment-stable-host]");
  const total = () => Number(gearHost()?.dataset.totalResults);
  const dagger = () => all("[data-equipment-item]").find((e) => e.querySelector(".equipment-result-name")?.textContent === "Dagger");

  function guardWorld({ world, moduleId }) {
    if (!world || game.world.id !== world || !game.user.isGM || game.system.id !== "pf2e" || !game.modules.get(moduleId)?.active) {
      throw Error("Wrong world, user, system or module.");
    }
  }

  function fixture(args) {
    guardWorld(args);
    const actor = game.actors.get(args.actorId);
    if (!args.marker || !actor || actor.id !== args.actorId || actor.name !== args.marker ||
        actor.getFlag(args.moduleId, "speedProbe") !== args.marker) throw Error("Wrong fixture.");
    return actor;
  }

  function preflight(args) {
    guardWorld(args);
    const { moduleId, mode, marker } = args;
    if (!!args.instrumentDev !== !!globalThis.__wfProfileCalls) throw Error("Unexpected development counters.");
    if (!marker || game.actors.some((a) => a.name === marker)) throw Error("Invalid fixture marker.");
    if (mode !== "boot" && game.i18n.lang !== "en") throw Error("English fixture required.");
    if (equipment(mode)) {
      const policy = game.settings.get(moduleId, "equipmentPolicy");
      if (policy.higherLevelStartAuthority !== "actor-owner-attestation" ||
          policy.recipeChoiceAuthority !== "actor-owner" || !policy.enabledRecipes.includes("lump-sum")) {
        throw Error("Unsupported equipment policy.");
      }
    }
    const hits = performance.getEntriesByType("resource").filter((entry) => entry.name.includes("/modules/" + moduleId + "/scripts/"));
    if (!hits.length) throw Error("Missing script timings.");
    return {
      foundry: game.version, pf2e: game.system.version, installed: game.modules.get(moduleId).version,
      lang: game.i18n.lang, templates: globalThis.__wfProfileTemplates, actors: game.actors.size,
      requests: hits.length, span: Math.round(Math.max(...hits.map((r) => r.responseEnd)) - Math.min(...hits.map((r) => r.startTime))),
    };
  }

  async function create(args) {
    preflight(args);
    const actor = await Actor.create({
      name: args.marker, type: "character", ownership: fixtureOwnershipFor(game.user),
      flags: { [args.moduleId]: { speedProbe: args.marker } }, system: { details: { level: { value: 1 } } },
    });
    return actor.id;
  }

  async function cleanup(args) {
    const actor = fixture(args);
    try {
      for (const openApp of Object.values(actor.apps ?? {})) await openApp.close({ animate: false });
    } finally {
      await fixture(args).delete();
    }
    return { absent: !game.actors.has(args.actorId), actors: game.actors.size };
  }

  async function open(args) {
    const { moduleId, mode, smokeCase, width } = args;
    const actor = fixture(args);
    const modules = await loadWayfinderModules(moduleId);
    const fresh = mode === "level" || mode === "ancestry";
    if (!fresh) {
      const draft = modules.createEmptyDraft(5);
      await seedCreationDraft(draft, smokeCase);
      const fill = await completeDraft(actor, draft, smokeCase, modules, { skipStepIds: new Set([spellStep, gearStep]) });
      if (fill.warnings.length || fill.classifications.length) throw Error("Incomplete wizard fixture.");
      if (equipment(mode)) {
        const { steps } = await buildPlan(actor, draft, modules);
        for (const command of [
          { type: "initialize", selectedRecipe: "lump-sum" },
          { type: "activate-policy", startKind: "new-campaign", reason: "Disposable performance fixture" },
        ]) await executeCoreEquipmentCommand(actor, draft, command, steps, modules, moduleId);
      }
      await fixture(args).setFlag(moduleId, "draft", draft);
    }
    app = new modules.WayfinderApp({ actor });
    const start = performance.now();
    await app.render(true);
    app.setPosition({ width, height: 820 });
    await frame();
    await frame();
    const result = {
      open: Math.round(performance.now() - start), step: q("[data-wayfinder-step-heading]")?.dataset.wayfinderStepHeading,
      steps: all(".step-link").length, count: count(), rows: all(".option-row").length,
    };
    if (result.step !== (fresh ? ancestryStep : spellStep) || !result.count) throw Error("Wrong starting pane.");
    if (equipment(mode)) {
      await observe(() => q(`[data-wayfinder-action="select-step"][data-step-id="${gearStep}"]`).click(),
        () => q("[data-wayfinder-equipment-search]") && q("[data-equipment-item]"));
      if (mode === "buy" || mode === "compact" || purchasing(mode)) {
        result.gearTotal = total();
        const query = previewPurchase(mode) ? "D" : "Dagger";
        await observe(() => input(q("[data-wayfinder-equipment-search]"), query),
          () => gearHost()?.dataset.wayfinderRenderedQuery === query && dagger());
      }
    }
    return result;
  }

  function input(node, value) {
    node.focus();
    node.value = value;
    node.dispatchEvent(new Event("input", { bubbles: true }));
  }

  // Observe the intended content first. Two rAFs then give the browser an opportunity to paint it.
  async function observe(action, correct) {
    let observer;
    let timer;
    try {
      await new Promise((resolve, reject) => {
        const check = () => {
          try {
            if (correct()) resolve();
          } catch (error) {
            reject(error);
          }
        };
        observer = new MutationObserver(check);
        observer.observe(app.element, { childList: true, subtree: true, attributes: true, characterData: true });
        timer = setTimeout(() => reject(Error("Action never settled.")), 7000);
        const pending = action();
        if (pending instanceof Promise) pending.catch(reject);
        check();
      });
    } finally {
      clearTimeout(timer);
      observer.disconnect();
    }
  }

  function trackCalls(calls, onRender) {
    const restore = [];
    function wrap(owner, method) {
      const original = owner[method];
      if (typeof original !== "function") return;
      calls[method] = 0;
      const own = Object.hasOwn(owner, method);
      owner[method] = function (...args) {
        calls[method]++;
        if (method === "render") onRender?.();
        return original.apply(this, args);
      };
      restore.push(() => {
        if (own) owner[method] = original;
        else delete owner[method];
      });
    }
    wrap(app, "render");
    for (const pack of globalThis.__wfProfileCalls ? game.packs.values() : []) {
      wrap(pack, "getDocument");
      wrap(pack, "getDocuments");
    }
    return () => restore.forEach((undo) => undo());
  }

  async function measure({ mode, samples, gearTotal }) {
    const rows = [];
    const actions = buildActions(mode, gearTotal);
    const warmups = mode === "compact" ? 0 : mode === "level" ? 1 : 2;
    if (!PerformanceObserver.supportedEntryTypes.includes("longtask")) throw Error("Long tasks unavailable.");
    const trackPurchase = mode === "buy" || previewPurchase(mode);
    const calls = globalThis.__wfProfileCalls ?? (mode === "gearTyping" || trackPurchase ? {} : null);
    let firstRender;
    const restore = calls && trackCalls(calls, trackPurchase ? () => { firstRender ??= performance.now(); } : null);
    let longTasks = 0;
    const tasks = new PerformanceObserver((list) => { longTasks += list.getEntries().length; });
    const sample = (measured) => async (name, action, correct, burst) => {
      await frame();
      const rail = q(".wizard-rail");
      const first = q(".option-row");
      if (calls) for (const key of Object.keys(calls)) calls[key] = 0;
      firstRender = undefined;
      longTasks = 0;
      tasks.observe({ type: "longtask" });
      const start = performance.now();
      await observe(action, correct);
      const ready = performance.now() - start;
      await frame();
      await frame();
      const present = performance.now() - start;
      longTasks += tasks.takeRecords().length;
      tasks.disconnect();
      if (!correct()) throw Error("Stale result.");
      // Includes the command queue and purchase validation, before any cart rendering.
      const purchase = name === "quickAdd" || name === "addFromPreview";
      if (purchase && trackPurchase && (calls.render !== 1 || !(firstRender >= start && firstRender <= start + ready))) {
        throw Error("Expected a single purchase render before cart readiness.");
      }
      if (name && measured) rows.push({
        name, ready: +ready.toFixed(1), present: +present.toFixed(1),
        ...(purchase && trackPurchase && { beforeRender: +(firstRender - start).toFixed(1) }),
        shell: rail !== q(".wizard-rail"), firstReplaced: !!first && !first.isConnected,
        rows: all(browsing(mode) || purchasing(mode) ? "[data-equipment-item]" : ".option-row").length,
        ...((browsing(mode) || purchasing(mode)) && { results: total() }),
        ...(burst && {
          lastReady: +(start + ready - burst.lastInput).toFixed(1),
          lastPresent: +(start + present - burst.lastInput).toFixed(1),
          renders: calls.render,
        }),
        longTasks, ...(globalThis.__wfProfileCalls && { calls: { ...calls } }),
      });
    };
    try {
      for (let i = -warmups; i < samples; i++) {
        await actions(sample(i >= 0), i >= 0 ? rows : null);
      }
      return rows;
    } finally {
      tasks.disconnect();
      restore?.();
    }
  }

  // Measure the whole row (including quick-add), clipped by the viewport and every scroll container.
  function fullyVisible(node) {
    if (!node?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const box = node.getBoundingClientRect();
    if (!box.width || !box.height || box.left < 0 || box.top < 0 ||
        box.right > globalThis.innerWidth || box.bottom > globalThis.innerHeight) return false;
    for (let parent = node.parentElement; parent; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      const bounds = parent.getBoundingClientRect();
      const left = bounds.left + parent.clientLeft;
      const top = bounds.top + parent.clientTop;
      if (style.overflowY !== "visible" && (box.top < top - 1 || box.bottom > top + parent.clientHeight + 1)) return false;
      if (style.overflowX !== "visible" && (box.left < left - 1 || box.right > left + parent.clientWidth + 1)) return false;
    }
    return true;
  }

  function compactLayout() {
    const rows = all(".equipment-result-row");
    if (!rows.length || !q(".equipment-cart-line")) throw Error("Missing populated catalogue.");
    const review = q('[data-wayfinder-action="review-equipment-purchases"]');
    return {
      width: Math.round(app.element.getBoundingClientRect().width),
      mounted: rows.length, fullyVisible: rows.filter(fullyVisible).length,
      budgetVisible: fullyVisible(q(".equipment-purse-figures")),
      reviewVisible: fullyVisible(review), reviewEnabled: !!review && !review.disabled,
    };
  }

  function gearBrowseActions(mode) {
    const available = () => q('[data-filter-key="availability"][data-value="available"]');
    const weapon = () => q('[data-filter-key="type"][data-value="weapon"]');
    const chipCount = (chip) => Number(chip?.querySelector(".equipment-filter-count")?.textContent);
    const full = total();
    const weapons = chipCount(weapon());
    const first = q("[data-equipment-item]")?.dataset.sourceUuid;
    let matches;

    // With availability on, its contextual count includes the current type and text filters.
    function ready(type, query) {
      if (available()?.getAttribute("aria-pressed") !== "true" || weapon()?.getAttribute("aria-pressed") !== String(type) ||
          gearHost()?.dataset.wayfinderRenderedQuery !== query || chipCount(available()) !== total()) return false;
      const items = all("[data-equipment-item]");
      if (!items.length) return false;
      if (type) return total() === weapons && items.every((item) => item.dataset.filterType === "weapon");
      // The publication slug can match every entry. The first item must still be re-ranked.
      if (query === "D") return total() > weapons && total() <= full &&
        items[0].querySelector(".equipment-result-name")?.textContent === "Dagger";
      if (query) return total() > 0 && total() < full && (matches == null || matches === total()) &&
        items[0].querySelector(".equipment-result-name")?.textContent === "Dagger";
      return total() === full && items[0].dataset.sourceUuid === first;
    }
    if (!first || !(weapons > 0 && weapons < full) || !ready(false, "")) throw Error("Unexpected gear filters.");
    if (mode === "gearTyping") return gearTypingActions((query) => ready(false, query));
    return async (sample) => {
      for (const on of [true, false]) {
        await sample(on ? "weaponOn" : "weaponOff", () => weapon().click(), () => ready(on, ""));
      }
      const node = q("[data-wayfinder-equipment-search]");
      for (const query of ["Dagger", ""]) {
        await sample(query ? "search" : "clear", () => input(node, query), () => ready(false, query));
        if (document.activeElement !== node || node.value !== query) throw Error("Lost gear search focus or text.");
        if (query) matches ??= total();
      }
    };
  }

  function gearTypingActions(ready) {
    const node = q("[data-wayfinder-equipment-search]");
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const results = () => all("[data-equipment-item]").map((item) => item.dataset.sourceUuid).join("|");
    let expected;
    const correct = () => ready("Dagger") && (!expected || results() === expected);
    function checkInput(query) {
      if (document.activeElement !== node || node.value !== query ||
          node.selectionStart !== query.length || node.selectionEnd !== query.length) throw Error("Lost gear input or caret.");
    }
    node.focus();
    return async (sample) => {
      checkInput("");
      let lostFocus = false;
      const onBlur = () => { lostFocus = true; };
      const burst = {};
      let settled = false;
      let stale = false;
      const observer = new MutationObserver(() => {
        const current = gearHost()?.dataset.wayfinderRenderedQuery;
        if (current !== burst.prior && current !== "Dagger") stale = true;
        if (settled && !correct()) stale = true;
        if (!settled && correct()) settled = true;
      });
      node.addEventListener("blur", onBlur);
      try {
        await sample("burst", async () => {
          for (const prefix of ["D", "Da", "Dag", "Dagg", "Dagge"]) {
            input(node, prefix);
            await wait(8);
          }
          burst.prior = gearHost().dataset.wayfinderRenderedQuery;
          observer.observe(gearHost(), { attributes: true, childList: true, subtree: true });
          burst.lastInput = performance.now();
          input(node, "Dagger");
        }, correct, burst);
        expected ??= results();
        checkInput("Dagger");
        // Keep delayed commits under observation outside the measured response interval.
        await wait(350);
        if (!correct() || stale || lostFocus) throw Error("Unstable gear search.");
        checkInput("Dagger");
      } finally {
        observer.disconnect();
        node.removeEventListener("blur", onBlur);
      }
      await sample(null, () => input(node, "Dagge"), () => gearHost()?.dataset.wayfinderRenderedQuery === "Dagge" && dagger());
      checkInput("Dagge");
      await sample("edit", () => input(node, "Dagger"), correct);
      checkInput("Dagger");
      await sample("clear", () => input(node, ""), () => ready(""));
      checkInput("");
      await sample("firstKey", () => input(node, "D"), () => ready("D"));
      checkInput("D");
      await sample(null, () => input(node, ""), () => ready(""));
      checkInput("");
    };
  }

  // The level-five lump-sum fixture starts with 270 gp and each Dagger costs 2 sp.
  // Check the displayed money as well as the field value, which changes before the edit commits.
  function cartReady(quantity) {
    const [spent, left] = all(".equipment-purse-figures strong");
    const price = quantity ? `${2 * quantity} sp` : "0 gp";
    if (spent?.textContent !== price || left?.textContent !== (quantity ? `269 gp ${10 - 2 * quantity} sp` : "270 gp") ||
        q('[data-wayfinder-action="review-equipment-purchases"]')?.disabled !== !quantity ||
        q('[data-wayfinder-action="retain-all-equipment"]')?.disabled !== !!quantity) return false;
    const lines = all(".equipment-cart-line");
    if (!quantity) return !lines.length && !!q(".equipment-cart-empty");
    return lines.length === 1 && !lines[0].classList.contains("is-blocked") &&
      q(".equipment-cart-copy strong")?.textContent === "Dagger" && q(".equipment-cart-price")?.textContent === price &&
      q("[data-wayfinder-equipment-quantity]")?.valueAsNumber === quantity &&
      q('[data-wayfinder-action="remove-equipment-line"]')?.disabled === false;
  }

  // In the paced case a real draft write separates actions. Keep that wait outside the timers.
  async function waitForSavedCart(count) {
    const deadline = performance.now() + 5000;
    while (app.actor.getFlag("wayfinder-pf2e", "draft")?.acquisition?.lines?.length !== count) {
      if (performance.now() >= deadline) throw Error("Cart was not saved.");
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }

  function purchaseActions(mode) {
    const uuid = dagger()?.dataset.sourceUuid;
    const quick = () => q(`[data-equipment-quick-add][data-source-uuid="${uuid}"]`);
    const remove = () => q('[data-wayfinder-action="remove-equipment-line"]').click();
    if (!uuid || quick()?.dataset.equipmentQuickAdd !== "20" || quick().disabled || !cartReady(0)) {
      throw Error("Unexpected Dagger or starting budget.");
    }
    if (mode === "gearCart") {
      const change = (delta) => q(`[data-wayfinder-action="change-equipment-quantity"][data-delta="${delta}"]`).click();
      return async (sample) => {
        await sample(null, () => quick().click(), () => cartReady(1));
        await sample("increment", () => change(1), () => cartReady(2));
        await sample("decrement", () => change(-1), () => cartReady(1));
        await sample("typeQuantity", () => {
          const field = q("[data-wayfinder-equipment-quantity]");
          input(field, "3");
          field.dispatchEvent(new Event("change", { bubbles: true }));
        }, () => cartReady(3));
        await sample("remove", remove, () => cartReady(0));
      };
    }

    const buy = () => q('.equipment-detail [data-wayfinder-action="add-equipment-item"][data-funding="currency"]');
    const preview = (name, price) => {
      const start = all("[data-equipment-item]").find((el) => el.querySelector(".equipment-result-name")?.textContent === name);
      if (start?.dataset.filterType !== "weapon" || start.querySelector(".equipment-result-price")?.textContent !== price) {
        throw Error("Unexpected preview weapon or price.");
      }
      const { sourceUuid } = start.dataset;
      const row = () => q(`[data-equipment-item][data-source-uuid="${sourceUuid}"]`);
      return {
        click: () => row().click(),
        ready: () => q(".equipment-detail")?.dataset.equipmentPreview === sourceUuid &&
          q(".equipment-detail h4")?.textContent === name && q(".equipment-detail-price")?.textContent === price &&
          !!q(".equipment-detail-description")?.textContent.trim() && buy()?.dataset.sourceUuid === sourceUuid &&
          !buy().disabled && row()?.getAttribute("aria-pressed") === "true",
      };
    };
    const other = preview("Dart", "1 cp");
    const target = preview("Dagger", "2 sp");
    return async (sample) => {
      await sample("previewOther", other.click, other.ready);
      await sample("previewDagger", target.click, target.ready);
      await sample("addFromPreview", () => buy().click(), () => cartReady(1) && target.ready());
      if (mode === "gearPreviewSaved") await waitForSavedCart(1);
      await sample("removeWithPreview", remove, () => cartReady(0) && target.ready());
      if (mode === "gearPreviewSaved") await waitForSavedCart(0);
    };
  }

  function buildActions(mode, gearTotal) {
    if (browsing(mode)) return gearBrowseActions(mode);
    if (purchasing(mode)) return purchaseActions(mode);
    if (mode === "navigate") {
      const steps = all(".step-link").map((node) => node.dataset.stepId);
      const previous = steps[steps.indexOf(spellStep) - 1];
      const full = count();
      if (!previous || !onStep(spellStep)) throw Error("Missing previous wizard step.");
      return async (sample) => {
        await sample("previous", () => q('[data-wayfinder-action="previous-step"]').click(), () => onStep(previous));
        await sample("next", () => q('[data-wayfinder-action="next-step"]').click(), () =>
          onStep(spellStep) && count() === full && q(".option-row"));
      };
    }
    if (mode === "ancestry") {
      const human = () => all(".option-row").find((row) => row.querySelector(".option-name")?.textContent.trim() === "Human");
      const ancestry = () => q(`.step-link[data-step-id="${ancestryStep}"]`);
      const clear = () => q('[data-wayfinder-action="clear-option"]');
      return async (sample) => {
        const filtered = () => list()?.dataset.wayfinderRenderedQuery === "Human" && human();
        if (!filtered()) await sample(null, () => input(q("[data-wayfinder-search]"), "Human"), filtered);
        await sample("chooseHuman", () => human().querySelector(".option-select").click(), () =>
          ancestry()?.classList.contains("complete") && onStep(all(".step-link")[1]?.dataset.stepId));
        await sample("returnToAncestry", () => ancestry().click(), () =>
          onStep(ancestryStep) && clear() && q(".preview-pane h4")?.textContent.trim() === "Human");
        await sample("clearHuman", () => clear().click(), () =>
          onStep(ancestryStep) && count() > 0 && !clear() && !ancestry().classList.contains("complete"));
      };
    }
    if (mode === "spell") {
      const menu = () => q('[data-wayfinder-filter-menu][data-filter-kind="source"] .picker-filter-trigger');
      const preview = () => q(".preview-pane h4")?.textContent.trim();
      const full = count();
      return async (sample) => {
        const row = all(".option-main")[preview() === "Briny Bolt" ? 0 : 1];
        const title = row.querySelector(".option-name").textContent.trim();
        if (preview() === title) throw Error("Preview already selected.");
        await sample("preview", () => row.click(), () => preview() === title && !q(".preview-pane[aria-busy=true]"));
        for (const open of [true, false]) {
          await sample(open ? "openMenu" : "closeMenu", () => menu().click(), () => menu()?.getAttribute("aria-expanded") === String(open));
        }
        const node = q("[data-wayfinder-search]");
        for (const [name, query, expected, first] of [["search", "briny bolt", 1, "Briny Bolt"], ["clear", "", full, "Breathe Fire"]]) {
          await sample(name, () => input(node, query), () => list()?.dataset.wayfinderRenderedQuery === query &&
            count() === expected && q(".option-name")?.textContent === first);
          if (document.activeElement !== node) throw Error("Lost search focus.");
        }
      };
    }
    if (mode === "spellClick") {
      const selected = () => q(".spell-selected-item");
      return async (sample) => {
        const add = q(".option-row .option-select");
        await sample("spellAdd", () => add.click(), () => selected()?.dataset.value === add.dataset.value);
        await sample("spellRemove", () => selected().click(), () => !selected());
      };
    }
    if (mode === "gear") {
      const facet = () => q('[data-filter-key="availability"]');
      const restricted = total();
      return async (sample) => {
        for (const on of [false, true]) {
          await sample(on ? "facetOn" : "facetOff", () => facet().click(), () =>
            facet()?.getAttribute("aria-pressed") === String(on) && q("[data-equipment-item]") &&
            (on ? total() === restricted : total() > restricted));
        }
      };
    }
    if (mode === "buy" || mode === "compact") {
      const uuid = dagger().dataset.sourceUuid;
      const remove = () => q('[data-wayfinder-action="remove-equipment-line"]');
      const buy = () => q('.equipment-detail [data-wayfinder-action="add-equipment-item"][data-funding="currency"]');
      const quick = () => q(`[data-equipment-quick-add][data-source-uuid="${uuid}"]`);
      const useQuick = !!quick();
      return async (sample, rows) => {
        if (!useQuick && buy()?.dataset.sourceUuid !== uuid) {
          await sample("inspect", () => dagger().click(), () => buy()?.dataset.sourceUuid === uuid);
        }
        await sample(useQuick ? "quickAdd" : "add", () => (useQuick ? quick() : buy()).click(),
          () => remove() && q("[data-wayfinder-equipment-quantity]") && q(".equipment-cart-copy strong")?.textContent === "Dagger");
        if (mode === "compact") {
          await sample("showAll", () => input(q("[data-wayfinder-equipment-search]"), ""), () =>
            gearHost()?.dataset.wayfinderRenderedQuery === "" && total() === gearTotal && remove() && q("[data-equipment-item]"));
          rows.at(-1).layout = compactLayout();
        } else {
          await sample("remove", () => remove().click(), () => !remove() && dagger());
        }
      };
    }
    if (mode !== "level") throw Error("Unknown action.");
    const target = () => Number(q(".level-badge.target strong")?.textContent);
    return async (sample, rows) => {
      const start = performance.now();
      const jump = q("[data-wayfinder-target-level]");
      if (target() !== 1) throw Error("Expected level one.");
      for (let to = jump ? 5 : 2; to <= 5; to++) {
        await sample("raise", () => {
          if (!jump) return q('[data-wayfinder-action="target-up"]').click();
          jump.value = String(to);
          jump.dispatchEvent(new Event("change", { bubbles: true }));
        }, () => target() === to);
      }
      rows?.push({ name: "oneToFive", present: +(performance.now() - start).toFixed(1) });
      for (let to = 4; to >= 1; to--) {
        await sample(null, () => q('[data-wayfinder-action="target-down"]').click(), () => target() === to);
      }
    };
  }

  return { preflight, create, open, measure, cleanup };
})();
