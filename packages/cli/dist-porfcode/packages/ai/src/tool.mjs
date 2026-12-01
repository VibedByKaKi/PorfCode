export { ToolFailure } from './schema/errors.mjs';
import { ToolEntry, ToolDefinition, ToolOutput } from './schema/messages.mjs';
import { isRecord } from './utils/record.mjs';
import { isSchema, encodeEffect, decodeUnknownEffect, toJsonSchemaDocument, SchemaError, Unknown } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { succeed, try as try_, flatMap, tryPromise, fail } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Composite, InvalidValue, Pointer } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaIssue.mjs';

const tool = (config) => build(config, config.execute);
function build(config, execute) {
  const result = {
    name: config.name,
    description: config.description,
    input: config.input,
    output: config.output,
    execute,
    toModelOutput: config.toModelOutput,
    freeform: config.freeform
  };
  compiled(result);
  return result;
}
const compiledTools = /* @__PURE__ */ new WeakMap();
const compiled = (tool2) => {
  const cached = compiledTools.get(tool2);
  if (cached) return cached;
  const next = compile(tool2);
  compiledTools.set(tool2, next);
  return next;
};
const isTool = (item) => "input" in item;
const toEntry = (item) => isTool(item) ? compiled(item).definition : ToolEntry.make(item);
const project = (tool2, input, id, output) => ToolOutput.make(
  output,
  tool2.toModelOutput?.({ id, input, output }) ?? (typeof output === "string" ? [{ type: "text", text: output }] : [])
);
const compile = (tool2) => {
  const input = tool2.input;
  const output = tool2.output;
  const outputSchema = isSchema(output) ? toJsonSchema(output) : isStandardSchema(output) ? standardJsonSchema(tool2.name, "output", output) : output;
  if (!isSchema(input) && !isStandardSchema(input))
    return {
      decode: succeed,
      encode: succeed,
      legacyResult: tool2.toModelOutput === void 0,
      definition: definition({
        name: tool2.name,
        description: tool2.description,
        inputSchema: input,
        outputSchema,
        freeform: tool2.freeform
      })
    };
  return {
    decode: isSchema(input) ? decodeUnknownEffect(input) : validate(input),
    encode: isSchema(output) ? encodeEffect(output) : isStandardSchema(output) ? validate(output) : (value) => succeed(value ?? null),
    legacyResult: false,
    definition: definition({
      name: tool2.name,
      description: tool2.description,
      inputSchema: isSchema(input) ? emptyInputJsonSchema(input) ?? toJsonSchema(input) : standardJsonSchema(tool2.name, "input", input),
      outputSchema,
      freeform: tool2.freeform
    })
  };
};
const emptyInputJsonSchema = (schema) => {
  const { not, ...rest } = toJsonSchemaDocument(schema, { referencePolicy: () => void 0 }).schema;
  if (!isRecord(not) || not.type !== "null" || Object.keys(not).length !== 1) return void 0;
  if (!Object.keys(rest).every((key) => annotationKeywords.has(key))) return void 0;
  return { ...rest, type: "object", properties: {}, additionalProperties: false };
};
const definition = (input) => {
  if (input.freeform !== void 0 && ToolDefinition.freeformField(input.inputSchema, input.freeform) === void 0)
    throw new Error(
      input.freeform.field === void 0 ? "A freeform tool needs exactly one parameter, a required string" : `A freeform tool's \`${input.freeform.field}\` parameter must be a required string`
    );
  return new ToolDefinition(input);
};
const annotationKeywords = /* @__PURE__ */ new Set(["title", "description", "default", "examples", "readOnly", "writeOnly"]);
const toJsonSchema = (schema) => {
  const document = toJsonSchemaDocument(schema, { onExcessProperty: "error" });
  if (Object.keys(document.definitions).length === 0) return document.schema;
  return { ...document.schema, $defs: document.definitions };
};
const isStandardSchema = (value) => (typeof value === "object" || typeof value === "function") && value !== null && "~standard" in value;
const validate = (schema) => (value) => try_({ try: () => schema["~standard"].validate(value), catch: thrownError }).pipe(
  flatMap(
    (result) => result instanceof Promise ? tryPromise({ try: () => result, catch: thrownError }) : succeed(result)
  ),
  flatMap(
    (result) => result.issues === void 0 ? succeed(result.value) : fail(
      new SchemaError(new Composite(Unknown.ast, toIssues(result.issues), value))
    )
  )
);
const thrownError = (error) => new SchemaError(
  new InvalidValue({ message: error instanceof Error ? error.message : String(error) })
);
const toIssues = (issues) => {
  const [first = new InvalidValue({ message: "Invalid value" }), ...rest] = issues.map(toIssue);
  return [first, ...rest];
};
const toIssue = (issue) => {
  const leaf = new InvalidValue({ message: issue.message });
  if (issue.path === void 0 || issue.path.length === 0) return leaf;
  return new Pointer(
    issue.path.map((segment) => typeof segment === "object" ? segment.key : segment),
    leaf
  );
};
const hasJsonSchema = (schema) => "jsonSchema" in schema["~standard"];
const standardJsonSchema = (name, direction, schema) => {
  if (!hasJsonSchema(schema))
    throw new Error(
      `Tool \`${name}\`'s ${schema["~standard"].vendor} ${direction} schema can't produce JSON Schema. Use a schema that implements Standard JSON Schema (https://standardschema.dev/json-schema), such as a Valibot schema wrapped with \`toStandardJsonSchema\` from @valibot/to-json-schema.`
    );
  const { $schema, ...rest } = convert(name, direction, schema);
  return rest;
};
const convert = (name, direction, schema) => {
  try {
    return schema["~standard"].jsonSchema[direction]({ target: "draft-2020-12" });
  } catch (error) {
    throw new Error(
      `Tool \`${name}\`'s ${schema["~standard"].vendor} ${direction} schema can't be converted to JSON Schema: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error }
    );
  }
};

export { build, compiled, emptyInputJsonSchema, isTool, project, toEntry, tool };
