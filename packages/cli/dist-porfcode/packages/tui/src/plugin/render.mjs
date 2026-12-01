import { createComponent as createComponent2, memo as memo2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo, Show, createComponent, useContext, onCleanup, For, mergeProps, createContext } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { a as c } from '../../../../node_modules/.bun/remeda@2.26.0/node_modules/remeda/dist/chunk-OLNQBNAJ.mjs';
import { PluginBoundary } from './api.mjs';
import { contains, emptySlotted } from './structure.mjs';
import { useRoute } from '../context/route.mjs';
import { usePlugin } from './context.mjs';

function PluginRoute(props) {
  const plugins = usePlugin();
  const route = useRoute();
  const current = createMemo(() => {
    if (route.data.type !== "plugin") return;
    return {
      id: route.data.id,
      name: route.data.name,
      render: plugins.route(route.data.id, route.data.name),
      data: route.data.data
    };
  });
  return (
    // Keyed so navigation or a hot reload recreates the boundary; otherwise
    // one crash would latch every future plugin route into the fallback.
    createComponent2(Show, {
      keyed: true,
      get when() {
        return current();
      },
      children: (item) => createComponent2(PluginBoundary, {
        get id() {
          return item.id;
        },
        where: "route",
        get children() {
          return memo2(() => !!item.render)() ? createComponent(item.render, {
            data: item.data
          }) : props.fallback(item.id, item.name);
        }
      })
    })
  );
}
const SlotParent = createContext();
function Slot(props) {
  const plugins = usePlugin();
  const path = props.path;
  const parent = useContext(SlotParent);
  if (parent !== void 0 && !contains(parent, path)) {
    throw new Error(`Slot "${path}" is mounted inside "${parent}" but its path does not extend it`);
  }
  onCleanup(plugins.slots.register(path));
  const input = () => props.input ?? {};
  const slotted = createMemo(
    () => plugins.slots.resolved().slotted.get(path) ?? emptySlotted(),
    emptySlotted(),
    // Claim objects are reference-stable across resolutions, so a bucketwise
    // comparison makes a claim change elsewhere in the tree a no-op here.
    {
      equals: (a, b) => c(a.before, b.before) && c(a.prepend, b.prepend) && c(a.append, b.append) && c(a.after, b.after) && a.replace === b.replace
    }
  );
  const contribution = (claim) => createComponent2(PluginBoundary, {
    get id() {
      return claim.plugin;
    },
    where: `slot ${path}`,
    get children() {
      return createComponent(claim.render, mergeProps(input));
    }
  });
  return [createComponent2(For, {
    get each() {
      return slotted().before;
    },
    children: contribution
  }), createComponent2(SlotParent.Provider, {
    value: path,
    get children() {
      return createComponent2(Show, {
        keyed: true,
        get when() {
          return slotted().replace;
        },
        get fallback() {
          return [createComponent2(For, {
            get each() {
              return slotted().prepend;
            },
            children: contribution
          }), memo2(() => props.children), createComponent2(For, {
            get each() {
              return slotted().append;
            },
            children: contribution
          })];
        },
        children: contribution
      });
    }
  }), createComponent2(For, {
    get each() {
      return slotted().after;
    },
    children: contribution
  })];
}

export { PluginRoute, Slot };
