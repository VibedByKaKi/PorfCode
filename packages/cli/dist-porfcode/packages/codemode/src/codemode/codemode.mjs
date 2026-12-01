import { isAsync, isConstructible } from './extension.mjs';
import { prepare, toolCalls, globals, hooked } from './tool-runtime.mjs';
export { searchSignature, toolExpression } from './tool-runtime.mjs';
import { globalNames } from '../../../../node_modules/.bun/psychoscript@0.3.0_2155bb14b3e64f80/node_modules/psychoscript/dist/runtime/globals.mjs';
import { suspend, map, gen, fail, isEffect, tryPromise } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, String, Literals, optionalKey, Array as ArraySchema, Number as Number$1, Json, Boolean, Literal, Union } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { make as make$1 } from '../../../../node_modules/.bun/psychoscript@0.3.0_2155bb14b3e64f80/node_modules/psychoscript/dist/effect/runtime.mjs';
import { fn } from '../../../../node_modules/.bun/psychoscript@0.3.0_2155bb14b3e64f80/node_modules/psychoscript/dist/effect/host-function.mjs';

const Input = Struct({ code: String });
const DiagnosticKind = Literals([
  "ParseError",
  "UnsupportedSyntax",
  "UnknownTool",
  "InvalidToolInput",
  "InvalidToolOutput",
  "InvalidDataValue",
  "ToolCallLimitExceeded",
  "TimeoutExceeded",
  "ToolFailure",
  "ExecutionFailure",
  "Truncated"
]);
const Diagnostic = Struct({
  kind: DiagnosticKind,
  message: String,
  location: optionalKey(Struct({ line: Number$1, column: Number$1 })),
  suggestions: optionalKey(ArraySchema(String))
});
const ToolCallSchema = Struct({ name: String });
const Success = Struct({
  ok: Literal(true),
  value: Json,
  warnings: optionalKey(ArraySchema(Diagnostic)),
  logs: optionalKey(ArraySchema(String)),
  truncated: optionalKey(Boolean),
  toolCalls: ArraySchema(ToolCallSchema)
});
const Failure = Struct({
  ok: Literal(false),
  error: Diagnostic,
  logs: optionalKey(ArraySchema(String)),
  truncated: optionalKey(Boolean),
  toolCalls: ArraySchema(ToolCallSchema)
});
Union([Success, Failure]);
const resolveExecutionLimits = (limits) => ({
  timeoutMs: validateLimit("timeoutMs", limits?.timeoutMs, 1),
  maxToolCalls: validateLimit("maxToolCalls", limits?.maxToolCalls, 0),
  maxOutputBytes: validateLimit("maxOutputBytes", limits?.maxOutputBytes, 0)
});
const validateLimit = (name, value, minimum) => {
  if (value !== void 0 && (!Number.isSafeInteger(value) || value < minimum)) {
    throw new RangeError(`${name} must be a safe integer greater than or equal to ${minimum}.`);
  }
  return value;
};
function make(options = {}) {
  const prepared = prepare(options.tools ?? {});
  const limits = resolveExecutionLimits(options.limits);
  const hooks = options.hooks ?? {};
  const extensions = options.extensions ?? [];
  const bound = /* @__PURE__ */ new Set([...globalNames, "tools", "search"]);
  for (const extension of extensions) {
    for (const name of Object.keys(extension.globals)) {
      if (bound.has(name)) throw new TypeError(`Extension "${extension.name}" global "${name}" is already defined.`);
      bound.add(name);
    }
  }
  const runtimes = /* @__PURE__ */ new Map();
  const runtimeFor = (selected = extensions) => {
    for (const extension of selected) {
      if (!extensions.includes(extension)) {
        throw new TypeError(`Extension "${extension.name}" isn't one this runtime was made with.`);
      }
    }
    const picked = extensions.filter((extension) => selected.includes(extension));
    const key = picked.map((extension) => extensions.indexOf(extension)).join(",");
    const known = runtimes.get(key);
    if (known !== void 0) return known;
    const made = make$1({
      globals: (run) => ({
        ...globals(prepared, hooks, run, limits.maxToolCalls),
        ...Object.fromEntries(
          picked.flatMap(
            (extension) => Object.entries(extension.globals).map(([name, value]) => [
              name,
              extensionValue(extension, name, value, hooks)
            ])
          )
        )
      }),
      // A later extension's module name wins over an earlier one's.
      modules: Object.assign({}, ...picked.map((extension) => extension.modules ?? {})),
      limits: { timeoutMs: limits.timeoutMs, maxOutputBytes: limits.maxOutputBytes },
      // Arguments cross as JSON would carry them: functions are left out and promises are awaited.
      translate: { functions: "drop", promises: "await" }
    });
    runtimes.set(key, made);
    return made;
  };
  const program = (code, bindings, programOptions) => reported(runtimeFor(programOptions?.extensions).program(code, { bindings, runId: programOptions?.runId }));
  return {
    get catalog() {
      return prepared.catalog;
    },
    execute: (code, bindings, runOptions) => suspend(
      () => map(program(code, bindings, runOptions).run(), (ended) => {
        if (ended.ok !== "suspended") return ended;
        return {
          ok: false,
          error: { kind: "ExecutionFailure", message: "The program suspended, which isn't supported here." },
          toolCalls: toolCalls(ended.state.header.metadata)
        };
      })
    ),
    program,
    resume: (state, runOptions) => reported(runtimeFor(runOptions?.extensions).resume(state))
  };
}
const extensionValue = (extension, label, value, hooks) => {
  if (typeof value === "function") return extensionFunction(extension, label, value, hooks);
  if (typeof value !== "object" || value === null) return value;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, extensionValue(extension, `${label}.${key}`, item, hooks)])
  );
};
const extensionFunction = (extension, name, value, hooks) => {
  const before = hooks["extension.before"];
  const after = hooks["extension.after"];
  const type = isAsync(value) ? "async" : "sync";
  const snapshot = extension.snapshot;
  const named = (run) => {
    Object.defineProperty(run, "name", { value: value.name });
    Object.defineProperty(run, "length", { value: value.length });
    return fn(run, { type, snapshot, constructible: isConstructible(value), takesFunctions: true });
  };
  if (before === void 0 && after === void 0) return named((args) => value(...args));
  return named(
    (args) => gen(function* () {
      const call = { extension: extension.name, name, args };
      if (before !== void 0) yield* before(call);
      let result;
      try {
        result = value(...args);
      } catch (reason) {
        if (after !== void 0) yield* after(call, { status: "failure", error: reason });
        return yield* fail(reason);
      }
      const settled = isEffect(result) ? result : result instanceof Promise ? tryPromise({ try: () => result, catch: (reason) => reason }) : void 0;
      if (settled === void 0) {
        if (after !== void 0) yield* after(call, { status: "success", value: result });
        return result;
      }
      const observed = hooked(call, void 0, after, settled);
      return type === "sync" && result instanceof Promise ? observed : yield* observed;
    })
  );
};
const reported = (program) => ({
  run: () => map(program.run(), outcome),
  suspend: (options) => map(program.suspend(options), outcome)
});
const outcome = (ended) => {
  if (ended.ok === "suspended") return ended;
  const { metadata, ...result } = ended;
  return { ...result, toolCalls: toolCalls(metadata) };
};

export { Diagnostic, DiagnosticKind, Failure, Input, Success, make };
