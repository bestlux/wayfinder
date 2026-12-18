/* global Actor, document, game, MutationObserver, requestAnimationFrame */
/* global loadWayfinderModules, fixtureOwnershipFor, seedCreationDraft, completeDraft, buildPlan, executeCoreEquipmentCommand */
globalThis.__wfProfile = (() => {
  const spellStep = "spell-choice-wizard-spellbook-level-5";
  const gearStep = "starting-equipment-level-5";
  const equipment = (mode) => mode === "gear" || mode === "buy";
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  let app;
  const q = (selector) => app.element.querySelector(selector);
  const all = (selector) => [...app.element.querySelectorAll(selector)];
  const list = () => q("[data-wayfinder-option-list]");
  const count = () => Number(list()?.dataset.wayfinderResultCount);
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
    if (mode !== "level") {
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
    if (result.step !== (mode === "level" ? "ancestry-level-1" : spellStep) || !result.count) throw Error("Wrong starting pane.");
    if (equipment(mode)) {
      await observe(() => q(`[data-wayfinder-action="select-step"][data-step-id="${gearStep}"]`).click(),
        () => q("[data-wayfinder-equipment-search]") && q("[data-equipment-item]"));
      if (mode === "buy") await observe(() => input(q("[data-wayfinder-equipment-search]"), "Dagger"), dagger);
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
        action();
        check();
      });
    } finally {
      clearTimeout(timer);
      observer.disconnect();
    }
  }

  async function measure({ mode, samples }) {
    const rows = [];
    const actions = buildActions(mode);
    const warmups = mode === "level" ? 1 : 2;
    for (let i = -warmups; i < samples; i++) {
      await actions(async (name, action, correct) => {
        await frame();
        const rail = q(".wizard-rail");
        const first = q(".option-row");
        const start = performance.now();
        await observe(action, correct);
        const ready = performance.now() - start;
        await frame();
        await frame();
        const present = performance.now() - start;
        if (!correct()) throw Error("Stale result.");
        if (name && i >= 0) rows.push({
          name, ready: +ready.toFixed(1), present: +present.toFixed(1),
          shell: rail !== q(".wizard-rail"), rows: all(".option-row").length, firstReplaced: !!first && !first.isConnected,
        });
      }, i >= 0 ? rows : null);
    }
    return rows;
  }

  function buildActions(mode) {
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
      const total = () => Number(q("[data-equipment-stable-host]")?.dataset.totalResults);
      const restricted = total();
      return async (sample) => {
        for (const on of [false, true]) {
          await sample(on ? "facetOn" : "facetOff", () => facet().click(), () =>
            facet()?.getAttribute("aria-pressed") === String(on) && q("[data-equipment-item]") &&
            (on ? total() === restricted : total() > restricted));
        }
      };
    }
    if (mode === "buy") {
      const uuid = dagger().dataset.sourceUuid;
      const remove = () => q('[data-wayfinder-action="remove-equipment-line"]');
      const buy = () => q('.equipment-detail [data-wayfinder-action="add-equipment-item"][data-funding="currency"]');
      const quick = () => q(`[data-equipment-quick-add][data-source-uuid="${uuid}"]`);
      const useQuick = !!quick();
      return async (sample) => {
        if (!useQuick && buy()?.dataset.sourceUuid !== uuid) {
          await sample("inspect", () => dagger().click(), () => buy()?.dataset.sourceUuid === uuid);
        }
        await sample(useQuick ? "quickAdd" : "add", () => (useQuick ? quick() : buy()).click(),
          () => remove() && q("[data-wayfinder-equipment-quantity]") && q(".equipment-cart-copy strong")?.textContent === "Dagger");
        await sample("remove", () => remove().click(), () => !remove() && dagger());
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
