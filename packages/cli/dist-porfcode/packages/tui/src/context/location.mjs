import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { isLocationNotFoundError } from '../../../client/src/promise/generated/types.mjs';
import { retry } from '../../../util/src/retry.mjs';
import { createSignal, createMemo, onCleanup, createContext, useContext } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useClient } from './client.mjs';
import { useData } from './data.mjs';

const context = createContext();
function LocationProvider(props) {
  const client = useClient();
  const data = useData();
  const [ref, setRef] = createSignal();
  const [error, setError] = createSignal();
  let generation = 0;
  const current = createMemo(() => data.location.info(ref()));
  function sync(location) {
    if (!location) return;
    const attempt = ++generation;
    const defaultLocation = data.location.default();
    const target = location.directory === defaultLocation.directory && location.workspaceID === defaultLocation.workspaceID ? void 0 : location;
    setError(void 0);
    void retry(() => generation === attempt ? data.location.sync(target) : Promise.resolve(), {
      retryIf: (cause) => generation === attempt && !isLocationNotFoundError(cause)
    }).catch((cause) => {
      const current2 = ref();
      if (!isLocationNotFoundError(cause) || generation !== attempt || current2?.directory !== location.directory || current2.workspaceID !== location.workspaceID) return;
      setError({
        location,
        cause
      });
    });
  }
  function set(location) {
    setRef(location);
    if (client.connection.status() === "connected") sync(location);
  }
  onCleanup(client.event.on("server.connected", () => sync(ref())));
  return createComponent2(context.Provider, {
    value: {
      get current() {
        return current();
      },
      get ref() {
        return ref();
      },
      get error() {
        return error();
      },
      set
    },
    get children() {
      return props.children;
    }
  });
}
function useLocation() {
  const value = useContext(context);
  if (!value) throw new Error("Location context must be used within a LocationProvider");
  return value;
}

export { LocationProvider, useLocation };
