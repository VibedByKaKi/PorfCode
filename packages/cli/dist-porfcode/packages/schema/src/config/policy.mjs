import * as ConfigPolicy from "./policy.mjs";
import { decodeTo, toType, Struct, String, Literals } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { passthrough, transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';

const Effect = Literals(["allow", "deny"]);
const Action = Literals([
  "provider.use",
  "tool.use",
  "integration.connect",
  "integration.use",
  "mcp.use",
  "skill.use",
  "plugin.use",
  "websearch.use"
]);
const Statement = Struct({
  action: Action,
  resource: String,
  effect: Effect
});
const legacy = /* @__PURE__ */ new Map([
  ["mcp", "mcp.use"],
  ["skill", "skill.use"],
  ["plugin", "plugin.use"]
]);
const Info$1 = Statement.pipe(
  decodeTo(toType(Statement), {
    decode: transform((policy) => {
      if (policy.action !== "integration.use") return policy;
      const separator = policy.resource.indexOf(":");
      const action = separator === -1 ? void 0 : legacy.get(policy.resource.slice(0, separator));
      if (!action) return policy;
      return { ...policy, action, resource: policy.resource.slice(separator + 1) };
    }),
    encode: passthrough()
  })
);

export { Action, Effect, Info$1 as Info };
