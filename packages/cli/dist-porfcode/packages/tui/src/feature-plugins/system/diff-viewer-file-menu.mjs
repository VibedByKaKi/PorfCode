import { useTerminalDimensions, createComponent as createComponent2, Portal, createElement, insertNode, setProp, insert, effect } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal, onCleanup } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { MouseButton2, BoxRenderable2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

function DiffFileMenu(props) {
  const dimensions = useTerminalDimensions();
  const theme = props.context.theme;
  const [hovered, setHovered] = createSignal(false);
  const label = () => props.reviewed ? "Mark incomplete" : "Mark complete";
  const width = () => Math.min(19, dimensions().width);
  const run = () => {
    props.onClose();
    props.onToggle();
  };
  onCleanup(props.context.keymap.mode.push("menu"));
  props.context.keymap.layer(() => ({
    mode: "menu",
    commands: [{
      bind: "escape,ctrl+c",
      title: "Close file menu",
      group: "Diff",
      run: props.onClose
    }, {
      bind: "return",
      title: label(),
      group: "Diff",
      run
    }]
  }));
  return createComponent2(Portal, {
    ref: (container) => {
      if (!(container instanceof BoxRenderable2)) return;
      container.position = "absolute";
      container.left = 0;
      container.top = 0;
      container.zIndex = 2600;
    },
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("text");
      insertNode(_el$, _el$2);
      setProp(_el$, "id", "diff-file-menu-overlay");
      setProp(_el$, "position", "absolute");
      setProp(_el$, "left", 0);
      setProp(_el$, "top", 0);
      setProp(_el$, "zIndex", 2600);
      setProp(_el$, "onMouseDown", (event) => {
        props.onClose();
        event.preventDefault();
        event.stopPropagation();
      });
      insertNode(_el$2, _el$3);
      setProp(_el$2, "id", "diff-file-menu");
      setProp(_el$2, "position", "absolute");
      setProp(_el$2, "height", 1);
      setProp(_el$2, "paddingLeft", 1);
      setProp(_el$2, "paddingRight", 1);
      setProp(_el$2, "onMouseOver", () => setHovered(true));
      setProp(_el$2, "onMouseOut", () => setHovered(false));
      setProp(_el$2, "onMouseDown", (event) => {
        if (event.button === MouseButton2.RIGHT) props.onClose();
        event.preventDefault();
        event.stopPropagation();
      });
      setProp(_el$2, "onMouseUp", (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (event.button === MouseButton2.LEFT) run();
      });
      setProp(_el$3, "selectable", false);
      setProp(_el$3, "wrapMode", "none");
      setProp(_el$3, "truncate", true);
      insert(_el$3, label);
      effect((_p$) => {
        var _v$ = dimensions().width, _v$2 = dimensions().height, _v$3 = Math.max(0, Math.min(props.state.x, dimensions().width - width())), _v$4 = Math.max(0, Math.min(props.state.y + 1, dimensions().height - 1)), _v$5 = width(), _v$6 = hovered() ? theme.background.action.primary.hovered : theme.background.raised.high, _v$7 = theme.text.base;
        _v$ !== _p$.e && (_p$.e = setProp(_el$, "width", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = setProp(_el$, "height", _v$2, _p$.t));
        _v$3 !== _p$.a && (_p$.a = setProp(_el$2, "left", _v$3, _p$.a));
        _v$4 !== _p$.o && (_p$.o = setProp(_el$2, "top", _v$4, _p$.o));
        _v$5 !== _p$.i && (_p$.i = setProp(_el$2, "width", _v$5, _p$.i));
        _v$6 !== _p$.n && (_p$.n = setProp(_el$2, "backgroundColor", _v$6, _p$.n));
        _v$7 !== _p$.s && (_p$.s = setProp(_el$3, "fg", _v$7, _p$.s));
        return _p$;
      }, {
        e: void 0,
        t: void 0,
        a: void 0,
        o: void 0,
        i: void 0,
        n: void 0,
        s: void 0
      });
      return _el$;
    }
  });
}

export { DiffFileMenu };
