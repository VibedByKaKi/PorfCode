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
import { emptyInputJsonSchema } from '../../../ai/src/tool.mjs';
import '../../../ai/src/protocols/shared.mjs';
import '../../../ai/src/speech.mjs';
import '../../../ai/src/transcription.mjs';
import '../../../ai/src/video.mjs';
import '../../../ai/src/ai.mjs';
import '../../../ai/src/route/executor.mjs';
import '../../../ai/src/media.mjs';
import '../../../ai/src/generation.mjs';
import '../../../ai/src/provider-error.mjs';
import { isRecord } from '../../../util/src/record.mjs';
import { Error as Error$1 } from '../../../schema/src/tool.mjs';
import { BlockedError, CorrectedError } from '../permission.mjs';
import { $ZodType } from '../../../../node_modules/.bun/zod@4.6.7/node_modules/zod/v4/core/schemas.mjs';
import { toJSONSchema } from '../../../../node_modules/.bun/zod@4.6.7/node_modules/zod/v4/core/json-schema-processors.mjs';
import { try as try_, getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { fromSchemaDraft07, fromSchemaDraft2020_12 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/JsonSchema.mjs';
import { make, isSchema, encodeEffect, decodeUnknownEffect, Json, toJsonSchemaDocument } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fromJsonSchemaDocument } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaRepresentation.mjs';
import { gen, mapError, die, flatMap, succeed, match, try as try_$1, tryPromise } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { makeFormatterStandardSchemaV1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaIssue.mjs';
import { parseUriFragment } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/JsonPointer.mjs';

const formatEffectIssues = makeFormatterStandardSchemaV1();
const jsonSchemas = /* @__PURE__ */ new WeakMap();
const codecFor = (schema) => {
  if (jsonSchemas.has(schema)) return jsonSchemas.get(schema);
  const codec = try_(() => jsonSchema(schema)).pipe(getOrUndefined);
  jsonSchemas.set(schema, codec);
  return codec;
};
const codemodeOverrides = (tool, codemode) => codemode && typeof tool.options?.codemode === "object" && tool.options.codemode !== null ? tool.options.codemode : void 0;
const definition = (tool, codemode = false) => {
  const overrides = codemodeOverrides(tool, codemode);
  const output = overrides?.output ?? tool.output;
  return {
    type: "tool",
    name: effectiveName(tool),
    description: overrides?.description ?? tool.description,
    inputSchema: inputJsonSchema(overrides?.input ?? tool.input),
    ...tool.freeform && { freeform: tool.freeform },
    ...output === void 0 ? {} : { outputSchema: outputJsonSchema(output) }
  };
};
const execute = (tool, input, context) => gen(function* () {
  const overrides = codemodeOverrides(tool, context.codemode === true);
  const decoded = yield* decodeInput(tool, overrides?.input ?? tool.input, input);
  const result = yield* tool.execute(decoded, context).pipe(mapError(settleError));
  const outputSchema = overrides?.output ?? tool.output;
  if (outputSchema === void 0) {
    if ("output" in result) return yield* die(new Error("Tool result declared output without an output schema"));
    return {
      output: void 0,
      content: normalizeContent(result.content),
      ...result.metadata === void 0 ? {} : { metadata: result.metadata }
    };
  }
  if (!("output" in result)) return yield* new Error$1({ message: "Tool did not return its declared output" });
  const output = yield* encodeOutput(outputSchema, result.output);
  return {
    output,
    content: normalizeContent(result.content, output),
    ...result.metadata === void 0 ? {} : { metadata: result.metadata }
  };
});
const settleError = (error) => {
  const settlement = findSettlement(error);
  if (settlement) {
    const message = settlementMessage(settlement);
    if (error instanceof Error$1 && error.message === message) return error;
    return new Error$1({
      message,
      error: settlement,
      ...error instanceof Error$1 && error.metadata !== void 0 ? { metadata: error.metadata } : {}
    });
  }
  if (error instanceof Error$1) return error;
  return new Error$1({ message: error instanceof globalThis.Error ? error.message : String(error) });
};
const findSettlement = (error) => {
  if (error instanceof BlockedError || error instanceof CorrectedError) return error;
  if (error instanceof Error$1) return findSettlement(error.error);
};
const settlementMessage = (error) => {
  switch (error._tag) {
    case "Permission.BlockedError":
      return error.message;
    case "Permission.CorrectedError":
      return error.feedback;
  }
};
const decodeInput = (tool, schema, value) => gen(function* () {
  const result = yield* validateInput(schema, value);
  if (result.issues)
    return yield* new Error$1({ message: formatInputIssues(effectiveName(tool), result.issues, value) });
  return result.value;
});
const validateInput = (schema, value) => {
  if (isStandardSchema(schema)) return validateStandard(schema, value);
  return gen(function* () {
    const codec = isSchema(schema) ? schema : codecFor(schema);
    if (codec === void 0) return { value };
    return yield* decodeUnknownEffect(codec)(value, { errors: "all" }).pipe(
      match({
        onFailure: (error) => formatEffectIssues(error.issue),
        onSuccess: (value2) => ({ value: value2 })
      })
    );
  });
};
const formatInputIssues = (tool, issues, value) => {
  const details = issues.slice(0, 5).map((issue) => {
    const path = issue.path?.reduce((path2, segment) => {
      const key = typeof segment === "object" ? segment.key : segment;
      if (typeof key === "number") return `${path2}[${key}]`;
      return path2 === "" ? String(key) : `${path2}.${String(key)}`;
    }, "") || "root";
    return `- ${path}: ${issue.message}`;
  });
  if (issues.length > 5) details.push(`- ...and ${issues.length - 5} more ${issues.length === 6 ? "issue" : "issues"}`);
  return `Invalid arguments for tool "${tool}":
${details.join("\n")}

Arguments provided:
${JSON.stringify(value, null, 2)}

Update the arguments and call the tool again.`;
};
const jsonSchema = (schema) => {
  const draft = typeof schema.$schema === "string" && schema.$schema.includes("draft-07") || "definitions" in schema ? fromSchemaDraft07(schema) : fromSchemaDraft2020_12(schema);
  return make(fromJsonSchemaDocument(draft).ast);
};
const encodeOutput = (schema, value) => {
  if (isSchema(schema))
    return encodeEffect(schema)(value).pipe(
      mapError(
        (error) => new Error$1({ message: `Tool returned an invalid value for its output schema: ${error.message}` })
      )
    );
  if (isStandardSchema(schema))
    return validateStandard(schema, value).pipe(
      flatMap(
        (result) => result.issues ? new Error$1({
          message: `Tool returned an invalid value for its output schema: ${result.issues.map((issue) => issue.message).join(", ")}`
        }) : succeed(result.value)
      )
    );
  return decodeUnknownEffect(Json)(value).pipe(
    mapError(
      (error) => new Error$1({ message: `Tool returned a non-JSON value for its output schema: ${error.message}` })
    )
  );
};
const isStandardSchema = (schema) => (typeof schema === "object" || typeof schema === "function") && schema !== null && "~standard" in schema;
const isStandardJSONSchema = (schema) => "jsonSchema" in schema["~standard"];
const validateStandard = (schema, value) => gen(function* () {
  const result = yield* try_$1({ try: () => schema["~standard"].validate(value), catch: (error) => error });
  return result instanceof Promise ? yield* tryPromise({ try: () => result, catch: (error) => error }) : result;
}).pipe(
  match({
    onFailure: (error) => ({ issues: [{ message: error instanceof Error ? error.message : String(error) }] }),
    onSuccess: (result) => result
  })
);
const inputJsonSchemas = /* @__PURE__ */ new WeakMap();
const outputJsonSchemas = /* @__PURE__ */ new WeakMap();
const cached = (cache, schema, make) => {
  const hit = cache.get(schema);
  if (hit) return hit;
  const value = make();
  cache.set(schema, value);
  return value;
};
const inputJsonSchema = (schema) => {
  if (schema === void 0 || schema === null) return {};
  if (isStandardSchema(schema)) return cached(inputJsonSchemas, schema, () => standardJsonSchema(schema, "input"));
  if (!isSchema(schema)) return schema;
  return cached(inputJsonSchemas, schema, () => emptyInputJsonSchema(schema) ?? toJsonSchema(schema));
};
const outputJsonSchema = (schema) => {
  if (isStandardSchema(schema)) return cached(outputJsonSchemas, schema, () => standardJsonSchema(schema, "output"));
  return isSchema(schema) ? cached(outputJsonSchemas, schema, () => toJsonSchema(schema)) : schema;
};
const standardJsonSchema = (schema, io) => {
  if (isStandardJSONSchema(schema)) return schema["~standard"].jsonSchema[io]({ target: "draft-2020-12" });
  if (schema instanceof $ZodType) return toJSONSchema(schema, { target: "draft-2020-12", io });
  throw new Error(`Schema vendor "${schema["~standard"].vendor}" does not support JSON Schema conversion`);
};
const toJsonSchema = (schema) => {
  const document = toJsonSchemaDocument(schema, { onExcessProperty: "error" });
  const normalized = flattenAllOf(
    Object.keys(document.definitions).length === 0 ? document.schema : { ...document.schema, $defs: document.definitions }
  );
  return dropDefinitionsIfResolved(inlineLocalReferences(normalized));
};
const flattenAllOf = (value) => {
  if (Array.isArray(value)) return value.map(flattenAllOf);
  if (typeof value !== "object" || value === null) return value;
  const integer = "type" in value && value.type === "integer";
  const schema = Object.fromEntries(
    Object.entries(value).filter(
      ([key, item]) => !integer || !(key === "minimum" && item === Number.MIN_SAFE_INTEGER || key === "maximum" && item === Number.MAX_SAFE_INTEGER)
    ).map(([key, item]) => [key, flattenAllOf(item)])
  );
  if (!Array.isArray(schema.allOf) || !schema.allOf.every(isRecord) || !canFlattenAllOf(schema.allOf, schema))
    return schema;
  const { allOf, ...rest } = schema;
  return flattenAllOf({ ...Object.assign({}, ...allOf), ...rest });
};
const canFlattenAllOf = (allOf, parent) => {
  const keys = new Set(Object.keys(parent).filter((key) => key !== "allOf"));
  return allOf.every(
    (item) => Object.keys(item).every((key) => {
      if (keys.has(key)) return false;
      keys.add(key);
      return true;
    })
  );
};
const inlineLocalReferences = (value, definitions, seen = /* @__PURE__ */ new Set()) => {
  if (Array.isArray(value)) return value.map((item) => inlineLocalReferences(item, definitions, seen));
  if (!isRecord(value)) return value;
  const localDefinitions = definitions ?? (isRecord(value.$defs) ? value.$defs : void 0);
  if (typeof value.$ref === "string" && localDefinitions) {
    const tokens = parseUriFragment(value.$ref);
    const name = tokens?.length === 2 && tokens[0] === "$defs" ? tokens[1] : void 0;
    if (name && !seen.has(name)) {
      const target = localDefinitions[name];
      if (target) {
        const { $ref: _, ...rest } = value;
        const resolvedTarget = inlineLocalReferences(target, localDefinitions, new Set(seen).add(name));
        const resolvedSiblings = inlineLocalReferences(rest, localDefinitions, seen);
        if (!isRecord(resolvedTarget) || !isRecord(resolvedSiblings)) return resolvedTarget;
        if (canMergeRecords(resolvedTarget, resolvedSiblings)) return { ...resolvedTarget, ...resolvedSiblings };
        return { allOf: [resolvedTarget, resolvedSiblings] };
      }
    }
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, inlineLocalReferences(item, localDefinitions, seen)])
  );
};
const canMergeRecords = (left, right) => Object.keys(left).every((key) => !(key in right));
const dropDefinitionsIfResolved = (value) => {
  if (!isRecord(value) || hasLocalReference(value)) return value;
  const { $defs: _, ...rest } = value;
  return rest;
};
const hasLocalReference = (value) => {
  if (Array.isArray(value)) return value.some(hasLocalReference);
  if (!isRecord(value)) return false;
  if (typeof value.$ref === "string" && value.$ref.startsWith("#/$defs/")) return true;
  return Object.values(value).some(hasLocalReference);
};
const normalizeContent = (value, output) => {
  if (typeof value === "string") return [{ type: "text", text: value }];
  if (value !== void 0 && value.length > 0) return [...value];
  return [{ type: "text", text: stringify(output) }];
};
const stringify = (value) => {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
};
const normalizedName = (tool) => tool.name.replace(/[^a-zA-Z0-9_-]/g, "_");
const effectiveName = (tool) => tool.options?.namespace === void 0 ? normalizedName(tool) : `${tool.options.namespace.replaceAll(".", "_")}_${normalizedName(tool)}`;
const defaultCodeMode = (tool) => tool.options?.codemode !== false;
const toolFailure = (message) => (error) => error instanceof ToolFailure ? error : new ToolFailure({ message, error });

export { codecFor, defaultCodeMode, definition, effectiveName, execute, normalizeContent, normalizedName, stringify, toolFailure };
