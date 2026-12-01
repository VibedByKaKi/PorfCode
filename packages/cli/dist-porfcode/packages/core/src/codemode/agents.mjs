import * as CodeModeAgents from "./agents.mjs";
import '../../../codemode/src/codemode/codemode.mjs';
import { make as make$2, async } from '../../../codemode/src/codemode/extension.mjs';
import '../../../codemode/src/codemode/openapi/runtime.mjs';
import { fromSchemaDraft2020_12 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/JsonSchema.mjs';
import '../../../codemode/src/codemode/tool-error.mjs';
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { isRecord } from '../../../util/src/record.mjs';
import { make as make$1, removed, Key } from '../instructions/index.mjs';
import { Service as Service$2 } from './execution.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, acquireRelease, asVoid, succeed, void as void_, map, fail, retry, tapError, sync, mapError, suspend } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make, get, update, set } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { toCodecJson, String as String$1, TaggedError, Boolean, Int, isBetween, Literals, Struct, optional, Unknown, decodeUnknownResult, make as make$3 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { isSuccess, fail as fail$1, try as try_, isFailure, succeed as succeed$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { fromJsonSchemaDocument } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaRepresentation.mjs';
import { makeFormatterStandardSchemaV1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaIssue.mjs';

const METADATA_KEY = "codemodeAgent";
const OUTPUT_TOOL = "structured_output";
function sessionMarker(sessionID, metadata) {
  const entry = metadata?.[METADATA_KEY];
  if (!isRecord(entry) || entry.childID !== sessionID || typeof entry.structured !== "boolean") return void 0;
  return {
    childID: entry.childID,
    structured: entry.structured,
    ...isRecord(entry.schema) ? { schema: entry.schema } : {},
    ...typeof entry.wrapped === "boolean" ? { wrapped: entry.wrapped } : {}
  };
}
const EFFORTS = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];
class CallError extends TaggedError()("CodeModeAgents.CallError", {
  message: String$1,
  limit: Boolean
}) {
}
class Service extends Service$1()("@opencode/CodeModeAgents") {
}
const layer = effect(
  Service,
  gen(function* () {
    const current = yield* make(void 0);
    return Service.of({
      register: (implementation) => acquireRelease(
        set(current, implementation),
        () => update(current, (value) => value === implementation ? void 0 : value)
      ).pipe(asVoid),
      current: get(current)
    });
  })
);
const node = makeLocationNode({ service: Service, layer, deps: [] });
const unavailable = Service.of({ register: () => void_, current: succeed(void 0) });
const guide = `## agent() and llm() in Code Mode

Scripts you run with \`execute\` also have these globals:
- \`await agent(prompt, { schema?, agent?, model?, effort?, label?, retries? })\` starts a subagent (default \`"general"\`, use \`"explore"\` for read-only work) in its own child session, waits for it, and returns its final text — or a value checked against \`schema\` (a JSON Schema object).
- \`await llm(prompt, { schema?, system?, model?, effort?, label?, retries? })\` makes one fast model call with no tools and no history (defaults to low reasoning effort). Use it whenever the script already has the text to classify, extract, summarize or verify.

For speed, put scouting, per-item pipelining (\`Promise.all(items.map(async (item) => { const a = await ...; const b = a.flagged ? await ... : null; return ... }))\`), and writing final files in ONE \`execute\` call instead of bouncing intermediate results back to the main session between turns. Read small shared files once in the script and include them in prompts instead of having every worker re-read them. Pass \`effort: "low"\` to \`agent()\` for mechanical stages; omit or pass \`"high"\` for harder reasoning. After any usage/rate limit, no more calls start.

Each \`agent()\` is a full subagent run. Start agents only when the user asks for parallel agents, multi-agent work or a workflow; otherwise describe what a script would do and ask. Load the \`codemode-agents\` skill only if you need advanced multi-stage patterns.`;
const instructionsKey = Key.make("core/codemode-agents");
const instructionsCodec = toCodecJson(String$1);
const instructions = (enabled) => make$1({
  key: instructionsKey,
  codec: instructionsCodec,
  read: succeed(enabled ? guide : removed),
  render: {
    initial: (text) => text,
    changed: (previous, current) => previous === current ? void 0 : current,
    removed: () => "agent() and llm() are no longer available in Code Mode scripts."
  }
});
const extension = make$2({
  name: "agents",
  globals: {
    agent: async(
      (prompt, options) => gen(function* () {
        const input = yield* parseInput(AgentOptions, "agent", prompt, options);
        const output2 = yield* parseOutput("agent", input.options?.schema);
        const run = yield* runState;
        const implementation = yield* requireImplementation;
        const execution = yield* Service$2;
        const call = implementation.agent(
          {
            prompt: input.prompt,
            ...input.options?.agent === void 0 ? {} : { agent: input.options.agent },
            ...input.options?.model === void 0 ? {} : { model: input.options.model },
            ...input.options?.effort === void 0 ? {} : { effort: input.options.effort },
            ...input.options?.label === void 0 ? {} : { label: input.options.label },
            ...output2 === void 0 ? {} : { output: output2 }
          },
          execution
        );
        return yield* runCall(run, "agent", input.options?.retries ?? 0, call);
      })
    ),
    llm: async(
      (prompt, options) => gen(function* () {
        const input = yield* parseInput(LlmOptions, "llm", prompt, options);
        const output2 = yield* parseOutput("llm", input.options?.schema);
        const run = yield* runState;
        const implementation = yield* requireImplementation;
        const execution = yield* Service$2;
        const call = implementation.llm(
          {
            prompt: input.prompt,
            ...input.options?.model === void 0 ? {} : { model: input.options.model },
            ...input.options?.effort === void 0 ? {} : { effort: input.options.effort },
            ...input.options?.system === void 0 ? {} : { system: input.options.system },
            ...output2 === void 0 ? {} : { output: output2 }
          },
          execution
        );
        return yield* runCall(run, "llm", input.options?.retries ?? 0, call);
      })
    )
  }
});
const display = (name, args) => {
  const prompt = typeof args[0] === "string" ? args[0] : "";
  const options = isRecord(args[1]) ? args[1] : {};
  return {
    prompt: prompt.length > 200 ? `${prompt.slice(0, 199)}…` : prompt,
    ...typeof options.label === "string" ? { label: options.label } : {},
    ...name === "agent" && typeof options.agent === "string" ? { agent: options.agent } : {},
    ...typeof options.model === "string" ? { model: options.model } : {},
    ...typeof options.effort === "string" ? { effort: options.effort } : {},
    ...options.schema !== void 0 ? { schema: true } : {}
  };
};
function compile(json, wrapped) {
  const codec = try_(
    () => make$3(
      fromJsonSchemaDocument(fromSchemaDraft2020_12(json), { patterns: "ignore" }).ast
    )
  );
  if (isFailure(codec))
    return fail$1(`schema is not a JSON Schema this runtime can validate against: ${String(codec.failure)}`);
  return succeed$1({ json, wrapped, codec: codec.success });
}
function output(schema) {
  if (!isRecord(schema)) return fail$1("schema must be a JSON Schema object.");
  const json = schema;
  const wrapped = json.type !== "object";
  const root = wrapped ? { type: "object", properties: { value: json }, required: ["value"], additionalProperties: false } : json;
  return compile(root, wrapped);
}
function check(output2, value) {
  const decoded = decodeUnknownResult(output2.codec)(value, { errors: "all" });
  if (isSuccess(decoded))
    return succeed$1(output2.wrapped && isRecord(decoded.success) ? decoded.success.value : decoded.success);
  const issues = formatter(decoded.failure.issue).issues;
  const lines = issues.slice(0, 8).map((issue) => `- ${path(output2, issue.path) || "root"}: ${issue.message}`);
  if (issues.length > 8) lines.push(`- ...and ${issues.length - 8} more`);
  return fail$1(lines.join("\n"));
}
const formatter = makeFormatterStandardSchemaV1();
const path = (output2, segments) => (segments ?? []).map((segment) => typeof segment === "object" ? segment.key : segment).slice(output2.wrapped ? 1 : 0).reduce(
  (text, key) => typeof key === "number" ? `${text}[${key}]` : text === "" ? String(key) : `${text}.${String(key)}`,
  ""
);
const runs = /* @__PURE__ */ new WeakMap();
const runState = map(Service$2, (execution) => {
  const existing = runs.get(execution);
  if (existing) return existing;
  const created = { stopped: void 0 };
  runs.set(execution, created);
  return created;
});
const requireImplementation = gen(function* () {
  const service = yield* Service;
  const implementation = yield* service.current;
  if (implementation) return implementation;
  return yield* fail(new Error("agent() and llm() are not available in this session."));
});
const runCall = (run, kind, retries, call) => gen(function* () {
  if (run.stopped !== void 0)
    return yield* fail(new Error(`${kind}() was not started: an earlier call hit a limit (${run.stopped}).`));
  const attempt = suspend(
    () => run.stopped === void 0 ? call : fail(new CallError({ message: `an earlier call hit a limit (${run.stopped})`, limit: true }))
  );
  return yield* attempt.pipe(
    retry({ times: retries, while: (error) => !error.limit }),
    tapError(
      (error) => sync(() => {
        if (error.limit) run.stopped ??= error.message;
      })
    ),
    mapError((error) => new Error(error.message))
  );
});
const Retries = Int.check(isBetween({ minimum: 0, maximum: 3 }));
const EffortSchema = Literals(EFFORTS);
const AgentOptions = Struct({
  agent: optional(String$1),
  model: optional(String$1),
  effort: optional(EffortSchema),
  label: optional(String$1),
  schema: optional(Unknown),
  retries: optional(Retries)
});
const LlmOptions = Struct({
  model: optional(String$1),
  effort: optional(EffortSchema),
  system: optional(String$1),
  label: optional(String$1),
  schema: optional(Unknown),
  retries: optional(Retries)
});
const parseInput = (options, name, prompt, value) => {
  if (typeof prompt !== "string" || prompt.trim() === "")
    return fail(new TypeError(`${name}(prompt, options?) needs a non-empty prompt string.`));
  if (value === void 0) return succeed({ prompt, options: void 0 });
  const decoded = decodeUnknownResult(options)(value, { errors: "all", onExcessProperty: "error" });
  if (isSuccess(decoded)) return succeed({ prompt, options: decoded.success });
  const keys = Object.keys(options.fields).join(", ");
  return fail(
    new TypeError(`${name}() options are invalid (valid options: ${keys}): ${decoded.failure.message}`)
  );
};
const parseOutput = (name, schema) => {
  if (schema === void 0) return succeed(void 0);
  const result = output(schema);
  if (isSuccess(result)) return succeed(result.success);
  return fail(new TypeError(`${name}(): ${result.failure}`));
};

export { CallError, EFFORTS, METADATA_KEY, OUTPUT_TOOL, Service, check, compile, display, extension, instructions, layer, node, output, sessionMarker, unavailable };
