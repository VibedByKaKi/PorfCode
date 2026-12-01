import * as ToolInputRepairPlugin from "./tool-input-repair.mjs";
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
import { define } from '../../../plugin/src/effect/plugin.mjs';
import '../../../codemode/src/codemode/codemode.mjs';
import '../../../codemode/src/codemode/openapi/runtime.mjs';
import '../../../codemode/src/codemode/tool-error.mjs';
import { isRecord } from '../../../util/src/record.mjs';
import { qualifiedName } from '../codemode/tool.mjs';
import { definition, normalizeContent } from '../tool/runtime.mjs';
import { toolExpression } from '../../../codemode/src/codemode/tool-runtime.mjs';
import { decodeUnknownOption, fromJsonString, Unknown } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { gen, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isObject } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Predicate.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const decodeJson = decodeUnknownOption(fromJsonString(Unknown));
const maxDepth = 6;
const aliases = /* @__PURE__ */ new Map([
  ["bash", "shell"],
  ["Bash", "shell"]
]);
const Plugin = define({
  id: "opencode.tool.input.repair",
  effect: (ctx) => gen(function* () {
    const notes = /* @__PURE__ */ new WeakMap();
    yield* ctx.tool.hook(
      "execute.before",
      (event) => gen(function* () {
        if (event.tool === "execute") return;
        const tools = event.info ? [] : yield* ctx.tool.list();
        const alias = aliases.get(event.tool);
        const aliased = alias === void 0 ? void 0 : tools.find((tool2) => tool2.id === alias);
        const target = aliased ?? tools.find((tool2) => tool2.id === event.tool || qualifiedName(tool2) === event.tool);
        const tool = event.info ?? target;
        if (!tool) return;
        const called = event.tool;
        if (aliased) event.tool = aliased.id;
        const schema = definition(tool, event.codemode).inputSchema;
        if (schema.type === "object") event.input = repair(event.input, schema, schema, 0);
        if (!target || !isRecord(event.input)) return;
        const input = { ...event.input };
        event.input = input;
        notes.set(input, {
          called,
          tool: target.id,
          expression: toolExpression(qualifiedName(target)),
          aliased: aliased !== void 0
        });
      })
    );
    yield* ctx.tool.hook(
      "execute.after",
      (event) => sync(() => {
        const call = isRecord(event.input) ? notes.get(event.input) : void 0;
        if (call === void 0) return;
        const inProgram = event.codemode;
        if (!inProgram && !call.aliased) return;
        const note = `<tool-repair>
${!inProgram ? `There is no "${call.called}" tool, so this ran as "${call.tool}". Call "${call.tool}" next time.` : call.aliased ? `There is no "${call.called}" tool, so this ran inside execute as ${call.expression}(input). Call it there next time.` : `${call.called} is a Code Mode tool, so this ran inside execute as ${call.expression}(input). Call it there next time.`}
</tool-repair>`;
        if (event.status === "error") {
          event.error = new ToolFailure({
            message: `${note}

${event.error.message}`,
            error: event.error.error,
            metadata: event.error.metadata
          });
          return;
        }
        event.result = {
          ...event.result,
          content: [{ type: "text", text: note }, ...normalizeContent(event.result.content, event.result.output)]
        };
      })
    );
  })
});
function repair(value, schema, root, depth) {
  if (depth > maxDepth) return value;
  if (typeof schema.$ref === "string") {
    const definitions = /^#\/\$defs\/[^/]+$/.test(schema.$ref) ? root.$defs : /^#\/definitions\/[^/]+$/.test(schema.$ref) ? root.definitions : void 0;
    if (!isObject(definitions)) return value;
    const target = Object.fromEntries(
      Object.entries(definitions).filter(
        (entry) => isObject(entry[1])
      )
    )[schema.$ref.slice(schema.$ref.lastIndexOf("/") + 1).replaceAll("~1", "/").replaceAll("~0", "~")];
    return target ? repair(value, target, root, depth + 1) : value;
  }
  if (Array.isArray(schema.type)) {
    if (value === null && schema.type.includes("null")) return value;
    if (schema.type.includes(typeof value)) return value;
    const types = schema.type.filter((type) => type !== "null");
    return types.length === 1 ? repair(value, { ...schema, type: types[0] }, root, depth + 1) : value;
  }
  if (schema.type === void 0) {
    if (Array.isArray(schema.anyOf) && Array.isArray(schema.oneOf)) return value;
    const branches = Array.isArray(schema.anyOf) ? schema.anyOf : schema.oneOf;
    if (!Array.isArray(branches) || value === null) return value;
    if (branches.some((branch) => !isObject(branch) || branch.type === typeof value)) return value;
    const candidates = branches.filter((branch) => isObject(branch) && branch.type !== "null");
    return candidates.length === 1 ? repair(value, candidates[0], root, depth + 1) : value;
  }
  if (schema.type === "number" || schema.type === "integer") {
    if (typeof value !== "string" || value.trim() === "") return value;
    const parsed = Number(value);
    return Number.isFinite(parsed) && (schema.type !== "integer" || Number.isSafeInteger(parsed)) ? parsed : value;
  }
  if (schema.type === "boolean") return value === "true" ? true : value === "false" ? false : value;
  if (schema.type === "object") return repairObject(value, schema, root, depth);
  if (schema.type === "array") return repairArray(value, schema, root, depth);
  return value;
}
function repairObject(value, schema, root, depth) {
  const parsed = typeof value === "string" ? getOrUndefined(decodeJson(value)) : value;
  if (!isObject(parsed)) return value;
  const properties = isObject(schema.properties) ? schema.properties : {};
  const required = Array.isArray(schema.required) ? schema.required : [];
  const missing = required.some((key) => !Object.hasOwn(parsed, key));
  const patterned = isObject(schema.patternProperties);
  const composed = Array.isArray(schema.allOf) || Array.isArray(schema.anyOf) || Array.isArray(schema.oneOf);
  return Object.keys(parsed).reduce((result, key) => {
    const current = result[key];
    const declared = Object.hasOwn(properties, key);
    const property = declared ? properties[key] : !patterned ? schema.additionalProperties : void 0;
    if (!declared && schema.additionalProperties === false && !patterned && !composed && !missing) {
      const next = { ...result };
      delete next[key];
      return next;
    }
    if (!isObject(property)) return result;
    const plain = typeof property.type === "string" && property.type !== "null" && !composed && ["anyOf", "oneOf", "allOf", "enum", "const", "$ref", "nullable"].every((keyword) => !(keyword in property));
    const placeholder = isObject(current) && Object.keys(current).length === 0 && property.type !== "object";
    if (declared && !required.includes(key) && plain && (current === null || placeholder)) {
      const next = { ...result };
      delete next[key];
      return next;
    }
    const repaired = repair(current, property, root, depth + 1);
    return repaired === current ? result : { ...result, [key]: repaired };
  }, parsed);
}
function repairArray(value, schema, root, depth) {
  const parsed = typeof value === "string" ? getOrUndefined(decodeJson(value)) : value;
  const tuple = Array.isArray(schema.prefixItems) ? schema.prefixItems : Array.isArray(schema.items) ? schema.items : void 0;
  if (Array.isArray(parsed)) {
    const repaired2 = parsed.map((item, index) => {
      const member = tuple ? tuple[index] ?? (Array.isArray(schema.prefixItems) ? schema.items : schema.additionalItems) : schema.items;
      return isObject(member) ? repair(item, member, root, depth + 1) : item;
    });
    return repaired2.every((item, index) => item === parsed[index]) ? parsed : repaired2;
  }
  if (tuple || !isObject(schema.items)) return value;
  const repaired = repair(value, schema.items, root, depth + 1);
  const type = schema.items.type;
  const compatible = type === "object" ? isObject(repaired) : type === "array" ? Array.isArray(repaired) : type === "integer" ? typeof repaired === "number" && Number.isSafeInteger(repaired) : type === "number" ? typeof repaired === "number" && Number.isFinite(repaired) : (type === "string" || type === "boolean") && typeof repaired === type;
  return compatible ? [repaired] : value;
}

export { Plugin };
