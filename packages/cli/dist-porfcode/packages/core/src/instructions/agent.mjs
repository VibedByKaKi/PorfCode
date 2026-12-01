import * as AgentInstructions from "./agent.mjs";
import '../../../schema/src/agent.mjs';
import { make as make$1, removed, Key } from './index.mjs';
import { succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { toCodecJson, Struct, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Selected = Struct({ id: String, active: String, inactive: String, changed: String });
const key = Key.make("core/agent");
const codec = toCodecJson(Selected);
const make = (agent) => make$1({
  key,
  codec,
  read: succeed(selected(agent) ?? removed),
  render: {
    initial: (current) => current.active,
    changed: (previous, current) => {
      if (previous.id !== current.id) return `${previous.inactive}

${current.active}`;
      if (previous.active === current.active) return void 0;
      return current.changed;
    },
    removed: (previous) => previous.inactive
  }
});
function selected(agent) {
  if (!agent.instructions) return void 0;
  if (typeof agent.instructions !== "string")
    return {
      id: agent.id,
      active: agent.instructions.selected,
      inactive: agent.instructions.unselected,
      changed: agent.instructions.selected
    };
  return {
    id: agent.id,
    active: `You are the ${agent.name} agent. Follow these instructions while you are the ${agent.name} agent:

${agent.instructions}`,
    changed: `Your instructions as the ${agent.name} agent changed. These replace the previous ones:

${agent.instructions}`,
    inactive: `You are no longer the ${agent.name} agent. Stop following the instructions you were given as the ${agent.name} agent. Keep following anything the user asked for.`
  };
}

export { make };
