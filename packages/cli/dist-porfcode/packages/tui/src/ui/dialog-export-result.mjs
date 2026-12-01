import { createComponent as createComponent2, createElement, createTextNode, insertNode, insert, effect, setProp } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, Show } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useNewDesigns } from '../config/index.mjs';
import { useClipboard } from '../context/clipboard.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme } from '../context/theme.mjs';
import { useDialog, DialogLayout, DialogHeader } from './dialog.mjs';
import { useToast } from './toast.mjs';

function DialogExportResult(props) {
  const dialog = useDialog();
  const theme = useTheme().surface("dialog");
  const clipboard = useClipboard();
  const toast = useToast();
  const newDesigns = useNewDesigns();
  const [copied, setCopied] = createSignal(false);
  const close = () => {
    props.onClose?.();
    dialog.clear();
  };
  const copy = () => {
    void clipboard.write(props.path).then(() => setCopied(true)).catch(toast.error);
  };
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [{
      bind: "return",
      title: "Close export result",
      group: "Dialog",
      run: close
    }]
  }));
  Keymap.createLayer(() => ({
    mode: "modal",
    enabled: newDesigns(),
    commands: [{
      bind: "c",
      title: "Copy export path",
      group: "Dialog",
      run: copy
    }]
  }));
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        title: "Session exported",
        onClose: close
      });
    },
    get footer() {
      return {
        actions: {
          primary: [copied() ? {
            title: "copied",
            key: "✓",
            color: theme.text.feedback.success.base,
            onTrigger: copy
          } : {
            title: "copy path",
            key: "c",
            onTrigger: copy
          }]
        }
      };
    },
    get legacyFooter() {
      return (() => {
        var _el$4 = createElement("box"), _el$5 = createElement("box"), _el$6 = createElement("text");
        insertNode(_el$4, _el$5);
        setProp(_el$4, "flexDirection", "row");
        setProp(_el$4, "justifyContent", "flex-end");
        setProp(_el$4, "gap", 1);
        insertNode(_el$5, _el$6);
        setProp(_el$5, "paddingLeft", 3);
        setProp(_el$5, "paddingRight", 3);
        setProp(_el$5, "onMouseUp", close);
        insertNode(_el$6, createTextNode(`Close`));
        effect((_p$) => {
          var _v$3 = theme.background.action.primary.focused, _v$4 = theme.text.action.primary.focused;
          _v$3 !== _p$.e && (_p$.e = setProp(_el$5, "backgroundColor", _v$3, _p$.e));
          _v$4 !== _p$.t && (_p$.t = setProp(_el$6, "fg", _v$4, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$4;
      })();
    },
    get children() {
      return createComponent2(Show, {
        get when() {
          return newDesigns();
        },
        get fallback() {
          return (() => {
            var _el$8 = createElement("text");
            insert(_el$8, () => props.path);
            effect((_$p) => setProp(_el$8, "fg", theme.text.base, _$p));
            return _el$8;
          })();
        },
        get children() {
          var _el$ = createElement("text"), _el$2 = createTextNode(`Saved to `), _el$3 = createElement("span");
          insertNode(_el$, _el$2);
          insertNode(_el$, _el$3);
          insert(_el$3, () => props.path);
          effect((_p$) => {
            var _v$ = theme.text.base, _v$2 = {
              fg: theme.text.muted,
              underline: true
            };
            _v$ !== _p$.e && (_p$.e = setProp(_el$, "fg", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = setProp(_el$3, "style", _v$2, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$;
        }
      });
    }
  });
}
DialogExportResult.show = (dialog, path) => new Promise((resolve) => {
  dialog.replace(() => createComponent2(DialogExportResult, {
    path,
    onClose: resolve
  }), resolve);
});

export { DialogExportResult };
