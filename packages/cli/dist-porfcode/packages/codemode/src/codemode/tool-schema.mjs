import { isSchema, toJsonSchemaDocument, toType, decodeUnknownSync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { parseUriFragment } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/JsonPointer.mjs';

const isEffectSchema = (schema) => isSchema(schema);
const renderLiteral = (value) => JSON.stringify(value) ?? "unknown";
const identifierSegment = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const renderKey = (name) => identifierSegment.test(name) ? name : JSON.stringify(name);
const definitionName = (ref) => {
  const tokens = parseUriFragment(ref);
  return tokens?.length === 2 && (tokens[0] === "$defs" || tokens[0] === "definitions") ? tokens[1] : void 0;
};
const effectNumberSentinel = (schema) => schema.type === "string" && Array.isArray(schema.enum) && schema.enum.length > 0 && schema.enum.every((value) => value === "NaN" || value === "Infinity" || value === "-Infinity");
const annotationKeywords = /* @__PURE__ */ new Set(["title", "description", "default", "examples", "readOnly", "writeOnly"]);
const isEffectEmptyStruct = (schema) => schema.not?.type === "null" && Object.keys(schema.not).length === 1 && Object.keys(schema).every((key) => key === "not" || annotationKeywords.has(key));
const intersection = (members) => {
  const concrete = members.filter((member) => member !== "unknown");
  if (concrete.length === 0) return "unknown";
  if (concrete.length === 1) return concrete[0];
  return concrete.map((member) => member.includes(" | ") ? `(${member})` : member).join(" & ");
};
const MAX_RENDER_DEPTH = 8;
const hasUnresolvedRef = (schema, definitions) => {
  const clean = /* @__PURE__ */ new Set();
  let cycles = 0;
  const visit = (schema2, seen, visited) => {
    if (visited.has(schema2)) {
      cycles++;
      return false;
    }
    if (clean.has(schema2)) return false;
    const before = cycles;
    const nextVisited = /* @__PURE__ */ new Set([...visited, schema2]);
    if (schema2.$ref !== void 0) {
      const name = definitionName(schema2.$ref);
      if (name === void 0 || definitions[name] === void 0 || seen.has(name)) return true;
      if (visit(definitions[name], /* @__PURE__ */ new Set([...seen, name]), nextVisited)) return true;
    }
    const unresolved = [
      ...schema2.anyOf ?? [],
      ...schema2.oneOf ?? [],
      ...schema2.allOf ?? [],
      ...Object.values(schema2.properties ?? {}),
      ...schema2.items === void 0 ? [] : [schema2.items],
      ...typeof schema2.additionalProperties === "object" ? [schema2.additionalProperties] : []
    ].some((item) => visit(item, seen, nextVisited));
    if (!unresolved && cycles === before) clean.add(schema2);
    return unresolved;
  };
  return visit(schema, /* @__PURE__ */ new Set(), /* @__PURE__ */ new Set());
};
const docTags = (schema) => {
  const tags = [];
  if (schema.deprecated === true) tags.push("@deprecated");
  if (schema.default !== void 0) {
    try {
      const rendered = JSON.stringify(schema.default);
      if (rendered !== void 0) tags.push(`@default ${rendered}`);
    } catch {
    }
  }
  if (typeof schema.format === "string") tags.push(`@format ${schema.format}`);
  if (schema.type === "integer") tags.push("@integer");
  const integer = schema.type === "integer";
  if (typeof schema.minimum === "number" && !(integer && schema.minimum === Number.MIN_SAFE_INTEGER))
    tags.push(`@minimum ${schema.minimum}`);
  if (typeof schema.maximum === "number" && !(integer && schema.maximum === Number.MAX_SAFE_INTEGER))
    tags.push(`@maximum ${schema.maximum}`);
  if (typeof schema.exclusiveMinimum === "number") tags.push(`@exclusiveMinimum ${schema.exclusiveMinimum}`);
  if (typeof schema.exclusiveMaximum === "number") tags.push(`@exclusiveMaximum ${schema.exclusiveMaximum}`);
  if (typeof schema.multipleOf === "number") tags.push(`@multipleOf ${schema.multipleOf}`);
  if (typeof schema.minLength === "number") tags.push(`@minLength ${schema.minLength}`);
  if (typeof schema.maxLength === "number") tags.push(`@maxLength ${schema.maxLength}`);
  if (typeof schema.pattern === "string") tags.push(`@pattern ${schema.pattern}`);
  if (typeof schema.minItems === "number") tags.push(`@minItems ${schema.minItems}`);
  if (typeof schema.maxItems === "number") tags.push(`@maxItems ${schema.maxItems}`);
  if (schema.uniqueItems === true) tags.push("@uniqueItems true");
  return tags;
};
const docLines = (schema, width) => {
  const summary = docTags(schema).join(" ");
  const lines = (schema.description ?? "").split("\n").map((line) => line.replace(/\s+$/, ""));
  while (lines.length > 0 && lines[0].trim() === "") lines.shift();
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  const inline = lines.length === 1 ? `${lines[0]}${lines[0].endsWith(".") ? "" : "."} ${summary}` : summary;
  return summary && lines.length === 1 && !summary.includes("\n") && width + inline.length + 7 <= 120 ? [inline] : [...lines, ...summary ? summary.split("\n") : []];
};
const jsdoc = (schema, pad) => {
  const content = docLines(schema, pad.length);
  const types = typeof schema.type === "string" ? [schema.type] : schema.type ?? [];
  const append = (label, child) => {
    docLines(child, pad.length + label.length + 2).forEach((line, index) => {
      if (index === 0) {
        content.push(`${label}: ${line}`);
        return;
      }
      content.push(line ? `  ${line}` : "");
    });
  };
  if (types.includes("array") && schema.items) append("Each item", schema.items);
  if ((types.includes("object") || schema.properties) && typeof schema.additionalProperties === "object") {
    const label = Object.keys(schema.properties ?? {}).length > 0 ? "Each additional value" : "Each value";
    append(label, schema.additionalProperties);
  }
  if (content.length === 0) return "";
  const escaped = content.map((line) => line.replaceAll("*/", "* /"));
  if (escaped.length === 1 && pad.length + escaped[0].length + 7 <= 120) return `${pad}/** ${escaped[0]} */
`;
  const body = escaped.map((line) => `${pad} *${line === "" ? "" : ` ${line}`}`).join("\n");
  return `${pad}/**
${body}
${pad} */
`;
};
const renderSchema = (schema, ctx, depth = 0, seen = /* @__PURE__ */ new Set()) => {
  if (depth > MAX_RENDER_DEPTH) return "unknown";
  const nested = schema.definitions === void 0 && schema.$defs === void 0 ? ctx : { ...ctx, definitions: { ...ctx.definitions, ...schema.definitions ?? {}, ...schema.$defs ?? {} } };
  if (schema.$ref) {
    const name = definitionName(schema.$ref);
    if (!name || !nested.definitions[name] || seen.has(name)) return "unknown";
    return intersection([
      renderSchema(nested.definitions[name], nested, depth, /* @__PURE__ */ new Set([...seen, name])),
      renderSchema({ ...schema, $ref: void 0 }, nested, depth + 1, seen)
    ]);
  }
  if (schema.const !== void 0) return renderLiteral(schema.const);
  if (schema.enum) return schema.enum.map(renderLiteral).join(" | ");
  const listed = schema.anyOf ?? schema.oneOf;
  const alternatives = listed?.some((item) => item.type === "number") ? listed.filter((item) => !effectNumberSentinel(item)) : listed;
  if (alternatives) {
    if (alternatives.some((item) => item.type === "number") && alternatives.every((item) => item.type === "number" || effectNumberSentinel(item)))
      return "number";
    if (alternatives.length === 2 && alternatives[0]?.type === "object" && alternatives[0].properties === void 0 && alternatives[1]?.type === "array" && alternatives[1].items === void 0) {
      return "{}";
    }
    const members = alternatives.map((item) => renderSchema(item, nested, depth + 1, seen));
    if (members.some((member) => member === "unknown")) return "unknown";
    return intersection([
      members.join(" | "),
      renderSchema({ ...schema, anyOf: void 0, oneOf: void 0 }, nested, depth + 1, seen)
    ]);
  }
  if (schema.allOf) {
    if (schema.allOf.some((item) => hasUnresolvedRef(item, nested.definitions))) return "unknown";
    const members = schema.allOf.map((item) => renderSchema(item, nested, depth + 1, seen));
    return intersection([renderSchema({ ...schema, allOf: void 0 }, nested, depth + 1, seen), ...members]);
  }
  if (Array.isArray(schema.type)) {
    return schema.type.map((item) => renderSchema({ ...schema, type: item }, nested, depth + 1, seen)).join(" | ");
  }
  if (schema.type === "string") return "string";
  if (schema.type === "number" || schema.type === "integer") return "number";
  if (schema.type === "boolean") return "boolean";
  if (schema.type === "null") return "null";
  if (schema.type === "array") return `Array<${renderSchema(schema.items ?? {}, nested, depth + 1, seen)}>`;
  if (schema.type === "object" || schema.properties) {
    const required = new Set(schema.required ?? []);
    const properties = Object.entries(schema.properties ?? {});
    const additional = schema.additionalProperties;
    const indexType = additional && typeof additional === "object" ? renderSchema(additional, nested, depth + 1, seen) : void 0;
    const field = ([name, value]) => `${renderKey(name)}${required.has(name) ? "" : "?"}: ${renderSchema(value, nested, depth + 1, seen)}`;
    if (!ctx.pretty) {
      const fields = properties.map(field);
      if (indexType !== void 0) fields.push(`[key: string]: ${indexType}`);
      return fields.length === 0 ? "{}" : `{ ${fields.join("; ")} }`;
    }
    if (properties.length === 0 && indexType === void 0) return "{}";
    const pad = "  ".repeat(depth + 1);
    const lines = properties.map((entry) => `${jsdoc(entry[1], pad)}${pad}${field(entry)},`);
    if (indexType !== void 0) lines.push(`${pad}[key: string]: ${indexType},`);
    return `{
${lines.join("\n")}
${"  ".repeat(depth)}}`;
  }
  if (isEffectEmptyStruct(schema)) return "{}";
  return "unknown";
};
const toTypeScript = (schema, decoded = false, pretty = false) => {
  try {
    const document = toJsonSchemaDocument(decoded ? toType(schema) : schema, {
      onExcessProperty: "error"
    });
    return renderSchema(document.schema, { definitions: document.definitions, pretty });
  } catch {
    return "unknown";
  }
};
const jsonSchemaToTypeScript = (schema, pretty = false) => {
  try {
    return renderSchema(schema, { definitions: {}, pretty });
  } catch {
    return "unknown";
  }
};
const inputProperties = (tool) => {
  try {
    const schema = inputDocument(tool)?.schema;
    const required = new Set(schema?.required ?? []);
    return Object.entries(schema?.properties ?? {}).map(([name, value]) => ({
      name,
      description: typeof value.description === "string" ? value.description : void 0,
      required: required.has(name)
    }));
  } catch {
    return [];
  }
};
const stringParameter = (tool) => {
  if (!tool.freeform) return void 0;
  try {
    const document = inputDocument(tool);
    const fields = Object.entries(document?.schema.properties ?? {});
    if (document === void 0 || fields.length !== 1) return void 0;
    const [name, field] = fields[0];
    if (field.type !== "string" || !document.schema.required?.includes(name)) return void 0;
    const label = identifierSegment.test(name) ? name : "input";
    const type = renderSchema(field, { definitions: document.definitions, pretty: false });
    return { name, signature: `(${jsdoc(field, "").replace(/\n$/, " ")}${label}: ${type})` };
  } catch {
    return void 0;
  }
};
const inputDocument = (tool) => {
  const document = isEffectSchema(tool.input) ? toJsonSchemaDocument(tool.input, { onExcessProperty: "error" }) : {
    schema: tool.input,
    definitions: { ...tool.input.definitions ?? {}, ...tool.input.$defs ?? {} }
  };
  if (document.schema.$ref === void 0) return document;
  const name = definitionName(document.schema.$ref);
  const schema = name === void 0 ? void 0 : document.definitions[name];
  return schema && { schema, definitions: document.definitions };
};
const inputTypeScript = (tool, pretty = false) => isEffectSchema(tool.input) ? toTypeScript(tool.input, false, pretty) : jsonSchemaToTypeScript(tool.input, pretty);
const isEmptyInput = (tool) => isEffectSchema(tool.input) ? isEffectEmptyStruct(
  toJsonSchemaDocument(tool.input, { referencePolicy: () => void 0 }).schema
) : inputTypeScript(tool) === "{}";
const outputTypeScript = (tool, pretty = false) => tool.output === void 0 ? "void" : isEffectSchema(tool.output) ? toTypeScript(tool.output, true, pretty) : jsonSchemaToTypeScript(tool.output, pretty);
const decodeInput = (tool, value) => isEffectSchema(tool.input) ? decodeUnknownSync(tool.input)(value) : value;
const decodeOutput = (tool, value) => tool.output === void 0 ? void 0 : isEffectSchema(tool.output) ? decodeUnknownSync(tool.output)(value) : value;

export { decodeInput, decodeOutput, identifierSegment, inputProperties, inputTypeScript, isEmptyInput, jsonSchemaToTypeScript, outputTypeScript, stringParameter, toTypeScript };
