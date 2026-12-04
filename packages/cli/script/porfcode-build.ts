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
const outdir = path.resolve(process.env.PORFCODE_OUTDIR ?? path.resolve(import.meta.dirname, "../dist-porfcode"))
const stubbed = (process.env.PORFCODE_STUB_MODULES ?? "dgram sea punycode").split(" ")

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

// `upgrade` would replace this binary with the official build, and `uninstall` removes that official install. Their
// handlers resolve to src/porfcode-disabled.ts, which fails when run. PORFCODE_DISABLED_COMMANDS overrides the list.
const disabled = (process.env.PORFCODE_DISABLED_COMMANDS ?? "upgrade uninstall").split(" ")
const disabledHandlers = {
  name: "porfcode:disabled-handlers",
  enforce: "pre" as const,
  resolveId(source: string) {
    const match = /\/commands\/handlers\/(.+)$/.exec(source)
    if (match && disabled.includes(match[1]!)) return path.resolve(import.meta.dirname, "../src/porfcode-disabled.ts")
  },
}

// psychoscript (the script sandbox) builds a 2^(1 << 20) BigInt bound when it loads. Porffor's BigInt tops out near 65,000
// bits and throws a RangeError there, which killed the server at start-up. Use a bound Porffor can hold.
const bigintBound = {
  name: "porfcode:bigint-bound",
  enforce: "pre" as const,
  transform(code: string, id: string) {
    if (!/\/psychoscript\/.*\/limits\.[cm]?[jt]s$/.test(id.replaceAll("\\", "/"))) return undefined
    const out = code.replace("const MAX_BIGINT_BITS = 1 << 20;", "const MAX_BIGINT_BITS = 1 << 15;")
    if (out === code) throw new Error("psychoscript limits changed: update the BigInt bound rewrite in porfcode-build.ts")
    return out
  },
}

// undici's webidl asserts against the MessagePort global when it loads. Porffor has no MessagePort, so the bare
// identifier throws a ReferenceError and the server never starts. Give it a placeholder class.
const messagePort = {
  name: "porfcode:message-port",
  enforce: "pre" as const,
  transform(code: string, id: string) {
    if (!/\/undici\/lib\/web\/webidl\/index\.js$/.test(id.replaceAll("\\", "/"))) return undefined
    const out = code.replace("MakeTypeAssertion(MessagePort)", "MakeTypeAssertion(class MessagePort {})")
    if (out === code) throw new Error("undici webidl changed: update the MessagePort rewrite in porfcode-build.ts")
    return out
  },
}

// node:sqlite is the one shim written with Porffor.c blocks that assign JavaScript variables, which Rollup cannot see.
// It folds `let handle = 0; Porffor.c...; return handle` to a constant 0 and deletes the code that depends on it. So the
// shim bypasses Rollup: it is imported as an external module and copied into the output as it is.
const sqliteShim = "porfcode-sqlite.mjs"
const sqliteExternal = {
  name: "porfcode:sqlite-external",
  enforce: "pre" as const,
  resolveId(source: string) {
    // An absolute id: Rollup rewrites it relative to each chunk, and the CommonJS plugin can resolve it.
    if (/^(node:)?sqlite$/.test(source)) return { id: path.join(outdir, sqliteShim), external: true }
  },
}

// The image resizer resolves a .wasm file with createRequire when it loads, which throws without the package files, and
// Porffor has no WebAssembly to run it anyway. Give it a placeholder path: images are not resized, and nothing else breaks.
const photonWasm = {
  name: "porfcode:photon-wasm",
  enforce: "pre" as const,
  transform(code: string, id: string) {
    if (!/\/image\/photon-wasm\.node\.[jt]s$/.test(id.replaceAll("\\", "/"))) return undefined
    if (!code.includes("photon_rs_bg.wasm")) throw new Error("photon-wasm.node changed: update the rewrite in porfcode-build.ts")
    // Not an empty string: local-model discovery treats "" as "no local host" and turns itself off.
    return 'export default "porfcode-no-wasm"'
  },
}

// Bun's fetch has a `timeout` option that other runtimes do not know. Porffor's fetch hung with it, so pass the init
// through unchanged. Also let an error with an empty message report its name and cause instead of printing nothing.
const runtimeFixes = {
  name: "porfcode:runtime-fixes",
  enforce: "pre" as const,
  transform(code: string, id: string) {
    const file = id.replaceAll("\\", "/")
    if (/\/util\/src\/no-timeout-fetch\.[jt]s$/.test(file)) {
      const out = code.replace("fetch(request, { ...init, timeout: false } as BunFetchRequestInit)", "fetch(request, init)")
      if (out === code) throw new Error("no-timeout-fetch changed: update the rewrite in porfcode-build.ts")
      return out
    }
    if (/\/tui\/src\/attention-sounds\.node\.[jt]s$/.test(file)) {
      // require.resolve of the sound files runs when the terminal UI loads, and fails without the package files.
      const out = code.replace(": require.resolve(key)", ": key")
      if (out === code) throw new Error("attention-sounds.node changed: update the rewrite in porfcode-build.ts")
      return out
    }
    if (/\/core\/src\/models-dev\.[jt]s$/.test(file)) {
      // The bundled model catalog is gzipped. Porffor has no DecompressionStream, so use node:zlib.
      const from = `  const stream = new Blob([decodeBase64(input)]).stream().pipeThrough(new DecompressionStream("gzip"))
  return new Response(stream).json()`
      if (!code.includes(from)) throw new Error("models-dev gunzipJson changed: update the rewrite in porfcode-build.ts")
      return 'import { gunzipSync } from "node:zlib"\n' + code.replace(from, '  return JSON.parse(gunzipSync(decodeBase64(input)).toString("utf8"))')
    }
    if (/\/cli\/src\/util\/error\.[jt]s$/.test(file)) {
      const out = code.replace("if (error instanceof Error) return error.message", 'if (error instanceof Error) return error.message || `${error.name}${error.cause ? `: ${String(error.cause)}` : ""}`')
      if (out === code) throw new Error("util/error changed: update the rewrite in porfcode-build.ts")
      return out
    }
    return undefined
  },
}

