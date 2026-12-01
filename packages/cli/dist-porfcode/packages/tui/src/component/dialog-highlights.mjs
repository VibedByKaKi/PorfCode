import { useTerminalDimensions, createComponent as createComponent2, createElement, insertNode, setProp, use, insert, effect, createTextNode } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createMemo, For } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useConfig } from '../config/index.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme } from '../context/theme.mjs';
import { useDialog, DialogLayout, DialogBleed, DIALOG_INSET, DialogFooter, DialogHeader } from '../ui/dialog.mjs';
import { getScrollAcceleration } from '../util/scroll.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function DialogHighlights(props) {
  const dialog = useDialog();
  const theme = useTheme().surface("dialog");
  const overlay = useTheme();
  const config = useConfig().data;
  const dimensions = useTerminalDimensions();
  const maxHeight = createMemo(() => Math.max(6, Math.floor(dimensions().height * 0.6) - 2));
  let scroll;
  dialog.setCentered(true);
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [{
      bind: "return",
      title: "Close highlights",
      group: "Dialog",
      run: () => dialog.clear()
    }, ...["up", "k"].map((bind) => ({
      bind,
      title: "Scroll up",
      group: "Dialog",
      run: () => scroll?.scrollBy(-1)
    })), ...["down", "j"].map((bind) => ({
      bind,
      title: "Scroll down",
      group: "Dialog",
      run: () => scroll?.scrollBy(1)
    })), {
      bind: "pageup",
      title: "Previous page",
      group: "Dialog",
      run: () => scroll?.scrollBy(-maxHeight())
    }, {
      bind: "pagedown",
      title: "Next page",
      group: "Dialog",
      run: () => scroll?.scrollBy(maxHeight())
    }, {
      bind: "home",
      title: "Scroll to top",
      group: "Dialog",
      run: () => scroll?.scrollTo(0)
    }, {
      bind: "end",
      title: "Scroll to bottom",
      group: "Dialog",
      run: () => scroll?.scrollTo(Infinity)
    }]
  }));
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        get title() {
          return `What's new in ${props.version}`;
        }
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
        setProp(_el$4, "justifyContent", "space-between");
        setProp(_el$4, "alignItems", "center");
        insert(_el$4, createComponent2(DialogFooter, {
          actions: {
            secondary: [{
              title: "scroll",
              key: "↑/↓"
            }]
          }
        }), _el$5);
        insertNode(_el$5, _el$6);
        setProp(_el$5, "paddingLeft", 3);
        setProp(_el$5, "paddingRight", 3);
        setProp(_el$5, "onMouseUp", () => dialog.clear());
        insertNode(_el$6, createTextNode(`ok`));
        effect((_p$) => {
          var _v$5 = theme.background.action.primary.focused, _v$6 = theme.text.action.primary.focused;
          _v$5 !== _p$.e && (_p$.e = setProp(_el$5, "backgroundColor", _v$5, _p$.e));
          _v$6 !== _p$.t && (_p$.t = setProp(_el$6, "fg", _v$6, _p$.t));
          return _p$;
        }, {
          e: void 0,
          t: void 0
        });
        return _el$4;
      })();
    },
    get children() {
      return createComponent2(DialogBleed, {
        get children() {
          var _el$ = createElement("box"), _el$2 = createElement("scrollbox"), _el$3 = createElement("box");
          insertNode(_el$, _el$2);
          setProp(_el$, "paddingTop", 1);
          setProp(_el$, "paddingBottom", 1);
          insertNode(_el$2, _el$3);
          use((element) => scroll = element, _el$2);
          setProp(_el$2, "contentOptions", {
            minHeight: 0
          });
          setProp(_el$2, "scrollbarOptions", {
            visible: false
          });
          setProp(_el$3, "gap", 1);
          setProp(_el$3, "paddingLeft", DIALOG_INSET);
          setProp(_el$3, "paddingRight", DIALOG_INSET);
          insert(_el$3, createComponent2(For, {
            get each() {
              return props.items;
            },
            children: (item) => (() => {
              var _el$8 = createElement("box"), _el$9 = createElement("text"), _el$0 = createElement("text");
              insertNode(_el$8, _el$9);
              insertNode(_el$8, _el$0);
              insert(_el$9, () => item.title);
              setProp(_el$0, "wrapMode", "word");
              insert(_el$0, createComponent2(For, {
                get each() {
                  return item.body.split("`");
                },
                children: (part, index) => index() % 2 === 1 ? (() => {
                  var _el$1 = createElement("span");
                  insert(_el$1, part);
                  effect((_$p) => setProp(_el$1, "style", {
                    fg: overlay.text.base
                  }, _$p));
                  return _el$1;
                })() : part
              }));
              effect((_p$) => {
                var _v$7 = TextAttributes2.BOLD, _v$8 = overlay.text.base, _v$9 = overlay.text.muted;
                _v$7 !== _p$.e && (_p$.e = setProp(_el$9, "attributes", _v$7, _p$.e));
                _v$8 !== _p$.t && (_p$.t = setProp(_el$9, "fg", _v$8, _p$.t));
                _v$9 !== _p$.a && (_p$.a = setProp(_el$0, "fg", _v$9, _p$.a));
                return _p$;
              }, {
                e: void 0,
                t: void 0,
                a: void 0
              });
              return _el$8;
            })()
          }));
          effect((_p$) => {
            var _v$ = overlay.background.raised.high, _v$2 = maxHeight(), _v$3 = overlay.background.raised.high, _v$4 = getScrollAcceleration(config);
            _v$ !== _p$.e && (_p$.e = setProp(_el$, "backgroundColor", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "maxHeight", _v$2, _p$.t));
            _v$3 !== _p$.a && (_p$.a = setProp(_el$2, "backgroundColor", _v$3, _p$.a));
            _v$4 !== _p$.o && (_p$.o = setProp(_el$2, "scrollAcceleration", _v$4, _p$.o));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0
          });
          return _el$;
        }
      });
    }
  });
}

export { DialogHighlights };
