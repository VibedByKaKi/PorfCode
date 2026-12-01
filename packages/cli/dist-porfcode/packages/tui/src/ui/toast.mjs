import { createComponent as createComponent2, useTerminalDimensions, useRenderer, createElement, insertNode, setProp, insert, effect, createTextNode, memo as memo2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createContext, useContext, Show, createSignal, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { useTheme } from '../context/theme.mjs';
import { SplitBorder } from './border.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { errorMessage } from '../util/error.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function ToastSurface(props) {
  const theme = useTheme();
  const dimensions = useTerminalDimensions();
  const renderer = useRenderer();
  const [hovered, setHovered] = createSignal(false);
  const hover = (value) => {
    setHovered(value);
    props.onHover?.(value);
  };
  const affordance = () => (() => {
    var _el$ = createElement("text");
    setProp(_el$, "flexShrink", 0);
    setProp(_el$, "marginLeft", 2);
    setProp(_el$, "wrapMode", "none");
    insert(_el$, (() => {
      var _c$ = memo2(() => !!props.toast.action);
      return () => _c$() ? `› ${props.toast.action.label}` : "x";
    })());
    effect((_p$) => {
      var _v$ = hovered() && props.toast.action ? TextAttributes2.BOLD : void 0, _v$2 = hovered() ? theme.text.action.primary.base : theme.text.muted;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "attributes", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "fg", _v$2, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$;
  })();
  return (() => {
    var _el$2 = createElement("box"), _el$3 = createElement("box");
    insertNode(_el$2, _el$3);
    setProp(_el$2, "position", "absolute");
    setProp(_el$2, "top", 1);
    setProp(_el$2, "right", 2);
    setProp(_el$2, "justifyContent", "center");
    setProp(_el$2, "alignItems", "flex-start");
    setProp(_el$2, "border", ["left", "right"]);
    setProp(_el$2, "renderAfter", function() {
      const cursor = renderer.getCursorState();
      const x = cursor.x - 1;
      const y = cursor.y - 1;
      if (!cursor.visible || x < this.x || x >= this.x + this.width || y < this.y || y >= this.y + this.height) return;
      renderer.setCursorPosition(cursor.x, cursor.y, false);
    });
    setProp(_el$2, "onMouseOver", () => hover(true));
    setProp(_el$2, "onMouseOut", () => hover(false));
    setProp(_el$2, "onMouseUp", () => {
      if (renderer.getSelection()?.getSelectedText()) return;
      props.onActivate();
    });
    setProp(_el$3, "width", "100%");
    setProp(_el$3, "paddingLeft", 2);
    setProp(_el$3, "paddingRight", 2);
    setProp(_el$3, "paddingTop", 1);
    setProp(_el$3, "paddingBottom", 1);
    insert(_el$3, createComponent2(Show, {
      get when() {
        return props.toast.title;
      },
      get fallback() {
        return (() => {
          var _el$1 = createElement("box"), _el$10 = createElement("text");
          insertNode(_el$1, _el$10);
          setProp(_el$1, "flexDirection", "row");
          setProp(_el$1, "width", "100%");
          setProp(_el$10, "wrapMode", "word");
          setProp(_el$10, "flexGrow", 1);
          insert(_el$10, () => props.toast.message);
          insert(_el$1, affordance, null);
          effect((_$p) => setProp(_el$10, "fg", theme.text.base, _$p));
          return _el$1;
        })();
      },
      get children() {
        return [(() => {
          var _el$4 = createElement("box"), _el$5 = createElement("text"), _el$6 = createElement("box");
          insertNode(_el$4, _el$5);
          insertNode(_el$4, _el$6);
          setProp(_el$4, "flexDirection", "row");
          setProp(_el$4, "width", "100%");
          setProp(_el$4, "marginBottom", 1);
          insert(_el$5, () => props.toast.title);
          setProp(_el$6, "flexGrow", 1);
          insert(_el$4, affordance, null);
          effect((_p$) => {
            var _v$3 = TextAttributes2.BOLD, _v$4 = theme.text.base;
            _v$3 !== _p$.e && (_p$.e = setProp(_el$5, "attributes", _v$3, _p$.e));
            _v$4 !== _p$.t && (_p$.t = setProp(_el$5, "fg", _v$4, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$4;
        })(), (() => {
          var _el$7 = createElement("text");
          setProp(_el$7, "wrapMode", "word");
          setProp(_el$7, "width", "100%");
          insert(_el$7, () => props.toast.message);
          effect((_$p) => setProp(_el$7, "fg", theme.text.base, _$p));
          return _el$7;
        })()];
      }
    }), null);
    insert(_el$3, createComponent2(Show, {
      get when() {
        return props.pending;
      },
      get children() {
        var _el$8 = createElement("text"), _el$9 = createTextNode(`+`), _el$0 = createTextNode(` more`);
        insertNode(_el$8, _el$9);
        insertNode(_el$8, _el$0);
        setProp(_el$8, "marginTop", 1);
        insert(_el$8, () => props.pending, _el$0);
        effect((_$p) => setProp(_el$8, "fg", theme.text.muted, _$p));
        return _el$8;
      }
    }), null);
    effect((_p$) => {
      var _v$5 = Math.min(60, dimensions().width - 6), _v$6 = theme.text.feedback[props.toast.variant].base, _v$7 = SplitBorder.customBorderChars, _v$8 = theme.background.raised.high;
      _v$5 !== _p$.e && (_p$.e = setProp(_el$2, "maxWidth", _v$5, _p$.e));
      _v$6 !== _p$.t && (_p$.t = setProp(_el$2, "borderColor", _v$6, _p$.t));
      _v$7 !== _p$.a && (_p$.a = setProp(_el$2, "customBorderChars", _v$7, _p$.a));
      _v$8 !== _p$.o && (_p$.o = setProp(_el$3, "backgroundColor", _v$8, _p$.o));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0
    });
    return _el$2;
  })();
}
function Toast() {
  const toast = useToast();
  return createComponent2(Show, {
    get when() {
      return toast.currentToast;
    },
    children: (current) => createComponent2(ToastSurface, {
      get toast() {
        return current();
      },
      get pending() {
        return toast.pending;
      },
      onHover: (hovered) => hovered ? toast.pause() : toast.resume(),
      get onActivate() {
        return toast.activate;
      }
    })
  });
}
function init() {
  const [store, setStore] = createStore({
    currentToast: null,
    queue: []
  });
  let timeoutHandle = null;
  let startedAt = 0;
  let remaining = 0;
  let paused = false;
  const clear = () => {
    if (!timeoutHandle) return;
    clearTimeout(timeoutHandle);
    timeoutHandle = null;
  };
  const start = (duration) => {
    clear();
    remaining = duration;
    startedAt = Date.now();
    timeoutHandle = setTimeout(() => dismiss(), duration).unref();
  };
  const dismiss = () => {
    clear();
    const next = store.queue[0];
    setStore("queue", (queue) => queue.slice(1));
    setStore("currentToast", next ?? null);
    if (!next) {
      paused = false;
      return;
    }
    remaining = next.duration;
    if (!paused) start(next.duration);
  };
  const toast = {
    show(options) {
      const toastOptions = {
        ...options,
        duration: options.duration ?? 5e3
      };
      if (store.currentToast && (paused || store.queue.length > 0)) {
        setStore("queue", (queue) => [...queue, toastOptions]);
        return;
      }
      setStore("currentToast", toastOptions);
      start(toastOptions.duration);
    },
    error: (err) => {
      toast.show({
        variant: "error",
        message: errorMessage(err)
      });
    },
    pause() {
      if (!store.currentToast || paused) return;
      paused = true;
      remaining = Math.max(0, remaining - (Date.now() - startedAt));
      clear();
    },
    resume() {
      if (!store.currentToast || !paused) return;
      paused = false;
      start(remaining);
    },
    dismiss,
    activate() {
      const action = store.currentToast?.action;
      dismiss();
      action?.run();
    },
    get currentToast() {
      return store.currentToast;
    },
    get pending() {
      return store.queue.length;
    }
  };
  onCleanup(clear);
  return toast;
}
const ctx = createContext();
function ToastProvider(props) {
  const value = init();
  return createComponent2(ctx.Provider, {
    value,
    get children() {
      return props.children;
    }
  });
}
function useToast() {
  const value = useContext(ctx);
  if (!value) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return value;
}

export { Toast, ToastProvider, useToast };