// Stage tracing for `run`, switched on by PORFCODE_TRACE=1. Porffor errors carry no stack, so this is how a failure is placed.
const traceCall = (label: string) => `if (process.env.PORFCODE_TRACE) console.error("porfcode: ${label}");`
const dumpError = `if (process.env.PORFCODE_TRACE) console.error("porfcode: error", String(error), error && error.name, error && error.message, error && Object.getOwnPropertyNames(error).join(","), error && error.cause && String(error.cause));`
const runTrace = {
  name: "porfcode:run-trace",
  enforce: "pre" as const,
  transform(code: string, id: string) {
    const file = id.replaceAll("\\", "/")
    const edits: [string, string][] =
      /\/cli\/src\/run\/run\.[jt]s$/.test(file)
        ? [
            ["  const explicit = parseRunModel(input.model)\n", `  ${traceCall("execute started")}\n  const explicit = parseRunModel(input.model)\n  ${traceCall("model parsed")}\n`],
            ["  if (!target) return\n", `  ${traceCall("session target resolved")}\n  if (!target) return\n`],
            ["  await runNonInteractivePrompt({", `  ${traceCall("starting prompt")}\n  await runNonInteractivePrompt({`],
            ["  }).catch((error) => reportRunError(input, errorMessage(error), target.session.id))", `  }).catch((error) => {\n    ${dumpError}\n    reportRunError(input, errorMessage(error), target.session.id)\n  })`],
            ["  return run(input, signal).catch((error) => reportRunError(input, errorMessage(error)))", `  return run(input, signal).catch((error) => {\n    ${dumpError}\n    reportRunError(input, errorMessage(error))\n  })`],
          ]
        : /\/cli\/src\/run\/noninteractive\.[jt]s$/.test(file)
          ? [["if ((await stream.next()).done) throw", `${traceCall("waiting for the first event")}\n  if ((await stream.next()).done) throw`]]
          : []
    if (edits.length === 0) return undefined
    let out = code
    for (const [from, to] of edits) {
      if (!out.includes(from)) throw new Error(`run trace: ${file} no longer contains ${JSON.stringify(from)}`)
      out = out.replace(from, to)
    }
    return out
  },
}

// node:stream/consumers and once() on process.stdin throw a TypeError under Porffor, which broke `run` whenever stdin was a
// pipe or file. Read stdin synchronously instead.
const stdinFix = {
  name: "porfcode:stdin",
  enforce: "pre" as const,
  transform(code: string, id: string) {
    if (!/\/cli\/src\/util\/io\.[jt]s$/.test(id.replaceAll("\\", "/"))) return undefined
    let out = code.replace("return text(process.stdin)", 'return Promise.resolve(readFileSync(0, "utf8"))')
    out = out.replace(/import \{([^}]*)fstatSync([^}]*)\} from "node:fs"/, "import {$1fstatSync, readFileSync$2} from \"node:fs\"")
    out = out.replace("process.stdin.destroy()", "process.stdin.destroy?.()")
    out = out.replace(/const ready = await once\([\s\S]*?\n  \)\n/, "const ready = false\n")
    if (!out.includes("readFileSync(0") || !out.includes("const ready = false") || !out.includes("fstatSync, readFileSync"))
      throw new Error("util/io changed: update the stdin rewrite in porfcode-build.ts")
    return out
  },
}

const alias = stubbed.map((name) => ({ find: new RegExp(`^(node:)?${name}$`), replacement: path.join(shims, `${name}.mjs`) }))
const resolve = config.resolve as { alias: unknown[] }
config.resolve = { ...resolve, alias: [...alias, ...resolve.alias] } as typeof config.resolve
// upstream's simulation-graph check insists on modules that only the disabled commands reach
const plugins = (config.plugins ?? []).flat().filter((plugin) => !plugin || (plugin as { name?: string }).name !== "opencode:simulation-graph")
config.plugins = [stdinFix, runTrace, runtimeFixes, photonWasm, sqliteExternal, disabledHandlers, bigintBound, messagePort, selfNamespace, ...plugins]
config.build = {
  ...config.build,
  ...(process.env.PORFCODE_ENTRY ? { ssr: path.resolve(process.env.PORFCODE_ENTRY) } : {}),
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
await Bun.write(path.join(outdir, sqliteShim), Bun.file(path.join(shims, "sqlite.mjs")))
await Bun.write(
  path.join(outdir, "MANIFEST"),
  outputs.flatMap((item) => (item.type === "chunk" ? [`${item.fileName} ${item.facadeModuleId ?? item.name}`] : [])).join("\n"),
)
console.log(`built ${outdir}`)
