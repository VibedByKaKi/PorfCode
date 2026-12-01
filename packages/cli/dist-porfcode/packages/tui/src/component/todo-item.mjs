import { createElement, createTextNode, insertNode, setProp, insert, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { todoMarker } from '../util/todo.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function TodoItem(props) {
  const fg = () => {
    if (props.todo.status === "in_progress") return props.theme.text.feedback.warning.base;
    if (props.todo.status === "cancelled") return props.theme.text.faint;
    return props.theme.text.muted;
  };
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("text"), _el$3 = createTextNode(` `), _el$4 = createElement("text");
    insertNode(_el$, _el$2);
    insertNode(_el$, _el$4);
    setProp(_el$, "flexDirection", "row");
    setProp(_el$, "gap", 0);
    insertNode(_el$2, _el$3);
    setProp(_el$2, "flexShrink", 0);
    insert(_el$2, () => todoMarker(props.todo.status), _el$3);
    setProp(_el$4, "flexGrow", 1);
    setProp(_el$4, "wrapMode", "word");
    insert(_el$4, () => props.todo.content);
    effect((_p$) => {
      var _v$ = fg(), _v$2 = fg(), _v$3 = props.todo.status === "cancelled" ? TextAttributes2.STRIKETHROUGH : void 0;
      _v$ !== _p$.e && (_p$.e = setProp(_el$2, "fg", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$4, "fg", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$4, "attributes", _v$3, _p$.a));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0
    });
    return _el$;
  })();
}

export { TodoItem };
