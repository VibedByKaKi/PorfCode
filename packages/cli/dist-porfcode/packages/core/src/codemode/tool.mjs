import * as CodeModeTool from "./tool.mjs";
import '../../../ai/src/decision.mjs';
import '../../../ai/src/embedding.mjs';
import '../../../ai/src/image.mjs';
import '../../../ai/src/route/media.mjs';
import '../../../ai/src/schema/ids.mjs';
import '../../../ai/src/schema/options.mjs';
import '../../../ai/src/schema/messages.mjs';
import '../../../ai/src/schema/events.mjs';
import { ToolFailure } from '../../../ai/src/schema/errors.mjs';
import '../../../ai/src/route/client.mjs';
import '../../../ai/src/utils/json.mjs';
import '../../../ai/src/protocols/shared.mjs';
import '../../../ai/src/speech.mjs';
import '../../../ai/src/transcription.mjs';
import '../../../ai/src/video.mjs';
import '../../../ai/src/ai.mjs';
import '../../../ai/src/route/executor.mjs';
import '../../../ai/src/media.mjs';
import '../../../ai/src/generation.mjs';
import '../../../ai/src/provider-error.mjs';
import { make, Input } from '../../../codemode/src/codemode/codemode.mjs';
import { make as make$5 } from '../../../codemode/src/codemode/namespace.mjs';
import { make as make$3 } from '../../../codemode/src/codemode/tool.mjs';
import '../../../codemode/src/codemode/openapi/runtime.mjs';
import '../../../codemode/src/codemode/tool-error.mjs';
import { ascending } from '../../../schema/src/identifier.mjs';
import { head } from '../../../util/src/text-boundary.mjs';
import { CallID } from '../../../schema/src/tool.mjs';
import { toSessionError } from '../session/to-session-error.mjs';
import { normalizedName, definition } from '../tool/runtime.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { Service as Service$4 } from '../environment/environment.mjs';
import { Service as Service$2 } from '../file-access.mjs';
import { Service as Service$1 } from '../file-mutation.mjs';
import { Service } from '../file-write.mjs';
import { Service as Service$3 } from '../location.mjs';
import { Service as Service$9 } from '../permission.mjs';
import { PositiveInt } from '../../../schema/src/schema.mjs';
import { extension as extension$3, unavailable, Service as Service$7, display as display$1 } from './agents.mjs';
import './api.mjs';
import { extension as extension$2, display } from './bun.mjs';
import './catalog.mjs';
import { make as make$2, around, Service as Service$5 } from './diffs.mjs';
import { Service as Service$8 } from './execution.mjs';
import { extension, display as display$2 } from './fetch.mjs';
import { extension as extension$1 } from './path.mjs';
import { gen, context, serviceOption, provideService, map, flatMap, provide, scoped, scope, void as void_, mapError, onError, sleep, andThen, forkIn, abortSignal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { pick, add, Reference, Service as Service$6, merge, empty, make as make$4 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { make as make$1, set, getAndUpdate, update, get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { currentTimeMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { provide as provide$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { Struct, String as String$1, Array as ArraySchema, optionalKey, Literal, Boolean, Record, Json, Literals } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ExecuteFile = Struct({
  data: String$1,
  mime: String$1,
  name: optionalKey(String$1)
});
const ExecuteCall = Struct({
  tool: String$1,
  status: Literals(["running", "completed", "error"]),
  input: optionalKey(Record(String$1, Json))
});
const ExecuteOutput = Struct({
  output: String$1,
  toolCalls: ArraySchema(ExecuteCall),
  error: optionalKey(Literal(true)),
  files: ArraySchema(ExecuteFile)
});
class Run extends Service$6()("@opencode/CodeModeTool/Run") {
}
const Parent = Reference("@opencode/CodeModeTool/Parent", {
  defaultValue: () => void 0
});
const services = gen(function* () {
  const context$1 = yield* context();
  const picked = pick(Service$3, Service$2, Service$1, Service)(context$1);
  const environment = yield* serviceOption(Service$4);
  return isSome(environment) ? add(picked, Service$4, environment.value) : picked;
});
const extensions = [
  extension,
  extension$1,
  extension$2,
  extension$3
];
const runExtensions = (full, agents) => [
  extension,
  ...full ? [extension$1, extension$2] : [],
  ...agents ? [extension$3] : []
];
const executionServices = (context, permission, services2, api, agents) => map(
  abortSignal,
  (signal) => merge(
    merge(services2 ?? empty(), api ?? empty()),
    agents ?? make$4(Service$7, unavailable)
  ).pipe(add(Service$8, { ...context, signal }), add(Service$9, permission))
);
const description = (full) => [
  full ? "Run JavaScript in a confined Code Mode runtime to work with files and data, script tool calls and HTTP requests, and compose their results." : "Run JavaScript in a confined Code Mode runtime to script tool calls and HTTP requests and compose their results.",
  "Write plain JavaScript and send it exactly as written: no code fence, and no JSON or other wrapper around it.",
  "Each call is a fresh program; nothing carries over from earlier calls.",
  full ? "`fetch` is available for HTTP requests, and Bun's file APIs (`Bun.file`, `Bun.write`, `Bun.Glob`) for files, in place of Node's `fs`. Imports and timers are unavailable: there is no `setTimeout` or sleep. All other external access goes through `tools`." : "`fetch` is available for HTTP requests. Imports, direct filesystem access, and timers are unavailable: there is no `setTimeout` or sleep. All other external access goes through `tools`.",
  "Inside `execute`, the only callable tools are those explicitly listed in the Code Mode catalog instructions or returned by the `search` function. Ignore tools shown outside the Code Mode catalog. They are not available in the Code Mode runtime.",
  'Call tools through `tools` using only exact paths and signatures from the catalog. Do not infer or normalize tool names; preserve bracket notation such as `tools.<namespace>["tool-name"](input)`.',
  "Prefer an explicit `return`; if omitted, the final top-level expression becomes the result.",
  "Await every call whose completion matters; pending calls are interrupted when execution ends. Run independent calls concurrently with `Promise.allSettled`.",
  ...full ? [
    "Scripts still running after their timeout move to the background and keep running. Background scripts return a job ID immediately, and you will be notified when they complete; do not poll for them."
  ] : []
].join("\n");
const FullInput = Struct({
  ...Input.fields,
  timeout: optionalKey(PositiveInt).annotate({
    description: `Optional time in milliseconds to wait for the script before moving it to the background (default ${2 * 60 * 1e3}). The script keeps running in the background after that; it is never stopped. With \`background: true\` the call returns immediately instead.`
  }),
  background: optionalKey(Boolean).annotate({
    description: "Run the script in the background and return immediately with its job ID (useful for long-running work). You will be notified when it completes. DO NOT poll for completion."
  })
});
const create = (inventory, executeTool, permission, services2, api, agents) => {
  return {
    name: "execute",
    description: description(services2 !== void 0),
    input: services2 ? FullInput : Input,
    freeform: { type: "text", field: "code" },
    output: ExecuteOutput,
    execute: ({ code }, context) => gen(function* () {
      const callIndex = yield* make$1(0);
      const files = yield* make$1([]);
      const calls = [];
      const lock = makeUnsafe(1);
      const scope$1 = yield* scope;
      const publishedAt = yield* make$1(Number.NEGATIVE_INFINITY);
      const trailing = yield* make$1(false);
      const publish = gen(function* () {
        yield* set(trailing, false);
        yield* set(publishedAt, yield* currentTimeMillis);
        const changed2 = diffs.files();
        yield* context.progress({
          toolCalls: calls.slice(),
          ...changed2.length > 0 ? { files: changed2 } : {}
        });
      });
      const record = (update) => lock.withPermit(
        gen(function* () {
          update(calls);
          if (yield* get(trailing)) return;
          const wait = (yield* get(publishedAt)) + 100 - (yield* currentTimeMillis);
          if (wait <= 0) return yield* publish;
          yield* set(trailing, true);
          yield* sleep(wait).pipe(andThen(lock.withPermit(publish)), forkIn(scope$1));
        })
      );
      const diffs = make$2(record(() => {
      }));
      const result = yield* runtime(inventory).execute(code, void 0, {
        extensions: runExtensions(services2 !== void 0, agents !== void 0)
      }).pipe(
        provideService(Run, {
          executeTool: (name, tool, input) => gen(function* () {
            const index = yield* getAndUpdate(callIndex, (index2) => index2 + 1);
            const id = CallID.make(`call_${ascending()}`);
            yield* permission.nested(id, context.id).pipe(provide$1(scope$1));
            const call = executeTool(name, tool, input, {
              ...context,
              id,
              codemode: true,
              // Progress replaces the execute call's own, so an inner tool's updates would hide the call rows.
              progress: () => void_,
              // A stop is the execute call's to handle: a nested call never fails it with its own error.
              cancel: void 0
            }).pipe(
              provideService(Parent, context.id),
              mapError((error) => new ToolFailure({ message: toSessionError(error).message, error }))
            );
            const executed = yield* around(diffs, name, input, call);
            const content2 = resultContent(executed);
            const outputFileParts = outputFiles(content2);
            if (outputFileParts.length > 0)
              yield* update(files, (items) => [...items, { index, files: outputFileParts }]);
            return resultValue(executed);
          }),
          hooks: progressHooks(record)
        }),
        // A failed or interrupted call keeps its last progress, so send pending rows before it settles.
        onError(
          () => lock.withPermit(get(trailing).pipe(flatMap((pending) => pending ? publish : void_)))
        ),
        // Readers outlive the fetch call that returned them, up to the end of this program's scope.
        provide(yield* executionServices(context, permission, services2, api, agents)),
        provideService(Service$5, diffs)
      );
      const toolCalls = calls.slice();
      const collected = (yield* get(files)).toSorted((left, right) => left.index - right.index).flatMap((item) => item.files);
      const output = formatResult(result, toolCalls);
      const value = {
        output,
        toolCalls,
        files: collected,
        ...result.ok ? {} : { error: true }
      };
      const content = [
        { type: "text", text: value.output },
        ...value.files.map((file) => ({
          type: "file",
          uri: `data:${file.mime};base64,${file.data}`,
          mime: file.mime,
          ...file.name === void 0 ? {} : { name: file.name }
        }))
      ];
      const changed = diffs.files();
      const metadata = {
        toolCalls: value.toolCalls,
        ...value.error ? { error: true } : {},
        ...changed.length > 0 ? { files: changed } : {}
      };
      return {
        output: value,
        content,
        metadata
      };
    }).pipe(scoped)
  };
};
function progressHooks(record) {
  const rows = /* @__PURE__ */ new WeakMap();
  const shown = { chars: 0 };
  const start = (call, entry) => record((items) => {
    rows.set(call, items.length);
    items.push(entry.input ? { ...entry, input: capInput(entry.input, shown) } : entry);
  });
  const settle = (call, result) => {
    const index = rows.get(call);
    if (index === void 0) return void_;
    return record((items) => {
      items[index] = { ...items[index], status: result.status === "success" ? "completed" : "error" };
    });
  };
  return {
    "tool.before": (call) => {
      const input = displayInput(call.input);
      return start(call, { tool: call.name, status: "running", ...input ? { input } : {} });
    },
    "tool.after": settle,
    // Only listed extension functions get a row; anything else stays out of the TUI.
    "extension.before": (call) => {
      switch (call.name) {
        case "fetch":
          return start(call, { tool: call.name, status: "running", input: display$2(call.args) });
        case "agent":
        case "llm":
          return start(call, {
            tool: call.name,
            status: "running",
            input: display$1(call.name, call.args)
          });
        default:
          if (call.extension === "bun")
            return start(call, { status: "running", ...display(call.name, call.args) });
          return void_;
      }
    },
    "extension.after": settle
  };
}
const isPinned = (registration) => {
  const codemode = registration.options?.codemode;
  const pinned = typeof codemode === "object" && codemode !== null ? codemode.pinned : void 0;
  return (pinned ?? registration.options?.pinned) === true;
};
const catalog = (inventory) => {
  const pinned = new Set(Array.from(inventory.tools.values()).filter(isPinned).map(qualifiedName));
  const root = { children: /* @__PURE__ */ new Map() };
  for (const namespace of inventory.namespaces?.values() ?? []) getNode(root, namespace.name).namespace = namespace;
  for (const tool of runtime(inventory).catalog)
    getNode(root, tool.path).tool = {
      type: "tool",
      name: tool.path.split(".").at(-1) ?? tool.path,
      description: tool.description,
      // Rendered only for the tools the catalog shows.
      get signature() {
        return tool.signature;
      },
      pinned: pinned.has(tool.path)
    };
  return {
    tools: renderCatalog(root)
  };
};
function renderCatalog(root) {
  return Array.from(root.children).toSorted(([left], [right]) => left < right ? -1 : left > right ? 1 : 0).flatMap(([name, node]) => {
    const tools = renderCatalog(node);
    const namespace = node.namespace === void 0 && tools.length === 0 ? void 0 : {
      type: "namespace",
      name,
      ...node.namespace?.description === void 0 ? {} : { description: node.namespace.description },
      tools
    };
    if (node.tool === void 0) return namespace === void 0 ? [] : [namespace];
    if (namespace === void 0) return [node.tool];
    return [node.tool, namespace];
  });
}
const runtimes = /* @__PURE__ */ new WeakMap();
function runtime(inventory) {
  const cached = runtimes.get(inventory);
  if (cached) return cached;
  const created = make({ tools: inventoryTools(inventory), extensions, hooks: runHooks });
  runtimes.set(inventory, created);
  return created;
}
const check = (inventory, input, executeTool) => make({
  tools: inventoryTools(inventory),
  extensions,
  hooks: runHooks,
  limits: input.limits
}).execute(input.code, input.bindings, { extensions: runExtensions(input.services !== void 0, false) }).pipe(
  provideService(Run, {
    executeTool: (name, tool, input2) => executeTool(name, tool, input2).pipe(map(resultValue)),
    hooks: {}
  }),
  (program) => flatMap(
    executionServices(input.context, input.permission, input.services),
    (services2) => provide(program, services2)
  ),
  scoped
);
function inventoryTools(inventory) {
  const root = { children: /* @__PURE__ */ new Map() };
  for (const namespace of inventory.namespaces?.values() ?? []) getNode(root, namespace.name).namespace = namespace;
  for (const [name, registration] of inventory.tools) {
    const codemode = registration.options?.codemode;
    const child = (typeof codemode === "object" && codemode !== null ? void 0 : inventory.definitions?.get(name)) ?? definition(registration, true);
    getNode(root, qualifiedName(registration)).tool = make$3({
      description: child.description,
      input: child.inputSchema,
      freeform: registration.freeform !== void 0,
      // JSON Schema, which Code Mode renders but does not check: Core has validated the result of the tool that ran,
      // and a plugin may have renamed the call to a tool with another output.
      output: child.outputSchema ?? { type: ["string", "null"] },
      execute: (input) => Run.use((run) => run.executeTool(name, registration, input))
    });
  }
  return renderTools(root);
}
function resultContent(executed) {
  return typeof executed.content === "string" ? [{ type: "text", text: executed.content }] : executed.content ?? [];
}
function resultValue(executed) {
  if (executed.output !== void 0) return executed.output;
  const text = resultContent(executed).flatMap((part) => part.type === "text" ? [part.text] : []).join("\n");
  return text === "" ? null : text;
}
const runHooks = {
  "tool.before": (call) => Run.use((run) => run.hooks["tool.before"]?.(call) ?? void_),
  "tool.after": (call, result) => Run.use((run) => run.hooks["tool.after"]?.(call, result) ?? void_),
  "extension.before": (call) => Run.use((run) => run.hooks["extension.before"]?.(call) ?? void_),
  "extension.after": (call, result) => Run.use((run) => run.hooks["extension.after"]?.(call, result) ?? void_)
};
function getNode(root, path) {
  return path.split(".").reduce((parent, name) => {
    const child = parent.children.get(name) ?? { children: /* @__PURE__ */ new Map() };
    parent.children.set(name, child);
    return child;
  }, root);
}
function renderTools(root) {
  const callables = /* @__PURE__ */ new Map();
  const tools = renderChildren(root, [], callables);
  for (const [path, tool] of callables) tools[path] = tool;
  return tools;
}
function renderChildren(node, path, callables) {
  return Object.fromEntries(
    Array.from(node.children).flatMap(([name, child]) => {
      const next = [...path, name];
      if (path.length === 0 && child.tool !== void 0 && (child.namespace !== void 0 || child.children.size > 0)) {
        const tools = {};
        flattenTools(child, next, tools);
        return Object.entries(tools);
      }
      return [[name, renderEntry(child, next, callables)]];
    })
  );
}
function renderEntry(node, path, callables) {
  const tools = renderChildren(node, path, callables);
  if (node.tool !== void 0 && (node.namespace !== void 0 || node.children.size > 0))
    callables.set(path.join("."), node.tool);
  if (node.namespace !== void 0)
    return make$5({
      description: node.namespace.description,
      tools
    });
  if (node.tool === void 0) return tools;
  if (node.children.size === 0) return node.tool;
  return tools;
}
function flattenTools(node, path, tools) {
  if (node.tool !== void 0) tools[path.join(".")] = node.tool;
  for (const [name, child] of node.children) flattenTools(child, [...path, name], tools);
}
const find = (inventory, name) => {
  const registration = inventory.tools.get(name);
  if (registration) return { id: name, registration };
  const entry = Array.from(inventory.tools).find(([, item]) => qualifiedName(item) === name);
  return entry && { id: entry[0], registration: entry[1] };
};
function qualifiedName(registration) {
  const normalized = normalizedName(registration);
  if (registration.options?.namespace === void 0) return normalized;
  return `${registration.options.namespace}.${normalized}`;
}
function displayInput(input) {
  if (input === null || input === void 0) return;
  if (typeof input !== "object" || Array.isArray(input)) return { input };
  if (Object.keys(input).length === 0) return;
  return input;
}
const ROW_STRING_CHARS = 16e3;
const ROW_BUDGET_CHARS = 1e6;
const ROW_PREVIEW_CHARS = 200;
function capInput(input, shown) {
  const cap = (value) => {
    if (typeof value === "string") {
      const limit = shown.chars < ROW_BUDGET_CHARS ? ROW_STRING_CHARS : ROW_PREVIEW_CHARS;
      shown.chars += Math.min(value.length, limit);
      return value.length > limit ? `${value.slice(0, limit)}… [${value.length - limit} more chars]` : value;
    }
    if (Array.isArray(value)) return value.map(cap);
    if (value !== null && typeof value === "object")
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cap(item)]));
    return value;
  };
  return Object.fromEntries(Object.entries(input).map(([key, value]) => [key, cap(value)]));
}
function formatResult(result, calls) {
  const output = result.ok ? formatValue(result.value) : [
    result.error.message,
    ...(result.error.suggestions ?? []).filter((hint) => !result.error.message.includes(hint)),
    ...result.error.kind === "ToolFailure" ? failedCall(calls) : []
  ].join("\n").trim();
  const warnings = result.ok && result.warnings && result.warnings.length > 0 ? `Warnings:
${result.warnings.map((item) => `- [${item.kind}] ${item.message}`).join("\n")}` : void 0;
  const logs = result.logs && result.logs.length > 0 ? `Logs:
${result.logs.join("\n")}` : void 0;
  const value = result.ok && result.value === null && (warnings || logs) ? void 0 : output;
  return [value, warnings, logs].filter((part) => part !== void 0 && part !== "").join("\n\n");
}
function failedCall(calls) {
  const failed = calls.filter((call2) => call2.status === "error");
  if (failed.length !== 1 || calls.length < 2) return [];
  const [call] = failed;
  const input = JSON.stringify(call.input ?? {});
  const completed = calls.filter((call2) => call2.status === "completed").length;
  return [
    "",
    `Failed call: ${call.tool}(${input.length > 300 ? `${head(input, 300)}…` : input})`,
    ...completed > 0 ? [`Other calls completed: ${completed}. A failed script doesn't undo them.`] : []
  ];
}
function formatValue(value) {
  if (typeof value === "string") return value;
  return JSON.stringify(value) ?? String(value);
}
function outputFiles(content) {
  return content.flatMap((part) => {
    if (part.type !== "file") return [];
    const prefix = `data:${part.mime};base64,`;
    if (!part.uri.startsWith(prefix)) return [];
    return [
      {
        data: part.uri.slice(prefix.length),
        mime: part.mime,
        ...part.name === void 0 ? {} : { name: part.name }
      }
    ];
  });
}

export { FullInput, Parent, catalog, check, create, find, qualifiedName, services };
