import * as ConfigAgentV1 from "./agent.mjs";
import { PositiveInt } from '../../../../schema/src/schema.mjs';
import { Info as Info$1, Entries } from './permission.mjs';
import { decodeTo, toType, StructWithRest, Record, Any, String, Struct, optional, Boolean, Literals, Finite, Union, isPattern } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { passthrough, transform } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';

const Color = Union([
  String.check(isPattern(/^#[0-9a-fA-F]{6}$/)),
  Literals(["primary", "secondary", "accent", "success", "warning", "error", "info"])
]);
const AgentSchema = StructWithRest(
  Struct({
    model: optional(String),
    variant: optional(String).annotate({
      description: "Default model variant for this agent (applies only when using the agent's configured model)."
    }),
    temperature: optional(Finite),
    top_p: optional(Finite),
    prompt: optional(String),
    tools: optional(Entries(Boolean)).annotate({
      description: "@deprecated Use 'permission' field instead"
    }),
    disable: optional(Boolean),
    description: optional(String).annotate({ description: "Description of when to use the agent" }),
    mode: optional(Literals(["subagent", "primary", "all"])),
    hidden: optional(Boolean).annotate({
      description: "Hide this subagent from the @ autocomplete menu (default: false, only applies to mode: subagent)"
    }),
    options: optional(Record(String, Any)),
    color: optional(Color).annotate({
      description: "Hex color code (e.g., #FF5733) or theme color (e.g., primary)"
    }),
    steps: optional(PositiveInt).annotate({
      description: "Maximum number of agentic iterations before forcing text-only response"
    }),
    maxSteps: optional(PositiveInt).annotate({ description: "@deprecated Use 'steps' field instead." }),
    permission: optional(Info$1)
  }),
  [Record(String, Any)]
);
const KNOWN_KEYS = /* @__PURE__ */ new Set(["name", ...Object.keys(AgentSchema.schema.fields)]);
const normalize = (agent) => {
  const options = { ...agent.options };
  for (const [key, value] of Object.entries(agent)) {
    if (!KNOWN_KEYS.has(key)) options[key] = value;
  }
  const permission = /* @__PURE__ */ new Map();
  for (const [tool, enabled] of agent.tools ?? []) {
    const action = enabled ? "allow" : "deny";
    permission.set(tool === "write" || tool === "patch" ? "edit" : tool, action);
  }
  for (const [key, rule] of agent.permission ?? []) permission.set(key, rule);
  const steps = agent.steps ?? agent.maxSteps;
  return { ...agent, options, permission: [...permission], ...steps !== void 0 ? { steps } : {} };
};
const Info = AgentSchema.pipe(
  decodeTo(toType(AgentSchema), {
    decode: transform(normalize),
    encode: passthrough()
  })
).annotate({ identifier: "AgentConfig" });

export { Info };
