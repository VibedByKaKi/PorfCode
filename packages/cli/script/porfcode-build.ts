#!/usr/bin/env bun
// PorfCode: bundle the CLI as separate ESM modules (not one minified file) so Porffor can compile it.
// Node built-ins that Porffor does not implement are aliased to the stubs in porfcode/shims.
import { createHash } from "node:crypto"
import path from "node:path"
import { build } from "vite"
import { mainConfig } from "../vite.node.config"
import { nodeTarget } from "../src/node/target"
import pkg from "../package.json"
import { bundledModelsSnapshot, compiledModelsSnapshotModule } from "../../core/script/models-snapshot"

const shims = path.resolve(import.meta.dirname, "../../../porfcode/shims")
const outdir = path.resolve(import.meta.dirname, "../dist-porfcode")
const stubbed = (process.env.PORFCODE_STUB_MODULES ?? "dgram sea sqlite punycode").split(" ")

// Porffor names each C unit after its module's absolute path, and file names top out at 255 bytes. Node's package
// layout makes some paths longer than that, so the output uses flat names: a hash of the path, then the base name.
const shortName = (chunk: { name: string; facadeModuleId?: string | null }) =>
  `${createHash("sha1").update(chunk.facadeModuleId ?? chunk.name).digest("hex").slice(0, 8)}-${path.basename(chunk.name).slice(0, 60)}.mjs`

const config = mainConfig({
  version: `${pkg.version}-porfcode`,
  channel: "porfcode",
  modelsSnapshot: compiledModelsSnapshotModule(await bundledModelsSnapshot()),
  assetHash: "porfcode",
  target: nodeTarget("linux", "x64"),
})

// `export * as Foo from "./foo"` inside foo.ts itself makes Rollup's preserveModules emit `export { Foo }` with no
// declaration. Record those modules, then add a self-import to their output.
const selfNamespaces = new Map<string, string>()
const selfNamespace = {
  name: "porfcode:self-namespace",
  enforce: "pre" as const,
  transform(code: string, id: string) {
    const base = path.basename(id).replace(/\.[cm]?[jt]sx?$/, "")
    const match = new RegExp(`^export \\* as (\\w+) from ["']\\./${base}(\\.[a-z]+)?["']\\s*$`, "m").exec(code)
    if (match) selfNamespaces.set(id, match[1]!)
    return undefined
  },
  generateBundle(_: unknown, bundle: Record<string, { type: string; facadeModuleId?: string | null; code?: string; fileName: string }>) {
    for (const chunk of Object.values(bundle)) {
      const name = chunk.type === "chunk" && chunk.facadeModuleId ? selfNamespaces.get(chunk.facadeModuleId) : undefined
      if (!name || !chunk.code) continue
      // Rollup may export the namespace under another local name, as in `export { global as Global }`. A local named
      // `global` would shadow the global object, so that one is renamed.
      const local = new RegExp(`\\b(\\w+) as ${name}\\b`).exec(chunk.code)?.[1] ?? name
      const safe = local === "global" ? `__porfcode_ns_${name}` : local
      if (safe !== local) chunk.code = chunk.code.replace(new RegExp(`\\b${local} as ${name}\\b`), `${safe} as ${name}`)
      chunk.code = `import * as ${safe} from "./${path.basename(chunk.fileName)}";\n${chunk.code}`
    }
  },
}

// Porffor segfaults while rendering C once its output passes roughly 107 MB. The Effect CLI framework alone is 104 MB,
// so only a few command handlers fit. Every other handler resolves to src/porfcode-disabled.ts, which fails when run.
const enabled = (process.env.PORFCODE_ENABLED_COMMANDS ?? "models run auth/account auth/form auth/shared auth/list auth/login auth/logout auth/switch auth/export auth/import").split(" ")
const handlers = new Bun.Glob("**/*.ts").scanSync(path.resolve(import.meta.dirname, "../src/commands/handlers"))
const disabled = [...handlers].map((file) => file.replace(/\.ts$/, "")).filter((name) => !name.endsWith(".test") && !enabled.includes(name))
const disabledHandlers = {
  name: "porfcode:disabled-handlers",
  enforce: "pre" as const,
  resolveId(source: string) {
    const match = /\/commands\/handlers\/(.+)$/.exec(source)
    if (match && disabled.includes(match[1]!)) return path.resolve(import.meta.dirname, "../src/porfcode-disabled.ts")
  },
}

const alias = stubbed.map((name) => ({ find: new RegExp(`^(node:)?${name}$`), replacement: path.join(shims, `${name}.mjs`) }))
const resolve = config.resolve as { alias: unknown[] }
config.resolve = { ...resolve, alias: [...alias, ...resolve.alias] } as typeof config.resolve
// upstream's simulation-graph check insists on modules that only the disabled commands reach
const plugins = (config.plugins ?? []).flat().filter((plugin) => !plugin || (plugin as { name?: string }).name !== "opencode:simulation-graph")
config.plugins = [disabledHandlers, selfNamespace, ...plugins]
config.build = {
  ...config.build,
  outDir: outdir,
  emptyOutDir: true,
  minify: false,
  target: "esnext",
  rollupOptions: {
    output: { format: "esm", preserveModules: true, entryFileNames: shortName, chunkFileNames: shortName },
  },
}
const result = await build(config)
const outputs = (Array.isArray(result) ? result : [result]).flatMap((item) => ("output" in item ? item.output : []))
const entry = outputs.find((item) => item.type === "chunk" && item.isEntry)
if (!entry) throw new Error("no entry chunk in the build output")
await Bun.write(path.join(outdir, "ENTRY"), entry.fileName)
console.log(`built ${outdir}`)
