import * as Tool from "./tool.mjs";
import { Error as Error$1, CallID } from '../../schema/src/tool.mjs';
export { Content, FileContent, TextContent } from '../../schema/src/tool.mjs';
import '../../ai/src/decision.mjs';
import '../../ai/src/embedding.mjs';
import '../../ai/src/image.mjs';
import '../../ai/src/route/media.mjs';
import '../../ai/src/schema/ids.mjs';
import '../../ai/src/schema/options.mjs';
import { ToolDefinition } from '../../ai/src/schema/messages.mjs';
import '../../ai/src/schema/events.mjs';
import '../../ai/src/schema/errors.mjs';
import '../../ai/src/route/client.mjs';
import '../../ai/src/utils/json.mjs';
import '../../ai/src/protocols/shared.mjs';
import '../../ai/src/speech.mjs';
import '../../ai/src/transcription.mjs';
import '../../ai/src/video.mjs';
import '../../ai/src/ai.mjs';
import '../../ai/src/route/executor.mjs';
import '../../ai/src/media.mjs';
import '../../ai/src/generation.mjs';
import '../../ai/src/provider-error.mjs';
import { ascending } from '../../schema/src/identifier.mjs';
import { isRecord } from '../../util/src/record.mjs';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import './codemode/catalog.mjs';
import { Current } from './codemode/job.mjs';
import { check, create as create$1, catalog, find, Parent, qualifiedName } from './codemode/tool.mjs';
import { node as node$4, Service as Service$4 } from './flag.mjs';
import { node as node$2, Service as Service$2 } from './image.mjs';
import { node as node$3, Service as Service$3 } from './permission.mjs';
import { isActionDenied, empty } from './permission/policy.mjs';
import { node as node$1, Service as Service$1 } from './plugin/hooks.mjs';
import '../../schema/src/session-message.mjs';
import '../../schema/src/session.mjs';
import { create } from './state.mjs';
import { execute, normalizeContent, effectiveName, defaultCodeMode, definition, normalizedName } from './tool/runtime.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, forEach, succeed, map, catchTag, fn, annotateCurrentSpan, logError, forkScoped, void as void_, sync, provideService, scoped } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { runForEach } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { make, getAndUpdate } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { Service as Service$5 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { isFailure, fail, try as try_ } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { TaggedError, String as String$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { isIssue, makeFormatterDefault } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaIssue.mjs';

