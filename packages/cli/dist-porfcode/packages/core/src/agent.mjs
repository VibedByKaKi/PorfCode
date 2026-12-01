import * as Agent from "./agent.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { ID as ID$1, Event, Info as Info$1, Name as Name$1 } from '../../schema/src/agent.mjs';
import { node as node$1, Service as Service$2 } from './bus.mjs';
import { create, changes } from './state.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, asVoid, fn, fnUntraced } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { fromIterable } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Array.mjs';

const ID = ID$1;
const Name = Name$1;
const defaultID = ID.make("build");
const Info = Info$1;
class Service extends Service$1()("@opencode/Agent") {
}
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$2;
    const selectable = (agent) => agent && agent.mode !== "subagent" && !agent.hidden ? agent : void 0;
    const selectedDefault = (data) => {
      const configured = data.default ? selectable(data.agents.get(data.default)) : void 0;
      if (configured) return configured;
      const build = selectable(data.agents.get(defaultID));
      if (build) return build;
      for (const agent of data.agents.values()) {
        const fallback = selectable(agent);
        if (fallback) return fallback;
      }
    };
    const list = (data) => {
      const agents = fromIterable(data.agents.values());
      const selected = selectedDefault(data);
      if (!selected) return agents;
      return [selected, ...agents.filter((agent) => agent.id !== selected.id)];
    };
    const state = create({
      name: "agent",
      initial: () => ({ agents: /* @__PURE__ */ new Map() }),
      editor: (editor) => ({
        list: () => fromIterable(editor.agents.values()),
        get: (id) => editor.agents.get(id),
        default: (id) => {
          editor.default = id;
        },
        update: (id, fn) => {
          const current = editor.agents.get(id) ?? Info.default(id);
          if (!editor.agents.has(id)) editor.agents.set(id, current);
          fn(current);
          current.id = id;
        },
        remove: (id) => {
          editor.agents.delete(id);
        }
      }),
      notify: changes(list, () => bus.publish(Event.Updated, {}).pipe(asVoid))
    });
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      get: fn("Agent.get")(function* (id) {
        return state.get().agents.get(id);
      }),
      resolve: fnUntraced(function* (id) {
        if (id !== void 0) return state.get().agents.get(ID.make(id));
        return selectedDefault(state.get());
      }),
      select: fn("Agent.select")(function* (id) {
        if (id !== void 0) return { id, info: state.get().agents.get(id) };
        const info = selectedDefault(state.get());
        return { id: info?.id ?? defaultID, info };
      }),
      list: fn("Agent.list")(function* () {
        return list(state.get());
      })
    });
  })
);
const node = makeLocationNode({ service: Service, layer, deps: [node$1] });

export { Event, ID, Info, Name, Service, defaultID, node };
