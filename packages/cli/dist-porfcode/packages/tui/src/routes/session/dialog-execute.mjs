import { useTerminalDimensions, createComponent as createComponent2, createElement, insertNode, use, setProp, createTextNode, insert, effect } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal, createMemo, Show, onCleanup } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import stripAnsi from '../../../../../node_modules/.bun/strip-ansi@7.1.2/node_modules/strip-ansi/index.mjs';
import { useConfig } from '../../config/index.mjs';
import { useClipboard } from '../../context/clipboard.mjs';
import { Keymap } from '../../context/keymap.mjs';
import { useTheme, useThemes } from '../../context/theme.mjs';
import { useDialog, DialogLayout, DialogBleed, DIALOG_INSET, DialogFooter, DialogHeader, dialogWidth } from '../../ui/dialog.mjs';
import { useToast } from '../../ui/toast.mjs';
import { duration } from '../../../../util/src/duration.mjs';
import { getScrollAcceleration } from '../../util/scroll.mjs';
import { formatExecuteOutput } from '../../../../util/src/execute-output.mjs';
import { TextAttributes2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function DialogExecute(props) {
  const dialog = useDialog();
  const clipboard = useClipboard();
  const toast = useToast();
  const theme = useTheme().surface("dialog");
  const contentTheme = useTheme();
  const dimensions = useTerminalDimensions();
  const config = useConfig().data;
  const [copied, setCopied] = createSignal();
  const maxHeight = createMemo(() => Math.max(3, Math.floor(dimensions().height * 0.7) - 6));
  let scroll;
  dialog.setSize("xlarge");
  dialog.setCentered(true);
  const code = createMemo(() => executeCode(props.part.state.input));
  const text = createMemo(() => outputText(props.part.state));
  const highlighted = createMemo(() => {
    const value = text();
    return value ? highlightedOutput(value) : void 0;
  });
  const failed = createMemo(() => {
    const state = props.part.state;
    if (state.status === "error") return true;
    if (state.status === "streaming") return false;
    return state.metadata?.error === true;
  });
  const digits = createMemo(() => String(Math.max(lineCount(code()), lineCount(highlighted()?.json), 1)).length);
  const height = createMemo(() => {
    const width = Math.max(20, Math.min(dialogWidth(dialog.size), dimensions().width - 2) - DIALOG_INSET * 2);
    const codeWidth = Math.max(1, width - digits() - 1);
    const body = highlighted();
    const outputRows = body ? wrappedRows(body.json, codeWidth) + wrappedRows(body.rest, codeWidth) : wrappedRows(text(), width) || 1;
    return Math.min(maxHeight(), (wrappedRows(code(), codeWidth) || 1) + outputRows + 5);
  });
  const status = createMemo(() => {
    const state = props.part.state;
    if (state.status === "streaming") return "Receiving code…";
    if (state.status === "running") return "Running";
    const duration$1 = props.part.time.completed ? ` · ${duration(props.part.time.completed - (props.part.time.ran ?? props.part.time.created))}` : "";
    if (failed()) return `Failed${duration$1}`;
    return `Completed${duration$1}`;
  });
  const copy = (kind) => {
    const value = kind === "code" ? code() : text();
    if (!value) return;
    void clipboard.write(value).then(() => setCopied(kind)).catch(toast.error);
  };
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [{
      bind: "up",
      title: "Scroll up",
      group: "Execute",
      run: () => scroll?.scrollBy(-1)
    }, {
      bind: "down",
      title: "Scroll down",
      group: "Execute",
      run: () => scroll?.scrollBy(1)
    }, {
      bind: "pageup",
      title: "Previous page",
      group: "Execute",
      run: () => scroll?.scrollBy(-maxHeight())
    }, {
      bind: "pagedown",
      title: "Next page",
      group: "Execute",
      run: () => scroll?.scrollBy(maxHeight())
    }, {
      bind: "home",
      title: "Scroll to code",
      group: "Execute",
      run: () => scroll?.scrollTo(0)
    }, {
      bind: "end",
      title: "Scroll to output",
      group: "Execute",
      run: () => scroll?.scrollTo(Infinity)
    }, {
      bind: "c",
      title: "Copy code",
      group: "Execute",
      run: () => copy("code")
    }, {
      bind: "o",
      title: "Copy output",
      group: "Execute",
      run: () => copy("output")
    }]
  }));
  const copyActions = () => [copied() === "code" ? {
    title: "✓ copied",
    color: theme.text.feedback.success.base,
    onTrigger: () => copy("code")
  } : {
    title: "copy code",
    key: "c",
    onTrigger: () => copy("code")
  }, copied() === "output" ? {
    title: "✓ copied",
    color: theme.text.feedback.success.base,
    onTrigger: () => copy("output")
  } : {
    title: "copy output",
    key: "o",
    onTrigger: () => copy("output")
  }];
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        gap: 2,
        get titleView() {
          return (() => {
            var _el$0 = createElement("text");
            insertNode(_el$0, createTextNode(`execute`));
            setProp(_el$0, "flexGrow", 1);
            effect((_p$) => {
              var _v$8 = theme.text.base, _v$9 = TextAttributes2.BOLD;
              _v$8 !== _p$.e && (_p$.e = setProp(_el$0, "fg", _v$8, _p$.e));
              _v$9 !== _p$.t && (_p$.t = setProp(_el$0, "attributes", _v$9, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$0;
          })();
        },
        get children() {
          var _el$9 = createElement("text");
          insert(_el$9, status);
          effect((_$p) => setProp(_el$9, "fg", failed() ? theme.text.feedback.error.base : theme.text.muted, _$p));
          return _el$9;
        }
      });
    },
    get footer() {
      return {
        actions: {
          primary: copyActions()
        }
      };
    },
    footerGap: 0,
    get legacyFooter() {
      return createComponent2(DialogFooter, {
        get actions() {
          return {
            secondary: [{
              title: "scroll",
              key: "↑/↓"
            }, ...copyActions(), {
              title: "back",
              key: "esc",
              onTrigger: () => dialog.clear()
            }]
          };
        }
      });
    },
    get children() {
      return createComponent2(DialogBleed, {
        get children() {
          var _el$ = createElement("scrollbox"), _el$2 = createElement("box"), _el$3 = createElement("box"), _el$4 = createElement("text"), _el$6 = createElement("box"), _el$7 = createElement("text");
          insertNode(_el$, _el$2);
          use((value) => scroll = value, _el$);
          setProp(_el$, "id", "execute-detail-scroll");
          setProp(_el$, "contentOptions", {
            minHeight: 0
          });
          setProp(_el$, "scrollbarOptions", {
            visible: false
          });
          insertNode(_el$2, _el$3);
          insertNode(_el$2, _el$6);
          setProp(_el$2, "gap", 1);
          setProp(_el$2, "paddingLeft", DIALOG_INSET);
          setProp(_el$2, "paddingRight", DIALOG_INSET);
          setProp(_el$2, "paddingTop", 1);
          setProp(_el$2, "paddingBottom", 1);
          insertNode(_el$3, _el$4);
          insertNode(_el$4, createTextNode(`Code`));
          insert(_el$3, createComponent2(Show, {
            get when() {
              return code();
            },
            get fallback() {
              return (() => {
                var _el$10 = createElement("text");
                insertNode(_el$10, createTextNode(`Waiting for code…`));
                effect((_$p) => setProp(_el$10, "fg", contentTheme.text.muted, _$p));
                return _el$10;
              })();
            },
            children: (value) => createComponent2(GutteredCode, {
              get content() {
                return value();
              },
              filetype: "typescript",
              get digits() {
                return digits();
              }
            })
          }), null);
          insertNode(_el$6, _el$7);
          insertNode(_el$7, createTextNode(`Output`));
          insert(_el$6, createComponent2(Show, {
            get when() {
              return highlighted();
            },
            get fallback() {
              return (() => {
                var _el$12 = createElement("text");
                setProp(_el$12, "wrapMode", "word");
                insert(_el$12, () => text() ?? (props.part.state.status === "completed" ? "No output" : "Waiting for output…"));
                effect((_$p) => setProp(_el$12, "fg", text() ? failed() ? contentTheme.text.feedback.error.base : contentTheme.text.base : contentTheme.text.muted, _$p));
                return _el$12;
              })();
            },
            children: (body) => [createComponent2(GutteredCode, {
              get content() {
                return body().json;
              },
              filetype: "json",
              get digits() {
                return digits();
              }
            }), createComponent2(Show, {
              get when() {
                return body().rest;
              },
              children: (rest) => (() => {
                var _el$13 = createElement("box"), _el$14 = createElement("text");
                insertNode(_el$13, _el$14);
                setProp(_el$14, "wrapMode", "word");
                insert(_el$14, rest);
                effect((_p$) => {
                  var _v$0 = digits() + 1, _v$1 = failed() ? contentTheme.text.feedback.error.base : contentTheme.text.base;
                  _v$0 !== _p$.e && (_p$.e = setProp(_el$13, "paddingLeft", _v$0, _p$.e));
                  _v$1 !== _p$.t && (_p$.t = setProp(_el$14, "fg", _v$1, _p$.t));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0
                });
                return _el$13;
              })()
            })]
          }), null);
          effect((_p$) => {
            var _v$ = height(), _v$2 = contentTheme.background.raised.high, _v$3 = getScrollAcceleration(config), _v$4 = contentTheme.text.muted, _v$5 = TextAttributes2.BOLD, _v$6 = contentTheme.text.muted, _v$7 = TextAttributes2.BOLD;
            _v$ !== _p$.e && (_p$.e = setProp(_el$, "height", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = setProp(_el$, "backgroundColor", _v$2, _p$.t));
            _v$3 !== _p$.a && (_p$.a = setProp(_el$, "scrollAcceleration", _v$3, _p$.a));
            _v$4 !== _p$.o && (_p$.o = setProp(_el$4, "fg", _v$4, _p$.o));
            _v$5 !== _p$.i && (_p$.i = setProp(_el$4, "attributes", _v$5, _p$.i));
            _v$6 !== _p$.n && (_p$.n = setProp(_el$7, "fg", _v$6, _p$.n));
            _v$7 !== _p$.s && (_p$.s = setProp(_el$7, "attributes", _v$7, _p$.s));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0,
            i: void 0,
            n: void 0,
            s: void 0
          });
          return _el$;
        }
      });
    }
  });
}
function executeCode(input) {
  if (typeof input === "string") return;
  return typeof input.code === "string" && input.code ? input.code : void 0;
}
function outputText(state) {
  if (state.status === "error") return stripAnsi(state.error.message) || void 0;
  if (state.status !== "completed") return;
  const text = stripAnsi(state.content.flatMap((item) => item.type === "text" ? [item.text] : []).join("\n").trim());
  return text || void 0;
}
function highlightedOutput(text) {
  const formatted = formatExecuteOutput(text);
  if (formatted.json === void 0) return;
  return {
    json: formatted.json,
    rest: formatted.rest
  };
}
function lineCount(text) {
  return text ? text.split("\n").length : 0;
}
function wrappedRows(text, width) {
  if (!text) return 0;
  return text.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / width)), 0);
}
function GutteredCode(props) {
  const theme = useTheme();
  const syntax = useThemes().currentSyntax;
  const [info, setInfo] = createSignal();
  const gutter = createMemo(() => {
    const sources = info()?.lineSources ?? props.content.split("\n").map((_, index) => index);
    return sources.map((source, index) => (sources[index - 1] === source ? "" : String(source + 1)).padEnd(props.digits)).join("\n");
  });
  const track = (block) => {
    const update = () => setInfo({
      ...block.lineInfo
    });
    block.on("line-info-change", update);
    onCleanup(() => block.off("line-info-change", update));
  };
  return (() => {
    var _el$15 = createElement("box"), _el$16 = createElement("text"), _el$17 = createElement("box"), _el$18 = createElement("code");
    insertNode(_el$15, _el$16);
    insertNode(_el$15, _el$17);
    setProp(_el$15, "flexDirection", "row");
    setProp(_el$15, "gap", 1);
    setProp(_el$15, "width", "100%");
    setProp(_el$16, "flexShrink", 0);
    insert(_el$16, gutter);
    insertNode(_el$17, _el$18);
    setProp(_el$17, "flexGrow", 1);
    setProp(_el$17, "flexShrink", 1);
    setProp(_el$17, "minWidth", 0);
    use(track, _el$18);
    setProp(_el$18, "width", "100%");
    setProp(_el$18, "conceal", false);
    setProp(_el$18, "wrapMode", "char");
    effect((_p$) => {
      var _v$10 = theme.text.muted, _v$11 = props.digits, _v$12 = theme.text.base, _v$13 = props.filetype, _v$14 = syntax(), _v$15 = props.content;
      _v$10 !== _p$.e && (_p$.e = setProp(_el$16, "fg", _v$10, _p$.e));
      _v$11 !== _p$.t && (_p$.t = setProp(_el$16, "width", _v$11, _p$.t));
      _v$12 !== _p$.a && (_p$.a = setProp(_el$18, "fg", _v$12, _p$.a));
      _v$13 !== _p$.o && (_p$.o = setProp(_el$18, "filetype", _v$13, _p$.o));
      _v$14 !== _p$.i && (_p$.i = setProp(_el$18, "syntaxStyle", _v$14, _p$.i));
      _v$15 !== _p$.n && (_p$.n = setProp(_el$18, "content", _v$15, _p$.n));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0,
      i: void 0,
      n: void 0
    });
    return _el$15;
  })();
}

export { DialogExecute };
