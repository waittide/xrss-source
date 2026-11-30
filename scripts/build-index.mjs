#!/usr/bin/env node
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const GROUPS = ["programming", "community", "news", "general"];
const REPO_RAW_BASE = "https://raw.githubusercontent.com/waittide/xrss-source/main";

function evaluatePluginManifest(code, relPath) {
  const transformed = code
    .replace(/^\uFEFF/, "")
    .replace(/\bexport\s+default\s+/g, "globalThis.__PLUGIN_EXPORT__ = ");

  const sandbox = {
    __PLUGIN_EXPORT__: null,
    definePlugin: (def) => def,
    URL,
    URLSearchParams,
    encodeURIComponent,
    decodeURIComponent,
    parseInt,
    parseFloat,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Math,
    Date,
    RegExp,
    JSON,
    Map,
    Set,
    Promise,
    Error,
  };
  sandbox.globalThis = sandbox;

  vm.runInNewContext(transformed, sandbox, {
    filename: relPath,
    timeout: 1500,
  });

  const def = sandbox.__PLUGIN_EXPORT__;
  if (!def || typeof def !== "object") {
    throw new Error(`${relPath}: missing export default definePlugin({ ... })`);
  }
  return def;
}

const plugins = [];

for (const group of GROUPS) {
  const dir = join(ROOT, group);
  if (!existsSync(dir)) continue;
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".js") || f.endsWith(".mjs"))
    .sort((a, b) => a.localeCompare(b));

  for (const file of files) {
    const absPath = join(dir, file);
    const relPath = relative(ROOT, absPath).split("\\").join("/");
    const rawBytes = readFileSync(absPath);
    const code = rawBytes.toString("utf8");
    const sha256 = createHash("sha256").update(rawBytes).digest("hex");
    const def = evaluatePluginManifest(code, relPath);

    const routes = Array.isArray(def.routes)
      ? def.routes.map((r) => ({
          path: String(r.path || ""),
          name: String(r.name || r.path || ""),
          ...(r.example ? { example: String(r.example) } : {}),
        }))
      : [];

    if (!def.id || !routes.length) {
      throw new Error(`${relPath}: id and non-empty routes are required`);
    }

    plugins.push({
      id: String(def.id).trim(),
      name: String(def.name || def.id).trim(),
      version: String(def.version || "1.0.0").trim(),
      group: String(def.group || group).trim(),
      baseUrl: String(def.baseUrl || "").trim(),
      ...(def.description ? { description: String(def.description).trim() } : {}),
      path: relPath,
      downloadUrl: `${REPO_RAW_BASE}/${relPath}`,
      sha256,
      routes,
    });
  }
}

const indexPayload = {
  name: "XRSS Official Sources",
  repoUrl: REPO_RAW_BASE,
  plugins,
};

const outPath = join(ROOT, "index.min.json");
writeFileSync(outPath, `${JSON.stringify(indexPayload)}\n`, "utf8");
console.log(`Generated ${relative(ROOT, outPath)} with ${plugins.length} plugins.`);
