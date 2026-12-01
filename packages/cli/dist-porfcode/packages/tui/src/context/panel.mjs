import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createContext, createSignal, createMemo, batch, useContext } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { SESSION_PANEL_SPLIT_MIN_WIDTH } from '../ui/layout.mjs';

function createPanelState() {
  const [current, setCurrent] = createSignal();
  const [requested, setRequested] = createSignal("panel");
  const [width, setWidth] = createSignal(0);
  const canSplit = () => width() >= SESSION_PANEL_SPLIT_MIN_WIDTH;
  const presentation = createMemo(() => canSplit() ? requested() : "fullscreen");
  return {
    current,
    width,
    canSplit,
    presentation,
    setWidth,
    open(target, presentation2 = "panel") {
      batch(() => {
        setRequested(presentation2);
        setCurrent((current2) => current2?.plugin === target.plugin && current2.name === target.name && current2.sessionID === target.sessionID ? current2 : target);
      });
    },
    close: () => setCurrent(),
    release(plugin) {
      if (current()?.plugin !== plugin) return;
      setCurrent();
    },
    toggleFullscreen() {
      if (!canSplit()) return;
      setRequested((current2) => current2 === "panel" ? "fullscreen" : "panel");
    }
  };
}
const Context = createContext();
function PanelProvider(props) {
  return createComponent2(Context.Provider, {
    get value() {
      return createPanelState();
    },
    get children() {
      return props.children;
    }
  });
}
function usePanel() {
  const value = useContext(Context);
  if (!value) throw new Error("usePanel must be used within a PanelProvider");
  return value;
}
function useOptionalPanel() {
  return useContext(Context);
}

export { PanelProvider, createPanelState, useOptionalPanel, usePanel };
