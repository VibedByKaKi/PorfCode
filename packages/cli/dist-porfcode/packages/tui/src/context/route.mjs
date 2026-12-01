import { createStore, reconcile } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { createSimpleContext } from './helper.mjs';
import { useTuiStartup } from './runtime.mjs';

const {
  use: useRoute,
  provider: RouteProvider
} = createSimpleContext({
  name: "Route",
  init: (props) => {
    const startup = useTuiStartup();
    const [store, setStore] = createStore(props.initialRoute ?? initialRoute(startup.initialRoute) ?? {
      type: "home"
    });
    return {
      get data() {
        return store;
      },
      navigate(route) {
        setStore(reconcile(route));
      }
    };
  }
});
function initialRoute(value) {
  if (!value || typeof value !== "object" || !("type" in value)) return;
  if (value.type === "home") return {
    type: "home"
  };
  if (value.type === "session" && "sessionID" in value && typeof value.sessionID === "string") {
    return {
      type: "session",
      sessionID: value.sessionID
    };
  }
  if (value.type === "plugin" && "id" in value && typeof value.id === "string" && "name" in value && typeof value.name === "string") {
    const data = "data" in value && typeof value.data === "object" && value.data !== null && !Array.isArray(value.data) ? value.data : void 0;
    if (data) return {
      type: "plugin",
      id: value.id,
      name: value.name,
      data
    };
    return {
      type: "plugin",
      id: value.id,
      name: value.name
    };
  }
}
function useRouteData(type) {
  const route = useRoute();
  return route.data;
}

export { RouteProvider, useRoute, useRouteData };
