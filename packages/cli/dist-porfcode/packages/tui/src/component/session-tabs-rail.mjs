import { createElement, insertNode, setProp, insert, createComponent as createComponent2, memo as memo2, createTextNode, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, createMemo } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme } from '../context/theme.mjs';
import { tint } from '../theme/color.mjs';

function SessionTabsRailControls(props) {
  const theme = useTheme();
  const keymap = Keymap.use();
  const [hovered, setHovered] = createSignal(false);
  const hoverColor = createMemo(() => tint(theme.background.raised.base, theme.background.raised.high, theme.background.raised.high.a));
  let pressed = false;
  const search = () => props.tabs.search ? props.tabs.search() : keymap.dispatch("session.list");
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("text"), _el$5 = createElement("text");
    insertNode(_el$, _el$2);
    insertNode(_el$, _el$5);
    setProp(_el$, "height", 1);
    setProp(_el$, "position", "relative");
    setProp(_el$, "flexShrink", 0);
    insert(_el$, createComponent2(SessionTabHalfRow, {
      top: -1,
      edge: "top",
      get width() {
        return props.width;
      },
      get color() {
        return memo2(() => !!hovered())() ? hoverColor() : theme.background.raised.base;
      },
      get background() {
        return theme.background.raised.base;
      }
    }), _el$2);
    insertNode(_el$2, _el$3);
    setProp(_el$2, "height", 1);
    setProp(_el$2, "position", "relative");
    setProp(_el$2, "flexDirection", "row");
    setProp(_el$2, "justifyContent", "center");
    setProp(_el$2, "onMouseOver", () => setHovered(true));
    setProp(_el$2, "onMouseOut", () => setHovered(false));
    setProp(_el$2, "onMouseDown", (event) => {
      pressed = event.button === 0;
      event.stopPropagation();
    });
    setProp(_el$2, "onMouseUp", (event) => {
      event.stopPropagation();
      if (event.button !== 0 || !pressed) return;
      pressed = false;
      search();
    });
    setProp(_el$2, "onMouseDragEnd", () => pressed = false);
    insertNode(_el$3, createTextNode(`⌕`));
    setProp(_el$3, "width", 1);
    setProp(_el$3, "height", 1);
    setProp(_el$3, "selectable", false);
    setProp(_el$3, "wrapMode", "none");
    setProp(_el$5, "position", "absolute");
    setProp(_el$5, "top", 1);
    setProp(_el$5, "left", 0);
    setProp(_el$5, "height", 1);
    setProp(_el$5, "zIndex", 2);
    setProp(_el$5, "selectable", false);
    insert(_el$5, () => (hovered() ? "▀" : props.belowHighlighted ? "▄" : " ").repeat(props.width));
    effect((_p$) => {
      var _v$ = theme.background.raised.base, _v$2 = hovered() ? theme.background.raised.high : void 0, _v$3 = theme.text.action.secondary.base, _v$4 = props.width, _v$5 = hoverColor(), _v$6 = hovered() && props.belowHighlighted ? hoverColor() : theme.background.raised.base;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "backgroundColor", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "backgroundColor", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$3, "fg", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$5, "width", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = setProp(_el$5, "fg", _v$5, _p$.i));
      _v$6 !== _p$.n && (_p$.n = setProp(_el$5, "bg", _v$6, _p$.n));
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
function SessionTabHalfRow(props) {
  return (() => {
    var _el$6 = createElement("text");
    setProp(_el$6, "position", "absolute");
    setProp(_el$6, "left", 0);
    setProp(_el$6, "height", 1);
    setProp(_el$6, "zIndex", 1);
    setProp(_el$6, "selectable", false);
    setProp(_el$6, "wrapMode", "none");
    insert(_el$6, () => (props.edge === "top" ? "▄" : "▀").repeat(props.width));
    effect((_p$) => {
      var _v$7 = props.top, _v$8 = props.width, _v$9 = props.color, _v$0 = props.background;
      _v$7 !== _p$.e && (_p$.e = setProp(_el$6, "top", _v$7, _p$.e));
      _v$8 !== _p$.t && (_p$.t = setProp(_el$6, "width", _v$8, _p$.t));
      _v$9 !== _p$.a && (_p$.a = setProp(_el$6, "fg", _v$9, _p$.a));
      _v$0 !== _p$.o && (_p$.o = setProp(_el$6, "bg", _v$0, _p$.o));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0
    });
    return _el$6;
  })();
}

export { SessionTabHalfRow, SessionTabsRailControls };
