import { createElement, insertNode, setProp, insert, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { openUrl } from '../../../util/src/open.mjs';

function Link(props) {
  const displayText = props.children ?? props.href;
  return (() => {
    var _el$ = createElement("text"), _el$2 = createElement("a");
    insertNode(_el$, _el$2);
    setProp(_el$, "onMouseUp", () => {
      openUrl(props.href).catch(() => {
      });
    });
    insert(_el$2, displayText);
    effect((_p$) => {
      var _v$ = props.fg, _v$2 = props.bg, _v$3 = props.width, _v$4 = props.wrapMode, _v$5 = props.href;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "fg", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "bg", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$, "width", _v$3, _p$.a));
      _v$4 !== _p$.o && (_p$.o = setProp(_el$, "wrapMode", _v$4, _p$.o));
      _v$5 !== _p$.i && (_p$.i = setProp(_el$2, "href", _v$5, _p$.i));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0
    });
    return _el$;
  })();
}
function clickedLink(renderer, event) {
  if (!plainClick(renderer, event)) return;
  return renderer.getLinkAt(event.x, event.y) ?? void 0;
}
function urlRanges(text) {
  return Array.from(text.matchAll(/https?:\/\/[^\s<>"'`]+/g)).flatMap((match) => {
    const href = match[0].replace(/[),.;:!?\]]+$/, "");
    if (!URL.canParse(href)) return [];
    return [{
      start: match.index,
      end: match.index + href.length,
      href
    }];
  });
}
function plainClick(renderer, event) {
  if (!event.isDragging || event.modifiers.ctrl || event.modifiers.alt || event.modifiers.shift) return false;
  const selection = renderer.getSelection();
  return selection?.isStart === true && selection.behavior === "cell";
}

export { Link, clickedLink, plainClick, urlRanges };