class RegistrationError extends TaggedError()("Tool.RegistrationError", {
  name: String$1,
  message: String$1
}) {
}
class Service extends Service$5()("@opencode/Tool") {
}
const layer = effect(
  Service,
  gen(function* () {
    const hooks = yield* Service$1;
    const image = yield* Service$2;
    const permission = yield* Service$3;
    const flags = yield* Service$4;
    const normalizeImages = fnUntraced(function* (content) {
      const normalized = yield* forEach(content, (item) => {
        if (item.type !== "file" || !item.mime.startsWith("image/")) return succeed(item);
        const base64 = /^data:[^,]*;base64,(.*)$/s.exec(item.uri)?.[1];
        if (base64 === void 0) return succeed(item);
        const resource = item.name ?? `${item.mime} tool output`;
        return image.normalize(resource, { uri: resource, content: base64, encoding: "base64", mime: item.mime }).pipe(
          map((result) => ({
            ...item,
            uri: `data:${result.mime};base64,${result.content}`,
            mime: result.mime
          })),
          catchTag("Image.ResizerUnavailableError", () => succeed(item)),
          catchTag("Image.DecodeError", () => succeed("decode")),
          catchTag("Image.SizeError", () => succeed("size"))
        );
      });
      const note = (reason, text) => {
        const count = normalized.filter((item) => item === reason).length;
        if (count === 0) return [];
        return [{ type: "text", text: `[${count} image${count === 1 ? "" : "s"} omitted: ${text}]` }];
      };
      return [
        ...normalized.filter((item) => typeof item !== "string"),
        ...note("decode", "could not be decoded."),
        ...note("size", "could not be resized below the image size limit.")
      ];
    });
    const beforeExecute = (name, info, input, context) => hooks.trigger("tool", "execute.before", {
      tool: name,
      ...info === void 0 ? {} : { info },
      codemode: context.codemode === true,
      sessionID: context.sessionID,
      agent: context.agent,
      messageID: context.messageID,
      id: context.id,
      input
    });
    const executeTool = fn("Tool.execute")(function* (tool, name, input, context, reachable) {
      yield* annotateCurrentSpan({
        "gen_ai.tool.name": name,
        "gen_ai.tool.call.id": context.id,
        "session.id": context.sessionID,
        "gen_ai.agent.name": context.agent
      });
      const execution = yield* execute(tool, input, { ...context, tool: calls(reachable, context) }).pipe(
        map((value) => ({ value })),
        catchTag("Tool.Error", (failure) => succeed({ failure }))
      );
      const base = {
        tool: name,
        info: tool,
        codemode: context.codemode === true,
        sessionID: context.sessionID,
        agent: context.agent,
        messageID: context.messageID,
        id: context.id,
        input
      };
      if ("failure" in execution) {
        const afterEvent2 = {
          ...base,
          status: "error",
          error: execution.failure
        };
        yield* hooks.trigger("tool", "execute.after", afterEvent2);
        return yield* normalizeToolError(afterEvent2.error);
      }
      const afterEvent = {
        ...base,
        status: "completed",
        result: {
          ...execution.value.output === void 0 ? {} : { output: execution.value.output },
          content: execution.value.content,
          ...execution.value.metadata === void 0 ? {} : { metadata: execution.value.metadata }
        }
      };
      yield* hooks.trigger("tool", "execute.after", afterEvent);
      const afterContent = yield* normalizeImages(normalizeContent(afterEvent.result.content, afterEvent.result.output));
      return {
        ...afterEvent.result.output === void 0 ? {} : { output: afterEvent.result.output },
        content: afterContent,
        ...afterEvent.result.metadata === void 0 ? {} : { metadata: afterEvent.result.metadata }
      };
    });
    const run = fnUntraced(function* (tools, tool, name, input, context, reachable = tools) {
      const event = yield* beforeExecute(name, tool, input, context);
      const selected = event.tool === name ? tool : tools.get(event.tool);
      if (!selected) return yield* new Error$1({ message: `Tool is not available for this request: ${event.tool}` });
      return yield* executeTool(selected, event.tool, event.input, context, reachable);
    });
    const calls = (tools, parent) => ({
      call: (name, input) => gen(function* () {
        const found = find({ tools }, name);
        if (!found) return yield* new Error$1({ message: `No tool named "${name}" is available to this call.` });
        const id = CallID.make(`call_${ascending()}`);
        yield* permission.nested(id, parent.id);
        const outer = (yield* Parent) ?? parent.id;
        return yield* run(tools, found.registration, found.id, input, {
          ...parent,
          id,
          // Progress belongs to the outer call, and a stop is its to handle.
          progress: () => void_,
          cancel: void 0
        }).pipe(provideService(Parent, outer));
      }).pipe(scoped)
    });
    let catalogData;
    const catalogs = /* @__PURE__ */ new Map();
    const state = create({
      name: "tool",
      initial: () => ({
        tools: /* @__PURE__ */ new Map(),
        definitions: /* @__PURE__ */ new Map(),
        namespaces: /* @__PURE__ */ new Map(),
        errors: []
      }),
      editor: (editor) => ({
        list: () => Array.from(editor.tools.values()),
        get: (id) => editor.tools.get(id),
        namespace: (namespace) => {
          const error = namespaceError(namespace.name);
          if (error) {
            editor.errors.push({ kind: "namespace", name: namespace.name, namespace: namespace.name, error });
            return;
          }
          editor.namespaces.set(namespace.name, { ...namespace });
        },
        add: (tool) => {
          const id = effectiveName(tool);
          commit(editor, id, { ...tool, id });
        },
        update: (id, update) => {
          const current = editor.tools.get(id);
          if (!current) return;
          const draft = {
            ...current,
            options: cloneOptions(current.options)
          };
          update(draft);
          draft.name = current.name;
          draft.id = id;
          if (draft.options?.namespace !== current.options?.namespace)
            draft.options = { ...draft.options, namespace: current.options?.namespace };
          commit(editor, id, draft);
        },
        remove: (id) => {
          editor.tools.delete(id);
          editor.definitions.delete(id);
        }
      }),
      notify: (value) => {
        catalogData = void 0;
        catalogs.clear();
        return forEach(
          value.errors,
          ({ kind, name, namespace, error }) => logError(`Skipping invalid ${kind} registration`, {
            name,
            namespace,
            error: error.message
          }),
          { discard: true }
        );
      }
    });
    yield* flags.changes().pipe(
      runForEach(() => state.reload()),
      forkScoped({ startImmediately: true })
    );
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      list: () => sync(() => Array.from(state.get().tools.values())),
      codeModeTools: (paths) => sync(() => new Map(codeModeTools(state.get().tools, paths))),
      snapshot: fn("Tool.snapshot")(
        (input, options) => gen(function* () {
          const policy = input ?? empty;
          const codeModeEnabled = codeModeAvailable(policy);
          const full = codeModeEnabled && options?.services !== void 0 && (yield* flags.enabled("full_codemode"));
          const data = state.get();
          if (catalogData !== data) {
            catalogData = data;
            catalogs.clear();
          }
          const hidden = options?.tools?.hidden;
          const keepDirect = options?.tools?.direct;
          const direct = /* @__PURE__ */ new Map();
          const codemodeEntries = [];
          for (const [name, tool] of data.tools) {
            if (hidden?.has(name)) continue;
            if (isActionDenied(policy, tool.options?.permission ?? name)) continue;
            if (codeModeEnabled && defaultCodeMode(tool) && !keepDirect?.has(name)) {
              codemodeEntries.push([name, tool]);
              continue;
            }
            direct.set(name, tool);
          }
          const reachable = new Map([...direct, ...codemodeEntries]);
          const codemode = !codeModeEnabled ? void 0 : (() => {
            const key = `${full ? "1" : "0"}\0${codemodeEntries.map(([name]) => name).join("\0")}`;
            const cached = catalogs.get(key);
            if (cached) {
              catalogs.delete(key);
              catalogs.set(key, cached);
            }
            const inventory = cached?.inventory ?? {
              tools: new Map(codemodeEntries),
              namespaces: data.namespaces,
              definitions: data.definitions
            };
            const tool = create$1(
              inventory,
              (name, item, input2, context) => run(inventory.tools, item, name, input2, context, reachable),
              permission,
              full ? options.services : void 0,
              options?.api,
              options?.agents
            );
            const entry = cached ?? {
              inventory,
              value: catalog(inventory),
              definition: definition(tool)
            };
            if (!cached) {
              if (catalogs.size >= CATALOG_CACHE_LIMIT) {
                const oldest = catalogs.keys().next().value;
                if (oldest !== void 0) catalogs.delete(oldest);
              }
              catalogs.set(key, entry);
            }
            return { tool, inventory, catalog: entry.value, definition: entry.definition };
          })();
          return {
            ...codemode === void 0 ? {} : { codeModeCatalog: codemode.catalog },
            definitions: [
              ...Array.from(direct).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0).map(([name]) => data.definitions.get(name)),
              ...codemode ? [codemode.definition] : []
            ],
            execute: fnUntraced(function* (input2) {
              const call = {
                sessionID: input2.sessionID,
                agent: input2.agent,
                messageID: input2.messageID,
                id: CallID.make(input2.call.id),
                progress: input2.progress ?? (() => void_),
                cancel: input2.cancel
              };
              const context = { ...call, tool: calls(reachable, call) };
              const initialName = input2.definitions?.get(input2.call.name)?.name ?? input2.call.name;
              const initial = initialName === "execute" && codemode ? codemode.tool : direct.get(initialName);
              const event = yield* beforeExecute(input2.call.name, initial, input2.call.input, context);
              const requested = input2.definitions?.get(event.tool);
              if (!requested && input2.definitions && (direct.has(event.tool) || codemode?.tool.name === event.tool))
                return yield* new Error$1({ message: `Tool is not available for this request: ${event.tool}` });
              const name = requested?.name ?? event.tool;
              const found = codemode && name !== "execute" && !direct.has(name) && (!input2.definitions || Array.from(input2.definitions.values()).some((item) => item.name === "execute")) ? find(codemode.inventory, name) : void 0;
              if (codemode && (name === "execute" || found)) {
                const run2 = (ctx) => found ? executeTool(found.registration, found.id, event.input, { ...ctx, codemode: true }, reachable) : executeTool(codemode.tool, name, event.input, ctx, reachable);
                const background = yield* Current;
                return yield* background ? background(context, run2, full && !found ? executeOptions(event.input) : void 0) : run2(context);
              }
              const tool = direct.get(name);
              if (tool) return yield* executeTool(tool, name, event.input, context, reachable);
              return yield* new Error$1({
                message: `No tool named "${name}" is currently available. Please use a tool from the available tool list.`
              });
            })
          };
        })
      ),
      check: fn("Tool.check")(function* (input) {
        if (isActionDenied(input.policy, "execute")) {
          return {
            ok: false,
            error: { kind: "ExecutionFailure", message: "Code Mode is disabled for this agent" },
            toolCalls: []
          };
        }
        const data = state.get();
        const tools = new Map(
          codeModeTools(data.tools, input.tools).filter(([, tool]) => !isActionDenied(input.policy, tool.options?.permission ?? tool.id)).map(([, tool]) => [tool.id, tool])
        );
        const callSeq = yield* make(0);
        const full = input.services !== void 0 && (yield* flags.enabled("full_codemode"));
        return yield* check(
          { tools, namespaces: data.namespaces, definitions: data.definitions },
          {
            ...input,
            context: (() => {
              const call = { ...input.context, id: CallID.make(`call_${input.context.messageID}_execute`) };
              return { ...call, tool: calls(tools, call) };
            })(),
            permission,
            services: full ? input.services : void 0
          },
          (name, tool, toolInput) => gen(function* () {
            const index = yield* getAndUpdate(callSeq, (value) => value + 1);
            const context = {
              ...input.context,
              id: CallID.make(`call_${input.context.messageID}_${index}`),
              codemode: true
            };
            return yield* run(tools, tool, name, toolInput, context);
          })
        );
      })
    });
  })
);
function normalizeToolError(error) {
  if (error instanceof Error$1) return error;
  if (isRecord(error) && typeof error.message === "string") {
    return new Error$1({
      message: error.message,
      ...error.error === void 0 ? {} : { error: error.error },
      ...isRecord(error.metadata) ? { metadata: error.metadata } : {}
    });
  }
  return new Error$1({ message: error instanceof globalThis.Error ? error.message : String(error) });
}
const cloneOptions = (options) => options && {
  ...options,
  ...isRecord(options.codemode) ? { codemode: { ...options.codemode } } : {}
};
function commit(editor, id, input) {
  const tool = {
    ...input,
    input: input.input === void 0 || input.input === null ? {} : input.input,
    options: cloneOptions(input.options)
  };
  const registered = register(id, tool);
  if (isFailure(registered)) {
    editor.errors.push({
      kind: "tool",
      name: tool.name,
      namespace: tool.options?.namespace,
      error: registered.failure
    });
    return;
  }
  editor.tools.set(id, tool);
  editor.definitions.set(id, registered.success);
}
function* codeModeTools(registered, paths) {
  for (const path of paths) {
    const tool = registered.get(path.replaceAll(".", "_"));
    if (tool && defaultCodeMode(tool) && qualifiedName(tool) === path) yield [path, tool];
  }
}
const codeModeAvailable = (policy) => !isActionDenied(policy, "execute");
const CATALOG_CACHE_LIMIT = 5;
const formatSchemaIssue = makeFormatterDefault();
function schemaMakeError(error) {
  if (error instanceof Error && isIssue(error.cause)) return formatSchemaIssue(error.cause);
  return error instanceof Error ? error.message : String(error);
}
const isSchemaValue = (value) => typeof value === "object" && value !== null || typeof value === "function";
function register(id, tool) {
  const namespace = tool.options?.namespace;
  if (namespace !== void 0) {
    const error = namespaceError(namespace);
    if (error) return fail(error);
  }
  const name = normalizedName(tool);
  if (!/^[A-Za-z0-9_-]+$/.test(name))
    return fail(new RegistrationError({ name, message: `Invalid tool name: ${name}` }));
  if (!defaultCodeMode(tool) && id === "execute")
    return fail(new RegistrationError({ name: id, message: 'Tool name "execute" is reserved for CodeMode' }));
  if (!isSchemaValue(tool.input))
    return fail(
      new RegistrationError({ name: id, message: `Invalid tool definition ${id}: input must be a schema` })
    );
  const direct = try_({
    try: () => ToolDefinition.make(definition(tool)),
    catch: (error) => new RegistrationError({ name: id, message: `Invalid tool definition ${id}: ${schemaMakeError(error)}` })
  });
  if (isFailure(direct)) return fail(direct.failure);
  const codemode = tool.options?.codemode;
  if (codemode === void 0 || typeof codemode === "boolean") return direct;
  if (!isRecord(codemode))
    return fail(
      new RegistrationError({
        name: id,
        message: `Invalid tool definition ${id}: options.codemode must be a boolean or object`
      })
    );
  if (codemode.input !== void 0 && !isSchemaValue(codemode.input))
    return fail(
      new RegistrationError({ name: id, message: `Invalid tool definition ${id}: input must be a schema` })
    );
  const overridden = try_({
    try: () => ToolDefinition.make(definition(tool, true)),
    catch: (error) => new RegistrationError({ name: id, message: `Invalid tool definition ${id}: ${schemaMakeError(error)}` })
  });
  if (isFailure(overridden)) return fail(overridden.failure);
  return direct;
}
function namespaceError(name) {
  if (name.split(".").every((segment) => /^[A-Za-z0-9_-]+$/.test(segment))) return;
  return new RegistrationError({ name, message: `Invalid tool namespace: ${JSON.stringify(name)}` });
}
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4]
});
const executeOptions = (input) => {
  if (typeof input !== "object" || input === null) return void 0;
  const { timeout, background } = input;
  return {
    ...typeof timeout === "number" && Number.isInteger(timeout) && timeout > 0 ? { timeout } : {},
    ...background === true ? { background } : {}
  };
};

export { CallID, Error$1 as Error, RegistrationError, Service, codeModeAvailable, node };
