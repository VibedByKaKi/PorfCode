import { createElement, insertNode, setProp, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { useTheme } from '../context/theme.mjs';

function PaneResizeHandle(props) {
  const theme = useTheme();
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box");
    insertNode(_el$, _el$2);
    setProp(_el$, "position", "absolute");
    setProp(_el$, "top", 0);
    setProp(_el$, "zIndex", 10);
    setProp(_el$, "width", 2);
    setProp(_el$, "height", "100%");
    setProp(_el$2, "width", 1);
    setProp(_el$2, "height", "100%");
    effect((_p$) => {
      var _v$ = props.left, _v$2 = props.resize.onMouseOver, _v$3 = props.resize.onMouseOut, _v$4 = props.resize.onMouseDown, _v$5 = props.highlight === "right" ? 1 : 0, _v$6 = props.resize.hovered() || props.resize.resizing() ? theme.background.raised.high : void 0;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "left", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "onMouseOver", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$, "onMouseOut", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$, "onMouseDown", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = setProp(_el$2, "marginLeft", _v$5, _p$.i));
      _v$6 !== _p$.n && (_p$.n = setProp(_el$2, "backgroundColor", _v$6, _p$.n));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0,
      n: void 0
    });
    return _el$;
  })();
}

export { PaneResizeHandle };
