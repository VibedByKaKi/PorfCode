import * as AutomationCode from "./code.mjs";
import '../../../codemode/src/codemode/codemode.mjs';
import '../../../codemode/src/codemode/openapi/runtime.mjs';
import '../../../codemode/src/codemode/tool-error.mjs';
import { decodeCodeResult } from '../../../schema/src/automation.mjs';
import { Service as Service$1 } from '../agent.mjs';
import { services } from '../codemode/tool.mjs';
import { Service, Unattended } from '../permission.mjs';
import { awaitActivation } from '../plugin/service.mjs';
import { Service as Service$2 } from '../tool.mjs';
import { Service as Service$3 } from '../tool/mcp.mjs';
import { matchesAuthor } from './author.mjs';
import { fnUntraced, map, timeoutOption, result, forEach, provideService, void as void_, fromResult, fail, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { isFailure, fail as fail$1, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { fromRules, scopedRules } from '../permission/policy.mjs';
import { dedupe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Array.mjs';
import { scanProgram as scanProgram$1 } from '../../../codemode/src/codemode/scan.mjs';

const TIMEOUT_MS = 3e4;
const MAX_OUTPUT_BYTES = 32 * 1024;
const CODE_LIMITS = {
  timeoutMs: TIMEOUT_MS,
  maxOutputBytes: MAX_OUTPUT_BYTES
};
function boundedOutput(text) {
  if (Buffer.byteLength(text) <= MAX_OUTPUT_BYTES) return text;
  const { read } = new TextEncoder().encodeInto(text, new Uint8Array(MAX_OUTPUT_BYTES - Buffer.byteLength("…")));
  return text.slice(0, read) + "…";
}
function handoffOutput(delivery, logs) {
  return boundedOutput(logs === void 0 ? delivery : `${delivery}
${logs}`);
}
const FORBIDDEN_TOOLS = /* @__PURE__ */ new Set([
  "automation.create",
  "automation.pause",
  "automation.resume",
  "automation.delete",
  "opencode.session.move"
]);
const scans = /* @__PURE__ */ new Map();
function scan(code) {
  const cached = scans.get(code);
  if (cached) return cached;
  const scanned = scanProgram(code);
  if (scans.size === 16) for (const oldest of scans.keys().take(1)) scans.delete(oldest);
  scans.set(code, scanned);
  return scanned;
}
function scanProgram(code) {
  const scanned = scanProgram$1(code, ["fetch", "Bun"], ["slice"]);
  if (isFailure(scanned)) return fail$1(scanned.failure.message);
  const forbidden = scanned.success.tools.find((path) => FORBIDDEN_TOOLS.has(path));
  if (forbidden !== void 0) return fail$1(`Tool ${forbidden} cannot be used inside an automation`);
  return succeed({ tools: scanned.success.tools, actions: extensionActions(scanned.success) });
}
const authorize = fnUntraced(function* (session, name, trigger, action, invocation) {
  const scanned = yield* fromResult(scan(action.code));
  yield* awaitActivation;
  const permission = yield* Service;
  const agents = yield* Service$1;
  const agent = yield* agents.select(session.agent);
  if (invocation && !matchesAuthor(session, agent.info, invocation))
    return yield* fail("Create the automation with the session's current agent");
  const actions = (yield* resolveCapabilities(scanned).pipe(
    mapError(({ path }) => `Unknown Code Mode tool: ${path}`)
  )).actions;
  const policy = fromRules(agent.info?.permissions ?? [], session.permissions ?? []);
  const request = (item) => ({
    action: item,
    resources: dedupe([
      "*",
      ...scopedRules(policy, item).flatMap((rule) => rule.effect === "ask" ? [rule.resource] : [])
    ]),
    ...invocation ?? { sessionID: session.id, agent: agent.id }
  });
  const all = ["execute", ...actions];
  yield* forEach(all, (item) => permission.assertNotDenied(request(item)), { discard: true });
  const allowed = yield* forEach(actions, (item) => permission.allows(request(item)));
  yield* forEach(
    allowed.every(Boolean) ? all : actions,
    (item) => permission.assert({
      ...request(item),
      // No `save`: "always" would save a project-wide allow, while runs are allowed through Unattended.
      metadata: { automation: name, trigger, unattended: true, code: action.code, tools: [...scanned.tools] }
    }),
    { discard: true }
  );
});
const bunFileReadMembers = /* @__PURE__ */ new Set([
  "name",
  "type",
  "size",
  "lastModified",
  "text",
  "json",
  "bytes",
  "arrayBuffer",
  "exists",
  "stat"
]);
const resolveCapabilities = fnUntraced(function* (scanned) {
  const tools = yield* Service$2;
  const actions = /* @__PURE__ */ new Set();
  if (scanned.tools.length > 0) {
    const mcp = yield* Service$3;
    yield* mcp.flush;
    const selected = yield* tools.codeModeTools(scanned.tools);
    for (const path of scanned.tools) {
      const tool = selected.get(path);
      if (!tool) return yield* fail({ path });
      actions.add(tool.options?.permission ?? tool.id);
    }
  }
  for (const action of scanned.actions) actions.add(action);
  return { tools, actions: [...actions] };
});
function extensionActions(scanned) {
  const actions = /* @__PURE__ */ new Set();
  if (scanned.globals.has("fetch")) actions.add("webfetch");
  const bun = scanned.globals.get("Bun") ?? [];
  if (scanned.modules.has("bun") || bun.some((use) => use.member === void 0)) {
    actions.add("read");
    actions.add("edit");
    actions.add("external_directory");
  }
  for (const use of bun) {
    if (use.member === "file" || use.member === "Glob") actions.add("read");
    if (use.member === "write" || use.member === "file" && Iterator.from(use.resultMembers).some((member) => !bunFileReadMembers.has(member ?? "")))
      actions.add("edit");
    if (use.member === "file" || use.member === "Glob" || use.member === "write") actions.add("external_directory");
  }
  return actions;
}
const run = fnUntraced(
  function* (session, action, input) {
    yield* awaitActivation;
    const permission = yield* Service;
    const agents = yield* Service$1;
    const agent = yield* agents.select(session.agent);
    if (!agent.info) return { ok: false, error: `Agent not found: ${agent.id}` };
    const scanned = scan(action.code);
    if (isFailure(scanned)) return { ok: false, error: scanned.failure };
    const resolved = yield* result(resolveCapabilities(scanned.success));
    if (isFailure(resolved))
      return { ok: false, error: `${resolved.failure.path} unavailable`, unavailable: true };
    const actions = ["execute", ...resolved.success.actions];
    const policy = fromRules(agent.info.permissions, session.permissions ?? []);
    const unattended = actions.flatMap((item) => [
      { action: item, resource: "*", effect: "allow" },
      ...scopedRules(policy, item)
    ]);
    const notDenied = yield* forEach(
      actions,
      (item) => permission.assertNotDenied({ action: item, resources: ["*"], sessionID: session.id, agent: agent.id }),
      { discard: true }
    ).pipe(provideService(Unattended, unattended), result);
    if (isFailure(notDenied)) return { ok: false, error: notDenied.failure.message };
    const bindings = {
      state: input.state,
      now: input.now,
      runs: input.runs,
      args: action.args ?? null,
      ...input.event && { event: input.event }
    };
    const result$1 = yield* resolved.success.tools.check({
      code: action.code,
      tools: scanned.success.tools,
      bindings: { ...bindings, input: bindings },
      policy,
      limits: CODE_LIMITS,
      services: yield* services,
      context: {
        sessionID: session.id,
        agent: agent.id,
        messageID: input.messageID,
        progress: () => void_,
        automation: { id: input.automationID }
      }
    }).pipe(provideService(Unattended, unattended));
    const output = result$1.logs?.length ? boundedOutput(result$1.logs.join("\n")) : void 0;
    if (!result$1.ok) return { ok: false, error: result$1.error.message, output };
    const decoded = decodeCodeResult(result$1.value);
    if (isFailure(decoded)) {
      return {
        ok: false,
        error: `An automation must return nothing or { state?, done?, send? }: ${decoded.failure}`,
        output
      };
    }
    return { ok: true, ...decoded.success, output };
  },
  timeoutOption(TIMEOUT_MS),
  map(
    (result) => isSome(result) ? result.value : { ok: false, error: `Timed out after ${TIMEOUT_MS}ms` }
  )
);

export { TIMEOUT_MS, authorize, boundedOutput, handoffOutput, run };
