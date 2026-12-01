import { createComponent as createComponent2, createElement, insertNode, setProp, insert, effect, createTextNode } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, createMemo, For } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme } from '../context/theme.mjs';
import { useDialog, DialogLayout, DialogHeader } from '../ui/dialog.mjs';
import { useRoute } from '../context/route.mjs';
import { useLocal } from '../context/local.mjs';
import { useClipboard } from '../context/clipboard.mjs';
import { useToast } from '../ui/toast.mjs';
import { describeOS, describeTerminal } from '../util/system.mjs';
import { useTuiApp } from '../context/runtime.mjs';
import { useNewDesigns } from '../config/index.mjs';

function DialogDebug() {
  const theme = useTheme();
  const dialog = useDialog();
  const route = useRoute();
  const local = useLocal();
  const clipboard = useClipboard();
  const toast = useToast();
  const app = useTuiApp();
  const newDesigns = useNewDesigns();
  const [copied, setCopied] = createSignal(false);
  dialog.setSize("large");
  const entries = createMemo(() => {
    const model = local.model.current();
    return [{
      label: "Version",
      value: `${app.version} (${app.channel})`
    }, {
      label: "Date",
      value: (/* @__PURE__ */ new Date()).toISOString()
    }, {
      label: "OS",
      value: describeOS()
    }, {
      label: "Terminal",
      value: describeTerminal()
    }, {
      label: "Session ID",
      value: route.data.type === "session" ? route.data.sessionID : "n/a"
    }, {
      label: "Model",
      value: model ? `${model.providerID}/${model.modelID}` : "n/a"
    }];
  });
  const copy = () => {
    const text = entries().map((entry) => `${entry.label}: ${entry.value}`).join("\n");
    void clipboard.write(text).then(() => {
      setCopied(true);
      toast.show({
        message: "Debug info copied to clipboard",
        variant: "info"
      });
    }).catch(toast.error);
  };
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [{
      bind: newDesigns() ? "c" : "return",
      title: "Copy debug info",
      group: "Dialog",
      run: copy
    }]
  }));
  const copyAction = () => ({
    title: copied() ? "✓ copied" : "copy",
    key: newDesigns() ? "c" : "enter",
    color: copied() ? theme.text.feedback.success.base : void 0,
    onTrigger: copy
  });
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        title: "Debug",
        description: "Share this when reporting an issue"
      });
    },
    get footer() {
      return {
        actions: {
          primary: [copyAction()]
        },
        get children() {
          if (newDesigns()) return void 0;
          return (() => {
            var _el$ = createElement("text");
            insertNode(_el$, createTextNode(`Share this when reporting an issue.`));
            effect((_$p) => setProp(_el$, "fg", theme.text.muted, _$p));
            return _el$;
          })();
        }
      };
    },
    get children() {
      return createComponent2(For, {
        get each() {
          return entries();
        },
        children: (entry) => (() => {
          var _el$3 = createElement("box"), _el$4 = createElement("text"), _el$5 = createElement("text");
          insertNode(_el$3, _el$4);
          insertNode(_el$3, _el$5);
          setProp(_el$3, "flexDirection", "row");
          setProp(_el$3, "gap", 1);
          setProp(_el$4, "flexShrink", 0);
          insert(_el$4, () => entry.label.padEnd(10));
          setProp(_el$5, "wrapMode", "word");
          insert(_el$5, () => entry.value);
          effect((_p$) => {
            var _v$ = theme.text.muted, _v$2 = theme.text.base;
            _v$ !== _p$.e && (_p$.e = setProp(_el$4, "fg", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = setProp(_el$5, "fg", _v$2, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$3;
        })()
      });
    }
  });
}

export { DialogDebug };
