import { createComponent as createComponent2, createElement, setProp, insert, useTerminalDimensions, useKeyboard, insertNode, use, effect, createTextNode } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { define } from '../../../../plugin/src/tui/plugin.mjs';
import { createSignal, Show, createMemo } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { Spinner } from '../../component/spinner.mjs';
import { useConfig } from '../../config/index.mjs';
import { useClipboard } from '../../context/clipboard.mjs';
import { Keymap } from '../../context/keymap.mjs';
import { useTheme, useThemes } from '../../context/theme.mjs';
import { usePlugin } from '../../plugin/context.mjs';
import { DialogLayout, DialogBleed, DIALOG_INSET, DialogFooter, DialogHeader } from '../../ui/dialog.mjs';
import { useSessionLinks } from '../../ui/session-link.mjs';
import { useToast } from '../../ui/toast.mjs';
import { getScrollAcceleration } from '../../util/scroll.mjs';
import { TextAttributes2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const instructions = ["The user is asking a quick side question about the conversation so far.", "Answer directly and concisely in markdown from what you already know.", "Do not call any tools and do not take any actions."].join(" ");
const PromptBtw = define({
  id: "opencode.btw",
  setup(context) {
    const [pending, setPending] = createSignal(0);
    context.ui.slot({
      append: "prompt.footer.status",
      render: () => {
        const theme = useTheme();
        return createComponent2(Show, {
          get when() {
            return pending() > 0;
          },
          get children() {
            var _el$ = createElement("box");
            setProp(_el$, "flexShrink", 0);
            insert(_el$, createComponent2(Spinner, {
              get color() {
                return theme.hue.interactive[200];
              },
              children: "/btw"
            }));
            return _el$;
          }
        });
      }
    });
    context.ui.slot({
      append: "app",
      render() {
        const toast = useToast();
        const plugins = usePlugin();
        context.keymap.layer(() => ({
          mode: "global",
          commands: [{
            id: "session.aside",
            title: "Ask a side question",
            description: "One-shot answer from the session's context without adding to the conversation",
            group: "Session",
            palette: true,
            slash: {
              name: "btw",
              arguments: true
            },
            async run(input) {
              const route = context.ui.router.current();
              if (route.type !== "session") {
                toast.show({
                  message: "Open a session first",
                  variant: "warning"
                });
                return;
              }
              const question = input?.trim() || await context.ui.dialog.prompt({
                title: "/btw",
                placeholder: "Ask anything"
              });
              if (!question) return;
              setPending((count) => count + 1);
              await context.client.session.generate({
                sessionID: route.sessionID,
                prompt: [instructions, question].join("\n\n")
              }).then((result) => {
                context.ui.dialog.show(() => createComponent2(Answer, {
                  question,
                  get answer() {
                    return result.text.trim();
                  },
                  get markdown() {
                    return plugins.markdown;
                  }
                }));
                context.ui.dialog.set({
                  size: "large",
                  centered: true
                });
              }).catch((cause) => toast.error(cause)).finally(() => setPending((count) => count - 1));
            }
          }]
        }));
        return null;
      }
    });
  }
});
function Answer(props) {
  const toast = useToast();
  const clipboard = useClipboard();
  const theme = useTheme().surface("dialog");
  const overlay = useTheme();
  const syntax = useThemes().currentSyntax;
  const config = useConfig().data;
  const dimensions = useTerminalDimensions();
  const maxHeight = createMemo(() => Math.max(8, Math.floor(dimensions().height * 0.6)));
  const [copied, setCopied] = createSignal(false);
  let scroll;
  const copy = () => {
    void clipboard.write(props.answer).then(() => setCopied(true)).catch(toast.error);
  };
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [{
      bind: "c",
      title: "Copy answer",
      group: "Dialog",
      run: copy
    }]
  }));
  useKeyboard((event) => {
    if (!scroll) return;
    if (event.name === "up" || event.name === "k") return scroll.scrollBy(-1);
    if (event.name === "down" || event.name === "j") return scroll.scrollBy(1);
    if (event.name === "pageup") return scroll.scrollBy(-maxHeight());
    if (event.name === "pagedown") return scroll.scrollBy(maxHeight());
    if (event.name === "home") return scroll.scrollTo(0);
    if (event.name === "end") return scroll.scrollTo(scroll.scrollHeight);
  });
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        gap: 2,
        get titleView() {
          return (() => {
            var _el$6 = createElement("text");
            insertNode(_el$6, createTextNode(`/btw`));
            setProp(_el$6, "flexShrink", 0);
            effect((_p$) => {
              var _v$0 = TextAttributes2.BOLD, _v$1 = theme.text.base;
              _v$0 !== _p$.e && (_p$.e = setProp(_el$6, "attributes", _v$0, _p$.e));
              _v$1 !== _p$.t && (_p$.t = setProp(_el$6, "fg", _v$1, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$6;
          })();
        },
        get children() {
          var _el$5 = createElement("text");
          setProp(_el$5, "wrapMode", "none");
          setProp(_el$5, "flexGrow", 1);
          setProp(_el$5, "truncate", true);
          insert(_el$5, () => props.question.replace(/\s+/g, " "));
          effect((_$p) => setProp(_el$5, "fg", theme.text.muted, _$p));
          return _el$5;
        }
      });
    },
    get footer() {
      return {
        actions: {
          primary: [copied() ? {
            title: "✓ copied",
            color: theme.text.feedback.success.base,
            onTrigger: copy
          } : {
            title: "copy response",
            key: "c",
            onTrigger: copy
          }]
        }
      };
    },
    get legacyFooter() {
      return createComponent2(DialogFooter, {
        get actions() {
          return {
            secondary: [copied() ? {
              title: "✓ copied",
              color: theme.text.feedback.success.base,
              onTrigger: copy
            } : {
              title: "copy",
              key: "c",
              onTrigger: copy
            }, {
              title: "scroll",
              key: "j/k ↑/↓"
            }]
          };
        }
      });
    },
    get children() {
      return createComponent2(DialogBleed, {
        get children() {
          var _el$2 = createElement("scrollbox"), _el$3 = createElement("box"), _el$4 = createElement("markdown");
          insertNode(_el$2, _el$3);
          use((element) => scroll = element, _el$2);
          setProp(_el$2, "contentOptions", {
            minHeight: 0
          });
          setProp(_el$2, "scrollbarOptions", {
            visible: false
          });
          insertNode(_el$3, _el$4);
          setProp(_el$3, "paddingLeft", DIALOG_INSET);
          setProp(_el$3, "paddingRight", DIALOG_INSET);
          setProp(_el$3, "paddingTop", 1);
          setProp(_el$3, "paddingBottom", 1);
          var _ref$ = useSessionLinks();
          typeof _ref$ === "function" && use(_ref$, _el$4);
          setProp(_el$4, "conceal", true);
          effect((_p$) => {
            var _v$ = maxHeight(), _v$2 = overlay.background.raised.high, _v$3 = getScrollAcceleration(config), _v$4 = syntax(), _v$5 = props.markdown(), _v$6 = props.answer, _v$7 = {
              style: "grid",
              cellPaddingX: 1,
              borderColor: overlay.border.base
            }, _v$8 = overlay.markdown.text, _v$9 = overlay.background.raised.high;
            _v$ !== _p$.e && (_p$.e = setProp(_el$2, "maxHeight", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "backgroundColor", _v$2, _p$.t));
            _v$3 !== _p$.a && (_p$.a = setProp(_el$2, "scrollAcceleration", _v$3, _p$.a));
            _v$4 !== _p$.o && (_p$.o = setProp(_el$4, "syntaxStyle", _v$4, _p$.o));
            _v$5 !== _p$.i && (_p$.i = setProp(_el$4, "renderBlock", _v$5, _p$.i));
            _v$6 !== _p$.n && (_p$.n = setProp(_el$4, "content", _v$6, _p$.n));
            _v$7 !== _p$.s && (_p$.s = setProp(_el$4, "tableOptions", _v$7, _p$.s));
            _v$8 !== _p$.h && (_p$.h = setProp(_el$4, "fg", _v$8, _p$.h));
            _v$9 !== _p$.r && (_p$.r = setProp(_el$4, "bg", _v$9, _p$.r));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0,
            i: void 0,
            n: void 0,
            s: void 0,
            h: void 0,
            r: void 0
          });
          return _el$2;
        }
      });
    }
  });
}

export { Answer, PromptBtw as default };
