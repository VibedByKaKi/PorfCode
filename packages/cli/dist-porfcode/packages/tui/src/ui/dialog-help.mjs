import { createComponent as createComponent2, createElement, createTextNode, insertNode, insert, effect, setProp } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme } from '../context/theme.mjs';
import { useDialog, DialogLayout, DialogHeader } from './dialog.mjs';

function DialogHelp() {
  const dialog = useDialog();
  const theme = useTheme().surface("dialog");
  const shortcuts = Keymap.useShortcuts();
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [{
      bind: "return",
      title: "Close help",
      group: "Dialog",
      run: () => dialog.clear()
    }, {
      bind: "escape",
      title: "Close help",
      group: "Dialog",
      run: () => dialog.clear()
    }]
  }));
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        title: "Help",
        closeLabel: "esc/enter"
      });
    },
    footer: {
      actions: {
        primary: [{
          title: "ok",
          key: "enter",
          onTrigger: () => dialog.clear()
        }]
      }
    },
    get legacyFooter() {
      return (() => {
        var _el$4 = createElement("box"), _el$5 = createElement("box"), _el$6 = createElement("text");
        insertNode(_el$4, _el$5);
        setProp(_el$4, "flexDirection", "row");
        setProp(_el$4, "justifyContent", "flex-end");
        insertNode(_el$5, _el$6);
        setProp(_el$5, "paddingLeft", 3);
        setProp(_el$5, "paddingRight", 3);
        setProp(_el$5, "onMouseUp", () => dialog.clear());
        insertNode(_el$6, createTextNode(`ok`));
        effect((_p$) => {
          var _v$ = theme.background.action.primary.focused, _v$2 = theme.text.action.primary.focused;
          _v$ !== _p$.e && (_p$.e = setProp(_el$5, "backgroundColor", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$6, "fg", _v$2, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$4;
      })();
    },
    get children() {
      var _el$ = createElement("text"), _el$2 = createTextNode(`Press `), _el$3 = createTextNode(` to see all available actions and commands in any context.`);
      insertNode(_el$, _el$2);
      insertNode(_el$, _el$3);
      insert(_el$, () => shortcuts.get("command.palette.show"), _el$3);
      effect((_$p) => setProp(_el$, "fg", theme.text.muted, _$p));
      return _el$;
    }
  });
}

export { DialogHelp };
