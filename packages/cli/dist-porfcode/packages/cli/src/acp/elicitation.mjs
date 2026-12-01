import * as ACPElicitation from "./elicitation.mjs";
import { Answer } from '../../../schema/src/form.mjs';
import { prefixTitle, toolCallID } from './child.mjs';
import { decodeSessionID } from './client.mjs';
import { isNone, none, getOrUndefined, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, Struct, Literals, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { uninterruptible, fnUntraced, catchTag, void as void_, catch as catch_, flatMap, ignore, logWarning, andThen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const QuestionKind = "question";
const ElicitedKind = Struct({ kind: Literals([QuestionKind, "websearch.provider"]) });
const Credential = /password|passphrase|secret|token|api[_ -]?key|credential|private[_ -]?key/i;
const ToolSource = Struct({ tool: Struct({ id: String }) });
const UnshownQuestionMessage = "The question couldn't be shown to the user in this client. Continue without an answer: make reasonable assumptions and state them, or ask the user in your reply if you can't proceed.";
function cancel(client, form, message) {
  return client.session.form.cancel({ sessionID: form.sessionID, formID: form.id, message }).pipe(
    catchTag(["FormAlreadySettledError", "FormNotFoundError"], () => void_),
    catch_(
      () => decodeSessionID(form.sessionID).pipe(
        flatMap((sessionID) => client.session.interrupt({ sessionID })),
        ignore
      )
    )
  );
}
function requestedSchema(form, capabilities) {
  if (!capabilities.formElicitation) return void 0;
  if (isNone(decodeUnknownOption(ElicitedKind)(form.metadata))) return void 0;
  const elicitedFields = form.fields.map(elicited);
  if (elicitedFields.some(collectsSecret)) return void 0;
  const fields = elicitedFields.filter((field) => field.type !== "external");
  if (fields.length !== form.fields.length || fields.some((field) => field.when?.length)) return void 0;
  if (fields.some((field) => field.hidden && field.required && field.default === void 0)) return void 0;
  const keys = new Set(fields.map((field) => field.key));
  const visible = fields.filter((field) => !field.hidden);
  if (!visible.every((field) => representable(field, keys))) return void 0;
  return {
    type: "object",
    properties: Object.fromEntries(visible.flatMap(properties)),
    required: visible.filter((field) => field.required).map((field) => field.key)
  };
}
function cancelUnshown(client, form) {
  return cancel(client, form, form.metadata?.kind === QuestionKind ? UnshownQuestionMessage : void 0).pipe(
    uninterruptible
  );
}
function answer(form, response) {
  if (response.action !== "accept") return void 0;
  const content = decodeUnknownOption(Answer)(response.content ?? {});
  if (isNone(content)) return void 0;
  return Object.fromEntries(
    form.fields.map(elicited).flatMap((field) => {
      const value = fieldAnswer(field, content.value);
      return value === void 0 ? [] : [[field.key, value]];
    })
  );
}
const ask = fnUntraced(function* (input) {
  const source = input.toolCallSent ? decodeUnknownOption(ToolSource)(input.form.metadata) : none();
  const toolCallID$1 = getOrUndefined(map(source, (metadata) => metadata.tool.id));
  const response = yield* input.connection.createElicitation({
    mode: "form",
    sessionId: input.clientSessionID,
    ...toolCallID$1 ? { toolCallId: toolCallID(input.child, toolCallID$1) } : {},
    message: prefixTitle(input.child, input.form.title),
    requestedSchema: input.requestedSchema
  });
  return answer(input.form, response) ?? "cancel";
});
function respond(input, outcome) {
  if (outcome === "cancel") return cancel(input.client, input.form);
  return input.client.session.form.reply({ sessionID: input.form.sessionID, formID: input.form.id, answer: outcome }).pipe(
    catchTag(["FormAlreadySettledError", "FormNotFoundError"], () => void_),
    catch_(
      (cause) => logWarning("ACP form reply failed", cause).pipe(andThen(cancel(input.client, input.form)))
    )
  );
}
function elicited(field) {
  if (!isSelect(field) || !field.custom || !credentialLike(field)) return field;
  return { ...field, custom: false };
}
function collectsSecret(field) {
  if (field.type === "boolean") return false;
  if (isSelect(field) && !field.custom) return false;
  return credentialLike(field);
}
function isSelect(field) {
  return (field.type === "string" || field.type === "multiselect") && hasOptions(field);
}
function credentialLike(field) {
  const labels = field.type === "string" || field.type === "multiselect" ? (field.options ?? []).map((option) => option.label) : [];
  return [field.key, field.title, field.description, ...labels].some(
    (text) => text !== void 0 && Credential.test(text)
  );
}
function representable(field, keys) {
  if (field.type !== "string" && field.type !== "multiselect") return true;
  if (!hasOptions(field)) return true;
  const values = new Set(field.options?.map((option) => option.value));
  const defaults = field.default === void 0 ? [] : typeof field.default === "string" ? [field.default] : field.default;
  if (defaults.some((value) => !values.has(value))) return false;
  if (!field.custom) return true;
  if (field.required || keys.has(customKey(field))) return false;
  return field.type === "string" || field.minItems === void 0 && field.maxItems === void 0;
}
function properties(field) {
  const base = { title: field.title, description: field.description };
  switch (field.type) {
    case "string": {
      if (!hasOptions(field))
        return [[field.key, { type: "string", ...base, ...stringConstraints(field), default: field.default }]];
      const select = {
        type: "string",
        ...base,
        oneOf: options(field),
        default: field.default
      };
      return field.custom ? [[field.key, select], other(field, "Type your own answer")] : [[field.key, select]];
    }
    case "multiselect": {
      const select = {
        type: "array",
        ...base,
        items: { anyOf: options(field) },
        minItems: field.required ? Math.max(field.minItems ?? 0, 1) : field.minItems,
        maxItems: field.maxItems,
        default: field.default
      };
      return field.custom ? [[field.key, select], other(field, "Add your own answer")] : [[field.key, select]];
    }
    case "number":
    case "integer":
      return [
        [
          field.key,
          { type: field.type, ...base, minimum: field.minimum, maximum: field.maximum, default: field.default }
        ]
      ];
    case "boolean":
      return [[field.key, { type: "boolean", ...base, default: field.default }]];
  }
}
function other(field, description) {
  return [
    customKey(field),
    {
      type: "string",
      title: `${field.title ?? field.key} (other)`,
      description,
      ...field.type === "string" ? stringConstraints(field) : {}
    }
  ];
}
function stringConstraints(field) {
  return {
    format: field.format,
    minLength: field.required ? Math.max(field.minLength ?? 0, 1) : field.minLength,
    maxLength: field.maxLength,
    pattern: field.pattern
  };
}
function options(field) {
  return (field.options ?? []).map((option) => ({
    const: option.value,
    title: option.label,
    description: option.description
  }));
}
function fieldAnswer(field, content) {
  if (field.type !== "external" && field.hidden) return field.default;
  const value = content[field.key];
  if (field.type !== "string" && field.type !== "multiselect" || !field.custom || !hasOptions(field)) return value;
  const custom = content[customKey(field)];
  if (typeof custom !== "string" || custom.trim() === "") return value;
  if (field.type === "string") return custom;
  return Array.isArray(value) ? [...value, custom] : [custom];
}
function hasOptions(field) {
  return field.type === "multiselect" || field.options !== void 0;
}
function customKey(field) {
  return `${field.key}_custom`;
}

export { UnshownQuestionMessage, ask, cancelUnshown, requestedSchema, respond };
