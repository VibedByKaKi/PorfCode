import { createComponent, createContext } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

const PluginContext = createContext();
function PluginContextProvider(props) {
  return createComponent(PluginContext.Provider, {
    value: props.value,
    get children() {
      return props.children;
    }
  });
}

export { PluginContextProvider };
