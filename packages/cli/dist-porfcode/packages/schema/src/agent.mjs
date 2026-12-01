import * as Agent from "./agent.mjs";
import { ephemeral, inventory } from './event.mjs';
import { PositiveInt, optional, statics } from './schema.mjs';
import { Ref } from './model.mjs';
import { Ruleset } from './permission.mjs';
import { Request } from './provider.mjs';
import { String, brand, annotate, Struct, Literals, Union, Boolean } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Updated = ephemeral({ type: "agent.updated", schema: {} });
const ID = String.pipe(brand("Agent.ID"), annotate({ identifier: "Agent.ID" }));
const Name = String.pipe(brand("Agent.Name"));
const Color = String.annotate({ identifier: "Agent.Color" });
const Info = Struct({
  id: ID,
  name: Name,
  model: Ref.pipe(optional),
  request: Request,
  system: String.pipe(optional),
  /**
   * Added to the default prompt while the agent is selected, without replacing it like `system`. A string is
   * introduced as this agent's instructions, and core tells the model when they stop applying. `{ selected, unselected }`
   * sends both texts exactly as written: `selected` while the agent is selected, `unselected` once when the session
   * switches away.
   */
  instructions: Union([String, Struct({ selected: String, unselected: String })]).pipe(
    optional
  ),
  description: String.pipe(optional),
  mode: Literals(["subagent", "primary", "all"]),
  hidden: Boolean,
  color: Color.pipe(optional),
  steps: PositiveInt.pipe(optional),
  permissions: Ruleset
}).annotate({ identifier: "Agent.Info" }).pipe(
  statics(() => ({
    default: (id) => ({
      id,
      name: Name.make(id),
      request: { settings: {}, headers: {}, body: {} },
      mode: "primary",
      hidden: false,
      permissions: [
        { action: "*", resource: "*", effect: "allow" },
        { action: "read", resource: "*.env", effect: "ask" },
        { action: "read", resource: "*.env.*", effect: "ask" },
        { action: "read", resource: "*.env.example", effect: "allow" }
      ]
    })
  }))
);
const Event = {
  Updated,
  Definitions: inventory(Updated)
};

export { Agent, Color, Event, ID, Info, Name };
