#!/usr/bin/env node
/* global Handlebars, window */
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";
import { loginToFoundryWorld, resolveFoundryChromePath } from "../foundry-smoke/browser-session.mjs";
import { smokeCases } from "../foundry-smoke/class-cases.mjs";
import { percentile } from "./profile-results.mjs";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
const moduleId = "wayfinder-pf2e";
const folder = `modules/${moduleId}/`;
const mime = { ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const modes = [
  "boot", "spell", "spellClick", "gear", "gearBrowse", "gearTyping", "gearCart", "gearPreview", "gearPreviewSaved",
  "buy", "level", "navigate", "ancestry", "compact",
];
const usage = `Usage: node tools/foundry-interaction/run-responsiveness-profile.mjs
  --mode <${modes.join("|")}>  Default spell.
  --module-root <path>  Candidate checkout or package, defaults to this checkout.
  --samples <n>         Measured iterations (default 30, max 100). Boot and compact run once.
  --width <px>          App width (default 1240, compact 760, range 760–1400).
  --instrument-dev      Count work per action in unbundled scripts only.
  --out <dir>           New responsiveness.json in this directory.
Requires FOUNDRY_INTERACTION_ALLOW_DESTRUCTIVE=true, exact FOUNDRY_INTERACTION_WORLD_ID,
and FOUNDRY_USER (test GM). Optional FOUNDRY_URL, FOUNDRY_PASSWORD, FOUNDRY_CHROME_PATH.
Use an English PF2E test world with Wayfinder active. Equipment modes require
owner-attested higher-level starts and lump-sum funding. Only the run's actor is deleted.`;

export function profileOptions(args, env) {
  const string = { type: "string" };
  const { values } = parseArgs({
    args, options: {
      "module-root": string, mode: string, samples: string, width: string, out: string,
      "instrument-dev": { type: "boolean", default: false },
    },
  });
  const mode = values.mode ?? "spell";
  const once = mode === "boot" || mode === "compact";
  const samples = Number(values.samples ?? (once ? 1 : 30));
  const width = Number(values.width ?? (mode === "compact" ? 760 : 1240));
  if (!modes.includes(mode)) throw Error("Unknown mode.");
  if (!Number.isInteger(samples) || samples < 1 || samples > (once ? 1 : 100)) throw Error("Invalid sample count.");
  if (!Number.isInteger(width) || width < 760 || width > 1400) throw Error("Invalid width.");
  const world = env.FOUNDRY_INTERACTION_WORLD_ID?.trim();
  if (env.FOUNDRY_INTERACTION_ALLOW_DESTRUCTIVE !== "true" || !world || !env.FOUNDRY_USER?.trim()) {
    throw Error("Missing world, cleanup opt-in or test GM.");
  }
  return {
    mode, samples, width, world, instrumentDev: values["instrument-dev"],
    root: path.resolve(values["module-root"] ?? repoRoot),
    out: path.resolve(values.out ?? `.wayfinder-interaction/${mode}-${Date.now()}`),
  };
}

export function summarize(samples) {
  return Object.fromEntries([...new Set(samples.map((s) => s.name))].map((name) => {
    const group = samples.filter((s) => s.name === name);
    const quantile = (key, p) => percentile(group.map((s) => s[key]), p);
    return [name, {
      n: group.length,
      ready50: quantile("ready", 0.5), ready95: quantile("ready", 0.95),
      frame50: quantile("present", 0.5), frame95: quantile("present", 0.95),
      ...(group[0].beforeRender != null && {
        beforeRender50: quantile("beforeRender", 0.5), beforeRender95: quantile("beforeRender", 0.95),
      }),
      shells: group.filter((s) => s.shell).length, mounted: quantile("rows", 1),
      ...(group[0].longTasks != null && { longTasks: group.reduce((sum, s) => sum + s.longTasks, 0) }),
      ...(group[0].lastPresent != null && {
        lastReady50: quantile("lastReady", 0.5), lastReady95: quantile("lastReady", 0.95),
        lastFrame50: quantile("lastPresent", 0.5), lastFrame95: quantile("lastPresent", 0.95),
        renders: group.reduce((sum, s) => sum + s.renders, 0),
      }),
      ...(group[0].calls && { calls50: Object.fromEntries(Object.keys(group[0].calls).map((key) =>
        [key, percentile(group.map((s) => s.calls[key]), 0.5)])) }),
      ...(group[0].layout && { layout: group[0].layout }),
    }];
  }));
}

// Only intercept individual tsc outputs. A bundled entry point cannot measure these calls.
const probes = {
  "scripts/wayfinder/application/wayfinder-plan-builder-service.js": "buildWayfinderAppPlan",
  "scripts/build-state.js": "getEffectiveBuildState",
  "scripts/build-state/singleton-resolution.js": "toPlainDocument",
};

export async function instrumentScripts(root) {
  const scripts = new Map();
  for (const [name, fn] of Object.entries(probes)) {
    const source = await readFile(path.join(root, name), "utf8");
    const signature = new RegExp(`^(?:export )?(?:async )?function ${fn}\\([^\\n]*?\\) \\{`, "gm");
    if (source.match(signature)?.length !== 1) throw Error("Expected unbundled development scripts.");
    scripts.set(name, Buffer.from(source.replace(signature, `$& globalThis.__wfProfileCalls.${fn}++;`)));
  }
  return scripts;
}

async function installCandidate(page, root, origin, files, errors, scripts) {
  const templates = {};
  const dir = path.join(root, "templates");
  for (const name of await readdir(dir, { recursive: true })) {
    if (name.endsWith(".hbs")) templates[folder + "templates/" + name.replaceAll("\\", "/")] = await readFile(path.join(dir, name), "utf8");
  }
  if (!templates[folder + "templates/wayfinder-app.hbs"]) throw Error("Missing app template.");

  // Foundry 14 requests templates through its socket, bypassing HTTP route overrides.
  await page.addInitScript(({ templates, origin, counters }) => {
    if (window !== window.top || window.location.origin !== origin) return;
    if (counters.length) window.__wfProfileCalls = Object.fromEntries(counters.map((name) => [name, 0]));
    performance.setResourceTimingBufferSize(8000);
    window.addEventListener("DOMContentLoaded", () => {
      if (!window.Handlebars) return;
      for (const [name, source] of Object.entries(templates)) {
        Handlebars.registerPartial(name, Handlebars.compile(source, { preventIndent: true }));
      }
      window.__wfProfileTemplates = Object.keys(templates).length;
    }, { once: true, capture: true });
  }, { templates, origin, counters: scripts.size ? Object.values(probes) : [] });

  await page.route(`**/${folder}**`, async (route) => {
    try {
      const url = new URL(route.request().url());
      const name = decodeURIComponent(url.pathname.split("/" + folder)[1]);
      const file = path.resolve(root, name);
      if (url.origin !== origin || !file.startsWith(root + path.sep) || name.includes("..") ||
          !/^(scripts|styles|lang|assets)\/[\w./-]+$/u.test(name)) {
        throw Error("Unexpected route.");
      }
      const body = scripts.get(name) ?? await readFile(file);
      files.set(name, body);
      await route.fulfill({ body, contentType: mime[path.extname(file)] ?? "application/octet-stream", headers: { "cache-control": "no-store" } });
    } catch {
      errors.push("asset route");
      await route.abort("failed");
    }
  });
  return Object.keys(templates).length;
}

async function evaluate(page, callback, args, timeout = 30000) {
  let timer;
  try {
    return await Promise.race([
      page.evaluate(callback, args),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Error("Timed out.")), timeout); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function run({ mode, samples, width, world, root, out, instrumentDev }) {
  const manifest = JSON.parse(await readFile(path.join(root, "module.json"), "utf8"));
  if (manifest.id !== moduleId) throw Error("Wrong module.");
  const foundryUrl = process.env.FOUNDRY_URL || "http://localhost:30000";
  const files = new Map();
  const errors = [];
  const guard = { world, moduleId, marker: "WF Speed " + randomUUID(), mode, instrumentDev };
  const report = { mode, width, n: samples, version: manifest.version, instrumentDev, errors };
  await mkdir(out, { recursive: true });
  const destination = path.join(out, "responsiveness.json");
  if (existsSync(destination)) throw Error("Output already exists.");
  const browser = await chromium.launch({ executablePath: resolveFoundryChromePath(), headless: true });
  let stage = "browser setup";
  try {
    report.engine = browser.version();
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(15000);
    page.on("pageerror", () => errors.push("page error"));
    stage = "development script instrumentation";
    const overrides = instrumentDev ? await instrumentScripts(root) : new Map();
    stage = "candidate routing";
    const templateCount = await installCandidate(page, root, new URL(foundryUrl).origin, files, errors, overrides);
    stage = "Foundry login";
    await loginToFoundryWorld(page, { foundryUrl, user: process.env.FOUNDRY_USER, password: process.env.FOUNDRY_PASSWORD ?? "" });
    await page.waitForTimeout(450);
    stage = "runtime and candidate preflight";
    await page.addScriptTag({ path: fileURLToPath(new URL("./browser-responsiveness-profile.js", import.meta.url)) });
    report.pre = await evaluate(page, (args) => globalThis.__wfProfile.preflight(args), guard);
    const scripts = [...files].filter(([name]) => name.startsWith("scripts/"));
    report.pre.bytes = scripts.reduce((sum, [, body]) => sum + body.length, 0);
    const digest = createHash("sha256");
    for (const key of [...files.keys()].filter((name) => name.startsWith("scripts/")).sort()) {
      digest.update(key).update("\0").update(files.get(key));
    }
    report.pre.startupScriptsSha256 = digest.digest("hex");
    if (errors.length || !files.has("scripts/wayfinder.js") || report.pre.templates !== templateCount ||
        [...overrides.keys()].some((key) => !files.has(key))) {
      throw Error("Incomplete candidate.");
    }

    if (mode !== "boot") {
      const smokeCase = smokeCases.find((c) => c.id === "wizard-l1-l5-apply-rerun");
      if (!smokeCase) throw Error("Missing wizard fixture.");
      for (const name of ["skill-selection-policy.js", "browser-suite.js"]) {
        await page.addScriptTag({ path: path.join(repoRoot, "tools/foundry-smoke", name) });
      }
      if (errors.length) throw Error("Failed to load fixture helpers.");
      stage = "fixture creation";
      guard.actorId = await evaluate(page, (args) => globalThis.__wfProfile.create(args), guard);
      try {
        stage = "fixture setup";
        report.fixture = await evaluate(page, (args) => globalThis.__wfProfile.open(args), { ...guard, width, smokeCase }, 90000);
        await page.waitForTimeout(380);
        stage = "measurement";
        const options = { mode, samples, gearTotal: report.fixture.gearTotal };
        const values = await evaluate(page, (args) => globalThis.__wfProfile.measure(args), options, 30000 + 5000 * samples);
        report.live = { samples: values, summary: summarize(values) };
      } finally {
        const previous = stage;
        stage = "fixture cleanup";
        report.cleanup = await evaluate(page, (args) => globalThis.__wfProfile.cleanup(args), guard);
        if (!report.cleanup.absent || report.cleanup.actors !== report.pre.actors) errors.push("actor count mismatch");
        stage = previous;
      }
    }
  } catch {
    // Playwright failures can contain login fields, page content and local paths.
    errors.push(stage);
    if (stage === "fixture creation" || stage === "fixture cleanup") console.error("Check the disposable fixture", guard.marker);
  } finally {
    await browser.close();
    await writeFile(destination, JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  }
  if (errors.length) {
    console.error("Profile failed during", [...new Set(errors)].join(", "));
    process.exitCode = 1;
  } else {
    console.log(report.pre, report.live?.summary ?? {});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes("--help")) console.log(usage);
  else {
    try {
      await run(profileOptions(process.argv.slice(2), process.env));
    } catch {
      console.error("Check profile arguments, module, Chrome and output path.\n" + usage);
      process.exitCode = 1;
    }
  }
}
