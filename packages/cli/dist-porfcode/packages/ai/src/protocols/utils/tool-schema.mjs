import '../../schema/ids.mjs';
import '../../schema/options.mjs';
import { ToolDefinition } from '../../schema/messages.mjs';
import '../../schema/events.mjs';
import '../../schema/errors.mjs';
import { isRecord } from '../../utils/record.mjs';
import * as geminiJsonSchema from './gemini-json-schema.mjs';
import { normalize } from './gemini-json-schema.mjs';

const { SCHEMA_MAPS, VALUES, mapValues } = geminiJsonSchema;
const tupleItemsSchema = (items) => {
  const projected = items.map(moonshotNode);
  if (projected.length === 0) return {};
  if (projected.length === 1) return projected[0];
  return { anyOf: projected };
};
const enumType = (values) => {
  const types = [
    ...new Set(values.map((value) => value === null ? "null" : Array.isArray(value) ? "array" : typeof value))
  ];
  if (types.length === 1) return types[0];
  if (types.length === 2 && types.includes("null")) return [...types.filter((type) => type !== "null"), "null"];
  return void 0;
};
const moonshotNode = (schema) => {
  if (Array.isArray(schema)) return schema.map(moonshotNode);
  if (!isRecord(schema)) return schema;
  if (typeof schema.$ref === "string") return { $ref: schema.$ref };
  const type = schema.type === void 0 && Array.isArray(schema.enum) ? enumType(schema.enum) : void 0;
  return Object.fromEntries([
    ...type === void 0 ? [] : [["type", type]],
    ...Object.entries(schema).flatMap(([key, value]) => {
      if (VALUES.has(key)) return [[key, value]];
      if (SCHEMA_MAPS.has(key) && isRecord(value)) return [[key, mapValues(value, moonshotNode)]];
      if (key === "items") {
        if (Array.isArray(schema.prefixItems)) return [];
        if (Array.isArray(value)) return [[key, tupleItemsSchema(value)]];
      }
      if (key === "prefixItems") {
        if (!Array.isArray(value)) return "items" in schema ? [] : [["items", {}]];
        const rest = isRecord(schema.items) ? [schema.items] : Array.isArray(schema.items) ? schema.items : [];
        return [["items", tupleItemsSchema([...value, ...rest])]];
      }
      if (key === "unevaluatedItems") return [];
      return [[key, moonshotNode(value)]];
    })
  ]);
};
const moonshot = (schema) => {
  const projected = moonshotNode(schema);
  return isRecord(projected) ? projected : {};
};
const gemini = normalize;
const MODEL_NAMES = [
  [/gemini/i, "gemini"],
  [/kimi/i, "moonshot"]
];
const objectRoot = (schema) => {
  if ((schema.type === void 0 || schema.type === "object") && isRecord(schema.not) && schema.not.type === "null" && Object.keys(schema.not).length === 1)
    return { type: "object", ...Object.fromEntries(Object.entries(schema).filter(([key]) => key !== "not")) };
  if (schema.type !== void 0) return schema;
  if (Array.isArray(schema.anyOf) && schema.anyOf.some((branch) => isRecord(branch) && branch.type === "object" && Object.keys(branch).length === 1))
    return { type: "object", ...Object.fromEntries(Object.entries(schema).filter(([key]) => key !== "anyOf")) };
  return { type: "object", ...schema };
};
const modelCompatibility = (schema, model) => {
  const root = objectRoot(schema);
  switch (model.compatibility?.sanitizer ?? model.route.sanitizer ?? MODEL_NAMES.find(([name]) => name.test(model.id))?.[1]) {
    case "gemini":
      return gemini(root);
    case "moonshot":
      return moonshot(root);
    case "none":
    case void 0:
      return root;
  }
};
const tools = (entries, model) => entries.map(
  (tool) => tool.type === "tool" ? new ToolDefinition({ ...tool, inputSchema: modelCompatibility(tool.inputSchema, model) }) : { ...tool, tools: tools(tool.tools, model) }
);
const ToolSchemaProjection = {
  gemini,
  moonshot,
  tools
};

export { ToolSchemaProjection };
