import { createComponent as createComponent2, createElement, insert, effect, setProp, insertNode, createTextNode } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme } from '../context/theme.mjs';
import { useDialog, DialogLayout, DialogHeader } from './dialog.mjs';

function DialogAlert(props) {
  const dialog = useDialog();
  const theme = useTheme().surface("dialog");
  const confirm = () => {
    props.onConfirm?.();
    dialog.clear();
  };
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [{
      bind: "return",
      title: "Confirm alert",
      group: "Dialog",
      run: confirm
    }]
  }));
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        get title() {
          return props.title;
        }
      });
    },
    footer: {
      actions: {
        primary: [{
          title: "ok",
          key: "enter",
          onTrigger: confirm
        }]
      }
    },
    get legacyFooter() {
      return (() => {
        var _el$2 = createElement("box"), _el$3 = createElement("box"), _el$4 = createElement("text");
        insertNode(_el$2, _el$3);
        setProp(_el$2, "flexDirection", "row");
        setProp(_el$2, "justifyContent", "flex-end");
        insertNode(_el$3, _el$4);
        setProp(_el$3, "paddingLeft", 3);
        setProp(_el$3, "paddingRight", 3);
        setProp(_el$3, "onMouseUp", confirm);
        insertNode(_el$4, createTextNode(`ok`));
        effect((_p$) => {
          var _v$ = theme.background.action.primary.focused, _v$2 = theme.text.action.primary.focused;
          _v$ !== _p$.e && (_p$.e = setProp(_el$3, "backgroundColor", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$4, "fg", _v$2, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$2;
      })();
    },
    get children() {
      var _el$ = createElement("text");
      insert(_el$, () => props.message);
      effect((_$p) => setProp(_el$, "fg", theme.text.muted, _$p));
      return _el$;
    }
  });
}

export { DialogAlert };
