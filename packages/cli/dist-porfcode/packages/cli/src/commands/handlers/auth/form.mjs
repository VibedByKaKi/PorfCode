import { log as T, confirm as ke, select as ze, multiselect as Ue, text as et, password as qe } from '../../../../../../node_modules/.bun/@clack_prompts@1.0.0-alpha.1/node_modules/@clack/prompts/dist/index.mjs';
import { Value } from '../../../../../schema/src/form.mjs';
import { formValidateValue } from '../../../../../tui/src/util/form.mjs';
import { requireInteractive, openUrl, prompt } from '../../../ui/prompt.mjs';
import { fn, fail } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownOption, fromJsonString } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const skip = Symbol("skip");
const custom = Symbol("custom");
const decodeAnswer = decodeUnknownOption(fromJsonString(Value));
const answerForm = fn("cli.auth.form")(function* (fields, input = []) {
  const supplied = /* @__PURE__ */ new Map();
  for (const item of input) {
    const separator = item.indexOf("=");
    if (separator < 1) return yield* fail(new Error("Expected --answer key=value"));
    const key = item.slice(0, separator);
    if (!fields?.some((field) => field.key === key)) {
      return yield* fail(new Error(`Unknown form field: ${key}`));
    }
    supplied.set(key, item.slice(separator + 1));
  }
  if (!fields) return void 0;
  const answer = {};
  for (const field of fields) {
    if (!active(field, answer)) {
      if (supplied.has(field.key)) {
        return yield* fail(new Error(`Form field is not active: ${field.key}`));
      }
      continue;
    }
    const provided = supplied.get(field.key);
    const value = provided !== void 0 ? yield* suppliedAnswer(field, provided) : field.type !== "external" && field.hidden ? field.default : yield* answerField(field);
    if (field.type !== "external") {
      const invalid = formValidateValue(field, value);
      if (invalid) return yield* fail(new Error(`${field.key}: ${invalid}`));
    }
    if (value !== void 0) answer[field.key] = value;
  }
  return answer;
});
const suppliedAnswer = fn("cli.auth.form.answer")(function* (field, input) {
  if (field.type === "external") {
    return yield* fail(new Error(`External form field requires interactive confirmation: ${field.key}`));
  }
  if (field.type === "string") return input;
  const value = decodeAnswer(input);
  if (value._tag === "None") {
    return yield* fail(new Error(`Expected a JSON value for form field: ${field.key}`));
  }
  return typeof value.value === "object" ? [...value.value] : value.value;
});
const secret = fn("cli.auth.secret")(function* (message) {
  yield* requireInteractive("API key input requires an interactive terminal");
  return yield* prompt(() => qe({ message, validate: (value) => !value ? "Required" : void 0 }));
});
const answerField = fn("cli.auth.form.field")(function* (field) {
  yield* requireInteractive("Authentication form input requires an interactive terminal");
  const message = field.title ?? field.key;
  if (field.description) T.info(field.description);
  if (field.type === "external") {
    T.info(field.url);
    yield* openUrl(field.url);
    const acknowledged = yield* prompt(
      () => ke({ message: message || "Continue after completing this step?", initialValue: true })
    );
    if (!acknowledged) return yield* fail(new Error(`${message || "External step"} is required`));
    return true;
  }
  if (field.type === "boolean") {
    if (field.required) return yield* prompt(() => ke({ message, initialValue: field.default ?? true }));
    const options = [
      { value: true, label: "Yes" },
      { value: false, label: "No" },
      { value: skip, label: "Skip" }
    ];
    const value2 = yield* prompt(
      () => ze({
        message,
        options,
        initialValue: field.default ?? skip
      })
    );
    if (value2 === skip) return void 0;
    return value2;
  }
  if (field.type === "multiselect") {
    const options = field.options.map((option) => ({
      value: option.value,
      label: option.label,
      hint: option.description
    }));
    if (field.custom) options.push({ value: custom, label: "Type another value" });
    const values = yield* prompt(
      () => Ue({
        message,
        options,
        initialValues: field.default,
        required: field.required || (field.minItems ?? 0) > 0
      })
    );
    const selected = values.filter((value2) => value2 !== custom);
    if (values.includes(custom)) {
      selected.push(yield* prompt(() => et({ message: "Enter value", validate: required })));
    }
    if (field.minItems !== void 0 && selected.length < field.minItems) {
      return yield* fail(new Error(`Select at least ${field.minItems}`));
    }
    if (field.maxItems !== void 0 && selected.length > field.maxItems) {
      return yield* fail(new Error(`Select at most ${field.maxItems}`));
    }
    return selected;
  }
  if (field.type === "string" && field.options) {
    const options = field.options.map((option) => ({
      value: option.value,
      label: option.label,
      hint: option.description
    }));
    if (field.custom) options.push({ value: custom, label: "Type your own answer" });
    if (!field.required) options.push({ value: skip, label: "Skip" });
    const value2 = yield* prompt(
      () => ze({ message, options, initialValue: field.default })
    );
    if (value2 === skip) return void 0;
    if (value2 !== custom) return value2;
  }
  const value = yield* prompt(
    () => et({
      message,
      placeholder: field.type === "string" ? field.placeholder : void 0,
      initialValue: field.default === void 0 ? void 0 : String(field.default),
      validate: (input) => validateText(field, input)
    })
  );
  if (!value && !field.required) return void 0;
  if (field.type === "string") return value;
  return Number(value);
});
function active(field, answer) {
  if (field.type === "external" || !field.when) return true;
  return field.when.every((condition) => {
    const value = answer[condition.key];
    if (value === void 0) return false;
    const matches = Array.isArray(value) ? value.includes(String(condition.value)) : value === condition.value;
    return condition.op === "eq" ? matches : !matches;
  });
}
function required(value) {
  return value ? void 0 : "Required";
}
function validateText(field, value) {
  if (!value) return field.required ? "Required" : void 0;
  if (field.type === "number" || field.type === "integer") {
    const number = Number(value);
    if (!Number.isFinite(number)) return "Expected a number";
    if (field.type === "integer" && !Number.isInteger(number)) return "Expected an integer";
    if (typeof field.minimum === "number" && number < field.minimum) return `Must be at least ${field.minimum}`;
    if (typeof field.maximum === "number" && number > field.maximum) return `Must be at most ${field.maximum}`;
    return void 0;
  }
  if (field.minLength !== void 0 && value.length < field.minLength)
    return `Must be at least ${field.minLength} characters`;
  if (field.maxLength !== void 0 && value.length > field.maxLength)
    return `Must be at most ${field.maxLength} characters`;
  if (field.pattern) {
    try {
      if (!new RegExp(field.pattern).test(value)) return "Invalid format";
    } catch {
      return "Invalid format";
    }
  }
  if (field.format === "uri" && !URL.canParse(value)) return "Expected a URL";
  if (field.format === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "Expected an email address";
  if (field.format === "date") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "Expected a date";
    const date = /* @__PURE__ */ new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return "Expected a date";
  }
  if (field.format === "date-time" && Number.isNaN(Date.parse(value))) return "Expected a date and time";
  return void 0;
}

export { answerForm, secret };
