import { useTerminalDimensions, useKeyboard, createComponent as createComponent2, createElement, insertNode, use, setProp, insert, effect, createTextNode } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal, Show } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useConfig } from '../config/index.mjs';
import { useClipboard } from '../context/clipboard.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useLocation } from '../context/location.mjs';
import { useRoute } from '../context/route.mjs';
import { getScrollAcceleration } from '../util/scroll.mjs';
import { useTheme } from '../context/theme.mjs';
import { emptyPrompt } from '../prompt/history.mjs';
import { useDialog, DialogLayout, DialogFooter, DialogHeader, dialogWidth, DIALOG_INSET } from '../ui/dialog.mjs';
import { FilePath } from '../ui/file-path.mjs';
import { useToast } from '../ui/toast.mjs';
import { errorDetails } from '../util/error-details.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function DialogErrorDetails(props) {
  const clipboard = useClipboard();
  const dialog = useDialog();
  const location = useLocation();
  const route = useRoute();
  const toast = useToast();
  const theme = useTheme().surface("dialog");
  const dimensions = useTerminalDimensions();
  const config = useConfig().data;
  const [copied, setCopied] = createSignal(false);
  let scroll;
  const copy = () => {
    void clipboard.write(errorDetails(props).text).then(() => setCopied(true)).catch(toast.error);
  };
  const investigate = () => {
    route.navigate({
      type: "home",
      location: location.ref,
      prompt: {
        ...emptyPrompt(),
        text: errorDetails(props).prompt
      }
    });
    dialog.clear();
  };
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [{
      bind: "escape",
      title: "Back",
      group: "Dialog",
      run: props.onBack
    }, {
      bind: "c",
      title: "Copy details",
      group: "Dialog",
      run: copy
    }, {
      bind: "i",
      title: "Investigate error",
      group: "Dialog",
      run: investigate
    }]
  }));
  const actions = () => [{
    title: "investigate",
    key: "i",
    onTrigger: investigate
  }, copied() ? {
    title: "✓ copied",
    color: theme.text.feedback.success.base,
    onTrigger: copy
  } : {
    title: "copy details",
    key: "c",
    onTrigger: copy
  }];
  useKeyboard((event) => {
    if (event.name === "up") return scroll?.scrollBy(-1);
    if (event.name === "down") return scroll?.scrollBy(1);
    if (event.name === "pageup") return scroll?.scrollBy(-20);
    if (event.name === "pagedown") return scroll?.scrollBy(20);
    if (event.name === "home") return scroll?.scrollTo(0);
    if (event.name === "end" && scroll) return scroll.scrollTo(scroll.scrollHeight);
  });
  return createComponent2(DialogLayout, {
    get header() {
      return (() => {
        var _el$5 = createElement("box");
        insert(_el$5, createComponent2(DialogHeader, {
          gap: 2,
          get onClose() {
            return props.onBack;
          },
          get titleView() {
            return (() => {
              var _el$6 = createElement("text");
              setProp(_el$6, "flexGrow", 1);
              setProp(_el$6, "minWidth", 0);
              setProp(_el$6, "wrapMode", "none");
              setProp(_el$6, "truncate", true);
              insert(_el$6, () => props.title);
              effect((_p$) => {
                var _v$3 = TextAttributes2.BOLD, _v$4 = theme.text.base;
                _v$3 !== _p$.e && (_p$.e = setProp(_el$6, "attributes", _v$3, _p$.e));
                _v$4 !== _p$.t && (_p$.t = setProp(_el$6, "fg", _v$4, _p$.t));
                return _p$;
              }, {
                e: void 0,
                t: void 0
              });
              return _el$6;
            })();
          }
        }), null);
        insert(_el$5, createComponent2(Show, {
          get when() {
            return props.source;
          },
          children: (source) => createComponent2(FilePath, {
            get value() {
              return source();
            },
            get maxWidth() {
              return Math.min(dialogWidth(dialog.size), dimensions().width - 2) - DIALOG_INSET * 2;
            },
            get fg() {
              return theme.text.muted;
            }
          })
        }), null);
        return _el$5;
      })();
    },
    get footer() {
      return {
        actions: {
          primary: actions()
        }
      };
    },
    get legacyFooter() {
      return createComponent2(DialogFooter, {
        get actions() {
          return {
            secondary: actions(),
            primary: [{
              title: "scroll",
              key: "↑/↓"
            }]
          };
        }
      });
    },
    get children() {
      return [(() => {
        var _el$ = createElement("scrollbox"), _el$2 = createElement("text");
        insertNode(_el$, _el$2);
        use((element) => scroll = element, _el$);
        setProp(_el$, "maxHeight", 20);
        setProp(_el$, "contentOptions", {
          minHeight: 0
        });
        setProp(_el$, "scrollbarOptions", {
          visible: false
        });
        setProp(_el$2, "wrapMode", "word");
        insert(_el$2, () => props.error);
        effect((_p$) => {
          var _v$ = getScrollAcceleration(config), _v$2 = theme.text.base;
          _v$ !== _p$.e && (_p$.e = setProp(_el$, "scrollAcceleration", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "fg", _v$2, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$;
      })(), createComponent2(Show, {
        get when() {
          return props.diagnosticRef;
        },
        get children() {
          var _el$3 = createElement("text"), _el$4 = createTextNode(`Reference: `);
          insertNode(_el$3, _el$4);
          insert(_el$3, () => props.diagnosticRef, null);
          effect((_$p) => setProp(_el$3, "fg", theme.text.muted, _$p));
          return _el$3;
        }
      })];
    }
  });
}

export { DialogErrorDetails };
