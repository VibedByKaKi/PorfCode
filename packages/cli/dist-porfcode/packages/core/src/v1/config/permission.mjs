import * as ConfigPermissionV1 from "./permission.mjs";
import { Literals, Union, ObjectKeyword, decodeTo, makeFilter, Array as ArraySchema, Tuple, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { passthrough, transform } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';

const Action = Literals(["ask", "allow", "deny"]).annotate({ identifier: "PermissionActionConfig" });
const Entries = (value) => ObjectKeyword.check(
  makeFilter((input) => !globalThis.Array.isArray(input), { expected: "an object" })
).pipe(
  decodeTo(ArraySchema(Tuple([String, value])), {
    decode: transform((input) => globalThis.Object.entries(input)),
    encode: transform((entries) => globalThis.Object.fromEntries(entries))
  })
);
const Object$1 = Entries(Action).annotate({ identifier: "PermissionObjectConfig" });
const Rule = Union([Action, Object$1]).annotate({ identifier: "PermissionRuleConfig" });
const actionOnly = /* @__PURE__ */ new Set(["question", "websearch", "doom_loop"]);
const Info = Union([Action, ObjectKeyword]).pipe(
  decodeTo(Entries(Rule), {
    decode: transform((input) => typeof input === "string" ? { "*": input } : input),
    encode: passthrough()
  })
).check(
  makeFilter((rules) => rules.every(([key, rule]) => !actionOnly.has(key) || typeof rule === "string"), {
    expected: "question, websearch, and doom_loop to be ask, allow, or deny"
  })
).annotate({ identifier: "PermissionConfig" });

export { Action, Entries, Info, Object$1 as Object, Rule };
