import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { useContext, createMemo, createContext, getOwner } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

const Context = createContext(() => true);
function InteractivityProvider(props) {
  const parent = useInteractivity();
  const enabled = createMemo(() => parent() && props.enabled);
  return createComponent2(Context.Provider, {
    value: enabled,
    get children() {
      return props.children;
    }
  });
}
function useInteractivity() {
  return useContext(Context);
}
function resolveInteractivity(fallback) {
  return getOwner() ? useInteractivity() : fallback;
}

export { InteractivityProvider, resolveInteractivity, useInteractivity };
