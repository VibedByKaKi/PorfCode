#!/usr/bin/env bun
// PorfCode: bundle the CLI as separate ESM modules (not one minified file) so Porffor can compile it.
// Node built-ins that Porffor does not implement are aliased to the stubs in porfcode/shims.
import path from "node:path"
import { build } from "vite"
import { mainConfig } from "../vite.node.config"
import { nodeTarget } from "../src/node/target"
import pkg from "../package.json"
import { bundledModelsSnapshot, compiledModelsSnapshotModule } from "../../core/script/models-snapshot"

const shims = path.resolve(import.meta.dirname, "../../../porfcode/shims")
const outdir = path.resolve(import.meta.dirname, "../dist-porfcode")
const stubbed = (process.env.PORFCODE_STUB_MODULES ?? "dgram sea sqlite punycode").split(" ")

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
      chunk.code = `import * as ${name} from "./${path.basename(chunk.fileName)}";\n${chunk.code}`
    }
  },
}

const alias = stubbed.map((name) => ({ find: new RegExp(`^(node:)?${name}$`), replacement: path.join(shims, `${name}.mjs`) }))
const resolve = config.resolve as { alias: unknown[] }
config.resolve = { ...resolve, alias: [...alias, ...resolve.alias] } as typeof config.resolve
config.plugins = [selfNamespace, ...(config.plugins ?? [])]
config.build = {
  ...config.build,
  outDir: outdir,
  emptyOutDir: true,
  minify: false,
  target: "esnext",
  rollupOptions: {
    output: { format: "esm", preserveModules: true, entryFileNames: "[name].mjs", chunkFileNames: "[name].mjs" },
  },
}
await build(config)
console.log(`built ${outdir}`)
