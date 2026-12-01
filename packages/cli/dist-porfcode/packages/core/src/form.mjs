import * as Form from "./form.mjs";
import { ID as ID$1, Event } from '../../schema/src/form.mjs';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { node as node$1, Service as Service$1 } from './bus.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, flatMap, fromOption, uninterruptible, onError, uninterruptibleMask, orDie, onInterrupt, ignore, sync, andThen, forEach, addFinalizer, die } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { makeWith, getSuccess, set, invalidate, values } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cache.mjs';
import { isSome } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { make, await as _await, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { Service as Service$2 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { infinity, minutes } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { isSuccess } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { TaggedError, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const RETENTION = minutes(10);
const ID = ID$1;
class NotFoundError extends TaggedError()("Form.NotFoundError", {
  id: ID
}) {
  get message() {
    return `Form not found: ${this.id}`;
  }
}
class AlreadySettledError extends TaggedError()("Form.AlreadySettledError", {
  id: ID
}) {
  get message() {
    return `Form already settled: ${this.id}`;
  }
}
class AlreadyExistsError extends TaggedError()("Form.AlreadyExistsError", {
  id: ID
}) {
  get message() {
    return `Form already exists: ${this.id}`;
  }
}
class InvalidAnswerError extends TaggedError()("Form.InvalidAnswerError", {
  id: ID,
  message: String
}) {
}
class InvalidFormError extends TaggedError()("Form.InvalidFormError", {
  message: String
}) {
}
class Service extends Service$2()("@opencode/Form") {
}
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$1;
    let closed = false;
    const forms = yield* makeWith(
      () => die(new Error("Form cache must be used via set/getSuccess, never get")),
      {
        capacity: Number.MAX_SAFE_INTEGER,
        timeToLive: (exit) => isSuccess(exit) && exit.value.state.status === "pending" ? infinity : RETENTION
      }
    );
    const requireEntry = fn("Form.requireEntry")(
      (id) => getSuccess(forms, id).pipe(
        flatMap((entry) => fromOption(entry, () => new NotFoundError({ id })))
      )
    );
    const create = fn("Form.create")(
      (input) => uninterruptible(
        gen(function* () {
          const id = input.id ?? ID.create();
          const existing = yield* getSuccess(forms, id);
          if (isSome(existing)) return yield* new AlreadyExistsError({ id });
          const invalid = validateFields(input.fields);
          if (invalid) return yield* new InvalidFormError({ message: invalid });
          const form = {
            id,
            sessionID: input.sessionID,
            title: input.title,
            ...input.metadata === void 0 ? {} : { metadata: input.metadata },
            fields: input.fields
          };
          const entry = {
            form,
            state: { status: "pending" },
            deferred: yield* make()
          };
          yield* set(forms, id, entry);
          yield* bus.publish(Event.Created, { form }).pipe(onError(() => invalidate(forms, id)));
          if (closed) yield* cancel(id).pipe(orDie);
          return form;
        })
      )
    );
    const ask = fn("Form.ask")(
      (input) => uninterruptibleMask(
        (restore) => gen(function* () {
          const form = yield* create(input);
          const entry = yield* requireEntry(form.id).pipe(orDie);
          return yield* restore(_await(entry.deferred)).pipe(
            onInterrupt(() => ignore(cancel(form.id)))
          );
        })
      )
    );
    const get = fn("Form.get")(function* (id) {
      return (yield* requireEntry(id)).form;
    });
    const list = fn("Form.list")(function* (input) {
      const entries = yield* values(forms);
      return Array.from(entries).filter((entry) => entry.state.status === "pending").filter((entry) => input?.sessionID === void 0 || entry.form.sessionID === input.sessionID).map((entry) => entry.form);
    });
    const state = fn("Form.state")(function* (id) {
      return (yield* requireEntry(id)).state;
    });
    const reply = fn("Form.reply")(
      (input) => uninterruptible(
        gen(function* () {
          const entry = yield* requireEntry(input.id);
          if (entry.state.status !== "pending") return yield* new AlreadySettledError({ id: input.id });
          const invalid = validateAnswer(entry.form.fields, input.answer);
          if (invalid) return yield* new InvalidAnswerError({ id: input.id, message: invalid });
          const next = { status: "answered", answer: input.answer };
          yield* bus.publish(Event.Replied, {
            id: input.id,
            sessionID: entry.form.sessionID,
            answer: input.answer
          });
          yield* set(forms, input.id, { ...entry, state: next });
          yield* succeed(entry.deferred, next);
        })
      )
    );
    const cancel = fn("Form.cancel")(
      (id, options) => uninterruptible(
        gen(function* () {
          const entry = yield* requireEntry(id);
          if (entry.state.status !== "pending") return yield* new AlreadySettledError({ id });
          const next = {
            status: "cancelled",
            ...options?.message === void 0 ? {} : { message: options.message }
          };
          yield* bus.publish(Event.Cancelled, { id, sessionID: entry.form.sessionID });
          yield* set(forms, id, { ...entry, state: next });
          yield* succeed(entry.deferred, next);
        })
      )
    );
    const close = sync(() => {
      closed = true;
    }).pipe(
      andThen(values(forms)),
      flatMap(
        (entries) => forEach(
          Array.from(entries).filter((entry) => entry.state.status === "pending"),
          (entry) => cancel(entry.form.id).pipe(ignore),
          { discard: true }
        )
      )
    );
    yield* addFinalizer(() => close);
    return Service.of({ create, ask, get, list, state, reply, cancel, close });
  })
);
const node = makeLocationNode({ service: Service, layer, deps: [node$1] });
function validateAnswer(form, answer) {
  const fields = new Map(form.map((field) => [field.key, field]));
  for (const key of Object.keys(answer)) {
    if (!fields.has(key)) return `Unknown form field: ${key}`;
  }
  for (const field of form) {
    const value = answer[field.key];
    if (field.type === "external") {
      if (value !== true) return `External form field must be acknowledged: ${field.key}`;
      continue;
    }
    const active = isActive(field, answer);
    if (value === void 0) {
      if (field.required && active) return `Missing required form field: ${field.key}`;
      continue;
    }
    if (!active) return `Form field is not active: ${field.key}`;
    const invalid = validateField(field, value);
    if (invalid) return invalid;
  }
}
function isActive(field, answer) {
  if (!field.when) return true;
  return field.when.every((when) => matches(when, answer[when.key]));
}
function matches(when, value) {
  if (value === void 0) return false;
  const hit = Array.isArray(value) ? value.some((item) => item === when.value) : value === when.value;
  return when.op === "eq" ? hit : !hit;
}
function validateFields(fields) {
  if (fields.length === 0) return "Form must have at least one field";
  const earlier = /* @__PURE__ */ new Map();
  const keys = /* @__PURE__ */ new Set();
  for (const field of fields) {
    if (keys.has(field.key)) return `Duplicate form field key: ${field.key}`;
    keys.add(field.key);
    if (field.type === "external") continue;
    for (const when of field.when ?? []) {
      const target = earlier.get(when.key);
      if (!target) return `Form field condition must reference an earlier field: ${field.key} -> ${when.key}`;
      const invalid = validateWhen(when, target);
      if (invalid) return `${invalid}: ${field.key} -> ${when.key}`;
    }
    earlier.set(field.key, field);
  }
}
function validateWhen(when, target) {
  if (target.type === "boolean") {
    if (typeof when.value !== "boolean") return "Form field condition value must be a boolean";
    return;
  }
  if (target.type === "number" || target.type === "integer") {
    if (typeof when.value !== "number") return "Form field condition value must be a number";
    return;
  }
  if (typeof when.value !== "string") return "Form field condition value must be a string";
  const closed = target.type === "multiselect" ? !target.custom : target.options !== void 0 && !target.custom;
  if (closed && !target.options?.some((option) => option.value === when.value)) {
    return "Form field condition value must be one of the field's options";
  }
}
function validateField(field, value) {
  if (field.type === "string") {
    if (typeof value !== "string") return `Expected string for form field: ${field.key}`;
    if (field.required && value.length === 0) return `Missing required form field: ${field.key}`;
    if (field.minLength !== void 0 && value.length < field.minLength) return `Form field is too short: ${field.key}`;
    if (field.maxLength !== void 0 && value.length > field.maxLength) return `Form field is too long: ${field.key}`;
    if (field.pattern !== void 0) {
      try {
        if (!new RegExp(field.pattern).test(value)) return `Form field does not match pattern: ${field.key}`;
      } catch {
        return `Form field has invalid pattern: ${field.key}`;
      }
    }
    if (field.format === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
      return `Expected email for form field: ${field.key}`;
    if (field.format === "uri" && !URL.canParse(value)) return `Expected URI for form field: ${field.key}`;
    if (field.format === "date" && !isDate(value)) return `Expected date for form field: ${field.key}`;
    if (field.format === "date-time" && !isDateTime(value)) return `Expected date-time for form field: ${field.key}`;
    if (field.options && !field.custom && !field.options.some((option) => option.value === value)) {
      return `Invalid option for form field: ${field.key}`;
    }
    return;
  }
  if (field.type === "number" || field.type === "integer") {
    if (typeof value !== "number" || !Number.isFinite(value)) return `Expected number for form field: ${field.key}`;
    if (field.type === "integer" && !Number.isInteger(value)) return `Expected integer for form field: ${field.key}`;
    if (field.minimum !== void 0 && value < field.minimum) return `Form field is too small: ${field.key}`;
    if (field.maximum !== void 0 && value > field.maximum) return `Form field is too large: ${field.key}`;
    return;
  }
  if (field.type === "boolean") {
    if (typeof value !== "boolean") return `Expected boolean for form field: ${field.key}`;
    return;
  }
  if (field.type === "multiselect") {
    if (!isStringArray(value)) return `Expected string array for form field: ${field.key}`;
    if (field.required && value.length === 0) return `Missing required form field: ${field.key}`;
    if (field.minItems !== void 0 && value.length < field.minItems)
      return `Too few selections for form field: ${field.key}`;
    if (field.maxItems !== void 0 && value.length > field.maxItems)
      return `Too many selections for form field: ${field.key}`;
    if (!field.custom && value.some((item) => !field.options.some((option) => option.value === item))) {
      return `Invalid option for form field: ${field.key}`;
    }
  }
}
function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}
function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = /* @__PURE__ */ new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function isDateTime(value) {
  return !Number.isNaN(new Date(value).getTime());
}

export { AlreadyExistsError, AlreadySettledError, Event, ID, InvalidAnswerError, InvalidFormError, NotFoundError, Service, layer, node, validateAnswer, validateFields };
