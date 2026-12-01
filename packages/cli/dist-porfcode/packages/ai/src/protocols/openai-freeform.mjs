import * as OpenAIFreeform from "./openai-freeform.mjs";
import '../schema/ids.mjs';
import { JsonSchema } from '../schema/options.mjs';
import { ToolDefinition } from '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { flattenTools } from './shared.mjs';
import { append } from './utils/tool-stream.mjs';
import { toolsUpdate } from '../tool-updates.mjs';
import { encodeJson } from '../utils/json.mjs';
import { isRecord } from '../utils/record.mjs';
import { is, decodeUnknownOption, fromJsonString, Record, Unknown, String as String$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const PREFIX = "// @options:";
const resolve = (tool, formats = []) => {
  const field2 = ToolDefinition.freeformField(tool.inputSchema, tool.freeform);
  if (tool.freeform === void 0 || tool.native !== void 0 || field2 === void 0) return void 0;
  if (!formats.includes(tool.freeform.type)) return void 0;
  const lark = formats.includes("lark");
  const required = Array.isArray(tool.inputSchema.required) ? tool.inputSchema.required : [];
  const fields = Object.entries(is(JsonSchema)(tool.inputSchema.properties) ? tool.inputSchema.properties : {}).filter(([name]) => name !== field2).map(([name, schema]) => ({
    name,
    schema: is(JsonSchema)(schema) ? schema : {},
    required: required.includes(name)
  }));
  if (fields.length === 0) return { field: field2, format: tool.freeform };
  const rules = fields.flatMap((item) => valueRule(item.schema) ?? []);
  if (rules.length !== fields.length || !lark && tool.freeform.type !== "text") return void 0;
  return {
    field: field2,
    format: tool.freeform,
    options: {
      fields,
      description: describe(field2, fields),
      grammar: lark ? lineGrammar(fields, rules, tool.freeform) : void 0
    }
  };
};
const lineGrammar = (fields, rules, format) => {
  const body = format.type === "text" ? "ff_body" : "fb_start";
  const plain = format.type === "text" ? "ff_plain" : body;
  return [
    `start: ff_line ${body}${fields.some((item) => item.required) ? "" : ` | ${plain}`}`,
    `ff_line: ${larkString(PREFIX)} " "* "{" " "* ff_pair (" "* "," " "* ff_pair)* " "* "}" "\\n"`,
    `ff_pair: ${fields.map((item, index) => `${larkString(encodeJson(item.name))} " "* ":" " "* ${rules[index]}`).join(" | ")}`,
    ...format.type === "text" ? ["ff_body: /[\\s\\S]+/", `ff_plain: /${notStartingWith(PREFIX)}/`] : format.type === "regex" ? [`fb_start: /${format.pattern.replace(/\\?\//g, "\\/")}/`] : [format.grammar.replace(/^([ \t]*)start([ \t]*:)/m, "$1fb_start$2")]
  ].join("\n");
};
const valueRule = (schema) => {
  if (Array.isArray(schema.enum))
    return schema.enum.length === 0 ? void 0 : `(${schema.enum.map((item) => larkString(encodeJson(item))).join(" | ")})`;
  if (schema.type === "boolean") return '("true" | "false")';
  if (schema.type === "number") return "/-?(?:0|[1-9][0-9]*)(?:\\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/";
  if (schema.type === "string") return '/"(?:[^"\\\\\\x00-\\x1f]|\\\\["\\\\\\/bfnrt]|\\\\u[0-9a-fA-F]{4})*"/';
  if (schema.type !== "integer") return void 0;
  const lowest = minimum(schema);
  if (lowest >= 1) return "/[1-9][0-9]*/";
  return lowest >= 0 ? "/0|[1-9][0-9]*/" : "/-?(?:0|[1-9][0-9]*)/";
};
const minimum = (schema) => Math.max(
  typeof schema.minimum === "number" ? schema.minimum : -Infinity,
  typeof schema.exclusiveMinimum === "number" ? schema.exclusiveMinimum + 1 : -Infinity
);
const describe = (field2, fields) => {
  const required = fields.filter((item) => item.required);
  const example = required.length > 0 ? required : [fields.find((item) => item.schema.type === "boolean") ?? fields[0]];
  return [
    required.length === 0 ? `To set the parameters below, start with a \`${PREFIX}\` line holding a JSON object of them, then write \`${field2}\` from the next line. Leave the line out to use the defaults.` : `Start with a \`${PREFIX}\` line holding a JSON object of the parameters below, then write \`${field2}\` from the next line.`,
    ...fields.map(
      (item) => `- \`${item.name}\` (${Array.isArray(item.schema.enum) ? `one of ${item.schema.enum.map((value) => encodeJson(value)).join(", ")}` : String(item.schema.type)}${item.required ? ", required" : ""})${typeof item.schema.description === "string" ? `: ${item.schema.description}` : ""}`
    ),
    "For example:",
    `${PREFIX} {${example.map((item) => `${encodeJson(item.name)}: ${encodeJson(sample(item.schema))}`).join(", ")}}`,
    `<${field2}>`
  ].join("\n");
};
const sample = (schema) => {
  if (Array.isArray(schema.enum)) return schema.enum[0];
  if (schema.type === "boolean") return true;
  if (schema.type === "string") return "...";
  return Math.max(1, minimum(schema));
};
const larkString = (text) => JSON.stringify(text);
const notStartingWith = (prefix) => {
  const chars = [...prefix];
  const head = (end) => chars.slice(0, end).map(escapeRegex).join("");
  const differs = chars.map((char, index) => `${head(index)}[^${escapeClass(char)}]`);
  const shorter = chars.slice(1).map((_, index) => head(index + 1));
  return [`(?:${differs.join("|")})[\\s\\S]*`, ...shorter].join("|");
};
const escapeRegex = (char) => char.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
const escapeClass = (char) => char.replace(/[\\\]^\-/]/g, "\\$&");
const tools = (request) => {
  const formats = request.model.capabilities?.tools?.freeform;
  const added = request.messages.flatMap((message) => toolsUpdate(message)?.add ?? []);
  return new Map(
    flattenTools([...request.tools, ...added]).flatMap((tool) => {
      const custom = resolve(tool, formats);
      return custom ? [[tool.name, custom]] : [];
    })
  );
};
const grammar = (custom) => {
  if (custom.options)
    return custom.options.grammar === void 0 ? void 0 : { syntax: "lark", definition: custom.options.grammar };
  const format = custom.format;
  if (format.type === "text") return void 0;
  return { syntax: format.type, definition: format.type === "regex" ? format.pattern : format.grammar };
};
const description = (tool, custom) => custom.options ? `${tool.description}

${custom.options.description}` : tool.description;
const toRaw = (custom, input, header) => {
  const value = isRecord(input) ? input[custom.field] : void 0;
  if (typeof value !== "string" || !isRecord(input)) return encodeJson(input ?? {});
  const fields = custom.options?.fields ?? [];
  const options = encodeJson(pick(fields, input));
  if (options === "{}") return value;
  const saved = typeof header === "string" ? getOrUndefined(decodeLine(header)) : void 0;
  const same = saved !== void 0 && encodeJson(pick(fields, saved)) === options;
  return `${same ? header : `${PREFIX} ${options}`}
${value}`;
};
const pick = (fields, input) => Object.fromEntries(fields.flatMap((item) => input[item.name] === void 0 ? [] : [[item.name, input[item.name]]]));
const parse = (custom, raw) => {
  const end = raw.indexOf("\n");
  if (!custom?.options || !raw.startsWith(PREFIX) || end === -1) return { input: encodeJson({ [field(custom)]: raw }) };
  const header = raw.slice(0, end);
  const options = getOrUndefined(decodeLine(header));
  if (options === void 0) return { input: raw };
  return { input: encodeJson({ ...options, [custom.field]: raw.slice(end + 1) }), header };
};
const decodeLine = (header) => decodeArguments(header.slice(PREFIX.length));
const field = (custom) => custom?.field ?? "input";
const streamStart = (custom, raw = "") => `{${encodeJson(field(custom))}:"${streamDelta(raw)}`;
const streamDelta = (raw) => encodeJson(raw).slice(1, -1);
const STREAM_END = '"}';
const decodeArguments = decodeUnknownOption(fromJsonString(Record(String$1, Unknown)));
const close = (tools2, keys, custom, metadataKey, final) => [...keys].reduce(
  (result, key) => {
    const pending = result.tools[key];
    if (!pending) return result;
    const definition = custom.get(pending.name);
    const streamed = getOrUndefined(decodeArguments(`${pending.input}${STREAM_END}`))?.[field(definition)];
    if (final !== void 0 && streamed !== final)
      return {
        tools: { ...result.tools, [key]: settle(pending, definition, metadataKey, final) },
        events: result.events
      };
    const appended = append(result.tools, key, STREAM_END);
    if (!appended) return result;
    return {
      tools: typeof streamed === "string" ? { ...appended.tools, [key]: settle(appended.tool, definition, metadataKey, streamed) } : appended.tools,
      events: [...result.events, ...appended.events]
    };
  },
  { tools: tools2, events: [] }
);
const settle = (tool, custom, metadataKey, raw) => {
  const parsed = parse(custom, raw);
  if (parsed.header === void 0) return { ...tool, input: parsed.input };
  return {
    ...tool,
    input: parsed.input,
    providerMetadata: {
      ...tool.providerMetadata,
      [metadataKey]: { ...tool.providerMetadata?.[metadataKey], header: parsed.header }
    }
  };
};
const metadata = (itemId, custom) => custom ? { itemId, custom: true } : { itemId };
const keepsItemID = (providerMetadata, key, custom) => providerMetadata?.[key]?.custom === true === custom;

export { PREFIX, close, description, grammar, keepsItemID, metadata, parse, resolve, streamDelta, streamStart, toRaw, tools };
