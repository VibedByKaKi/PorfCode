import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createContext, useContext } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

const ClipboardContext = createContext();
function ClipboardProvider(props) {
  return createComponent2(ClipboardContext.Provider, {
    get value() {
      return props.value;
    },
    get children() {
      return props.children;
    }
  });
}
function useClipboard() {
  const value = useContext(ClipboardContext);
  if (!value) throw new Error("useClipboard must be used within a ClipboardProvider");
  return value;
}

export { ClipboardProvider, useClipboard };
