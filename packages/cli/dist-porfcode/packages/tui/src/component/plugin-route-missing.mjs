import { createElement, createTextNode, insertNode, setProp, insert, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { useTheme } from '../context/theme.mjs';

function PluginRouteMissing(props) {
  const theme = useTheme();
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("text"), _el$3 = createTextNode(`Unknown plugin route: `), _el$4 = createTextNode(`/`), _el$5 = createElement("box"), _el$6 = createElement("text");
    insertNode(_el$, _el$2);
    insertNode(_el$, _el$5);
    setProp(_el$, "width", "100%");
    setProp(_el$, "height", "100%");
    setProp(_el$, "alignItems", "center");
    setProp(_el$, "justifyContent", "center");
    setProp(_el$, "flexDirection", "column");
    setProp(_el$, "gap", 1);
    insertNode(_el$2, _el$3);
    insertNode(_el$2, _el$4);
    insert(_el$2, () => props.id, _el$4);
    insert(_el$2, () => props.name, null);
    insertNode(_el$5, _el$6);
    setProp(_el$5, "paddingLeft", 1);
    setProp(_el$5, "paddingRight", 1);
    insertNode(_el$6, createTextNode(`go home`));
    effect((_p$) => {
      var _v$ = theme.text.feedback.warning.base, _v$2 = props.onHome, _v$3 = theme.background.action.primary.hovered, _v$4 = theme.text.action.primary.hovered;
      _v$ !== _p$.e && (_p$.e = setProp(_el$2, "fg", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$5, "onMouseUp", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$5, "backgroundColor", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$6, "fg", _v$4, _p$.o));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0
    });
    return _el$;
  })();
}

export { PluginRouteMissing };
