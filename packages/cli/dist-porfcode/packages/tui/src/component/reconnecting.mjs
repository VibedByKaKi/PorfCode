import { createElement, insertNode, setProp, insert, createComponent as createComponent2, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { useTheme } from '../context/theme.mjs';
import { Spinner } from './spinner.mjs';
import { RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function Reconnecting(props) {
  const theme = useTheme();
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("text");
    insertNode(_el$, _el$2);
    setProp(_el$, "position", "absolute");
    setProp(_el$, "zIndex", 1e4);
    setProp(_el$, "top", 0);
    setProp(_el$, "right", 0);
    setProp(_el$, "bottom", 0);
    setProp(_el$, "left", 0);
    setProp(_el$, "alignItems", "center");
    setProp(_el$, "justifyContent", "center");
    insertNode(_el$2, _el$3);
    setProp(_el$2, "width", 48);
    setProp(_el$2, "maxWidth", "90%");
    setProp(_el$2, "flexDirection", "column");
    setProp(_el$2, "paddingTop", 1);
    setProp(_el$2, "paddingBottom", 1);
    setProp(_el$2, "paddingLeft", 2);
    setProp(_el$2, "paddingRight", 2);
    setProp(_el$2, "gap", 1);
    insert(_el$2, createComponent2(Spinner, {
      get color() {
        return theme.text.base;
      },
      get children() {
        return props.managed ? "Restarting service…" : "Connection lost…";
      }
    }), _el$3);
    insert(_el$3, () => props.managed ? "Your session will resume automatically." : "Reconnecting to the server automatically.");
    effect((_p$) => {
      var _v$ = RGBA2.fromInts(0, 0, 0, 150), _v$2 = theme.background.raised.base, _v$3 = theme.text.muted;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "backgroundColor", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "backgroundColor", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$3, "fg", _v$3, _p$.a));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0
    });
    return _el$;
  })();
}

export { Reconnecting };
