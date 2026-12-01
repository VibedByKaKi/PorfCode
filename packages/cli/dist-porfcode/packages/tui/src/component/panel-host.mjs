import { createComponent as createComponent2, createElement, use, setProp, insert, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { onMount, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { usePanel } from '../context/panel.mjs';
import { InteractivityProvider } from '../context/interactivity.mjs';
import { useTheme } from '../context/theme.mjs';
import { Slot } from '../plugin/render.mjs';

function PanelHost(props) {
  const panels = usePanel();
  let node;
  onMount(() => props.onTarget(node));
  onCleanup(() => props.onTarget(void 0));
  const Content = () => {
    const theme = useTheme();
    const background = () => panels.presentation() === "panel" ? theme.background.raised.base : theme.background.base;
    return (() => {
      var _el$ = createElement("box");
      use((value) => node = value, _el$);
      setProp(_el$, "id", "session-panel");
      setProp(_el$, "flexGrow", 1);
      setProp(_el$, "minWidth", 0);
      setProp(_el$, "minHeight", 0);
      setProp(_el$, "focusable", true);
      insert(_el$, createComponent2(Slot, {
        path: "session.panel",
        get input() {
          return {
            name: props.panel.name,
            sessionID: props.panel.sessionID,
            get width() {
              return props.width;
            },
            get presentation() {
              return panels.presentation();
            },
            get focused() {
              return props.focused;
            },
            focus: props.onFocus,
            close: panels.close,
            toggleFullscreen: panels.toggleFullscreen
          };
        }
      }));
      effect((_p$) => {
        var _v$ = background(), _v$2 = props.onFocus;
        _v$ !== _p$.e && (_p$.e = setProp(_el$, "backgroundColor", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = setProp(_el$, "onMouseDown", _v$2, _p$.t));
        return _p$;
      }, {
        e: void 0,
        t: void 0
      });
      return _el$;
    })();
  };
  return createComponent2(InteractivityProvider, {
    get enabled() {
      return props.focused;
    },
    get children() {
      return createComponent2(Content, {});
    }
  });
}

export { PanelHost };
