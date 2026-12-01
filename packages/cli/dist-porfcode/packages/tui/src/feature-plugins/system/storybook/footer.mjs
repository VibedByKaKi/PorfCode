import { createElement, insertNode, setProp, insert, createComponent as createComponent2, createTextNode, effect } from '../../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { Show, For } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

function StoryFooter(props) {
  const theme = props.context.theme;
  return (() => {
    var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("text"), _el$9 = createElement("box"), _el$0 = createElement("box");
    insertNode(_el$, _el$2);
    insertNode(_el$, _el$9);
    insertNode(_el$, _el$0);
    setProp(_el$, "flexShrink", 0);
    setProp(_el$, "flexDirection", "column");
    insertNode(_el$2, _el$3);
    setProp(_el$2, "height", 1);
    setProp(_el$2, "paddingLeft", 1);
    setProp(_el$2, "paddingRight", 1);
    setProp(_el$2, "flexDirection", "row");
    insert(_el$3, () => props.title);
    insert(_el$2, createComponent2(Show, {
      get when() {
        return props.details?.length;
      },
      get children() {
        var _el$4 = createElement("text"), _el$5 = createTextNode(` · `);
        insertNode(_el$4, _el$5);
        insert(_el$4, () => props.details?.join(" · "), null);
        effect((_$p) => setProp(_el$4, "fg", theme.text.muted, _$p));
        return _el$4;
      }
    }), null);
    insert(_el$, createComponent2(Show, {
      get when() {
        return props.status || props.message;
      },
      get children() {
        var _el$6 = createElement("box"), _el$7 = createElement("text"), _el$8 = createElement("span");
        insertNode(_el$6, _el$7);
        setProp(_el$6, "height", 1);
        setProp(_el$6, "paddingLeft", 1);
        setProp(_el$6, "paddingRight", 1);
        setProp(_el$6, "flexDirection", "row");
        insertNode(_el$7, _el$8);
        setProp(_el$7, "wrapMode", "none");
        insert(_el$7, () => props.status ?? "", _el$8);
        insert(_el$8, () => props.status && props.message ? " · " : "", null);
        insert(_el$8, () => props.message ?? "", null);
        effect((_p$) => {
          var _v$ = theme.text.base, _v$2 = {
            fg: theme.text.muted
          };
          _v$ !== _p$.e && (_p$.e = setProp(_el$7, "fg", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$8, "style", _v$2, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$6;
      }
    }), _el$9);
    setProp(_el$9, "paddingLeft", 1);
    setProp(_el$9, "paddingRight", 1);
    setProp(_el$9, "flexDirection", "row");
    setProp(_el$9, "flexWrap", "wrap");
    setProp(_el$9, "columnGap", 1);
    insert(_el$9, createComponent2(For, {
      get each() {
        return props.controls;
      },
      children: (control) => (() => {
        var _el$1 = createElement("text"), _el$10 = createTextNode(` `), _el$11 = createElement("span");
        insertNode(_el$1, _el$10);
        insertNode(_el$1, _el$11);
        setProp(_el$1, "wrapMode", "none");
        setProp(_el$1, "flexShrink", 0);
        insert(_el$1, () => control.shortcut, _el$10);
        insert(_el$11, () => control.label);
        effect((_p$) => {
          var _v$5 = theme.text.base, _v$6 = {
            fg: theme.text.muted
          };
          _v$5 !== _p$.e && (_p$.e = setProp(_el$1, "fg", _v$5, _p$.e));
          _v$6 !== _p$.t && (_p$.t = setProp(_el$11, "style", _v$6, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$1;
      })()
    }));
    setProp(_el$0, "height", 1);
    effect((_p$) => {
      var _v$3 = theme.background.raised.base, _v$4 = theme.text.base;
      _v$3 !== _p$.e && (_p$.e = setProp(_el$, "backgroundColor", _v$3, _p$.e));
      _v$4 !== _p$.t && (_p$.t = setProp(_el$3, "fg", _v$4, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$;
  })();
}

export { StoryFooter };
