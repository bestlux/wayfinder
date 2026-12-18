import path from "node:path";
import { rolldown } from "rolldown";

const entry = "scripts/wayfinder.js";

/**
 * Keep the direct module imports used by the Foundry harnesses. Their small ESM
 * entry points and the startup script import the same runtime, even when Foundry
 * adds a query string to wayfinder.js. Only the startup pair loads during play.
 *
 * Resolve solely from the supplied bytes so evidence can replay the build from
 * Git blobs without consulting a checkout, npm dependencies or absolute paths.
 */
export async function bundleReleaseScripts(sources) {
  if (!sources.has(entry)) throw new Error(`Missing package entry ${entry}.`);
  const paths = [...sources.keys()].sort();
  const bundle = await rolldown({
    input: Object.fromEntries(paths.map((id) => [id.slice(0, -3), id])),
    preserveEntrySignatures: "strict",
    plugins: [
      {
        name: "wayfinder-scripts",
        resolveId(request, importer) {
          const id = importer ? path.posix.join(path.posix.dirname(importer), request) : request;
          if (!sources.has(id)) throw new Error(`Unknown script ${request} imported from ${importer}.`);
          return id;
        },
        load(id) {
          return sources.get(id).toString("utf8").replace(/\r?\n\/\/# sourceMappingURL=.*\r?\n?$/u, "\n");
        },
      },
    ],
  });
  try {
    const { output } = await bundle.generate({
      format: "esm",
      entryFileNames: "[name].js",
      chunkFileNames: "scripts/[name]-[hash].js",
      codeSplitting: { groups: [{ name: "runtime", test: (id) => id !== entry }] },
    });
    const chunks = output.filter((item) => item.type === "chunk" && !item.isEntry);
    if (chunks.length !== 1 || chunks[0].imports.length !== 0) {
      throw new Error("Expected one self-contained Wayfinder runtime.");
    }
    const files = new Map();
    for (const item of output) {
      if (
        item.type !== "chunk" ||
        item.dynamicImports.length ||
        item.imports.some((id) => id !== chunks[0].fileName) ||
        (item.fileName === entry && item.imports.length !== 1)
      ) {
        throw new Error(`Unexpected runtime dependency in ${item.fileName}.`);
      }
      files.set(item.fileName, Buffer.from(item.code));
    }
    if (files.size !== sources.size + 1 || paths.some((id) => !files.has(id))) {
      throw new Error("Bundling changed a public or diagnostic script path.");
    }
    return files;
  } finally {
    await bundle.close();
  }
}
