import { createComponent as createComponent2, createElement, insertNode, setProp, spread, mergeProps as mergeProps3, insert, effect, createTextNode } from '../../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo, createEffect, Show, For, onCleanup } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import '../../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { useTheme } from '../../../context/theme.mjs';
import { SplitBorder } from '../../../ui/border.mjs';
import { Keymap } from '../../../context/keymap.mjs';
import { SubagentsTab } from './subagents-tab.mjs';
import { ShellTab } from './shell-tab.mjs';
import { ScriptsTab } from './scripts-tab.mjs';
import { TerminalsTab } from './terminals-tab.mjs';
import { ComposerContext } from './context.mjs';
import { createComposerTabs } from './tabs.mjs';
import { TextAttributes2 } from '../../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function Composer(props) {
  const theme = useTheme();
  const tabs = createComposerTabs({
    open: () => props.open,
    defaultTab: () => props.defaultTab
  });
  const tabList = tabs.list;
  const activeTab = createMemo(() => tabList().find((t) => t.id === tabs.active()));
  const footerHints = createMemo(() => activeTab()?.hints?.() ?? []);
  function close() {
    props.onClose?.();
  }
  const ctx = {
    register: tabs.register,
    active(id) {
      return props.open && tabs.active() === id;
    },
    close
  };
  const keymap = Keymap.use();
  createEffect(() => {
    if (!props.open) return;
    const popMode = keymap.mode.push("composer");
    onCleanup(popMode);
  });
  const switchTab = (dir) => {
    const list = tabList();
    if (list.length <= 1) return;
    const idx = list.findIndex((t) => t.id === tabs.active());
    tabs.setActive(list[(idx + dir + list.length) % list.length].id);
  };
  Keymap.createLayer(() => ({
    mode: "composer",
    enabled: () => props.open,
    priority: 1,
    commands: [{
      bind: "left",
      title: "Previous tab",
      group: "Composer",
      run: () => switchTab(-1)
    }, {
      bind: "right",
      title: "Next tab",
      group: "Composer",
      run: () => switchTab(1)
    }, {
      bind: "escape",
      title: "Close composer",
      group: "Composer",
      run: close
    }, {
      bind: "ctrl+c",
      title: "Close composer",
      group: "Composer",
      run: close
    }]
  }));
  return createComponent2(ComposerContext.Provider, {
    value: ctx,
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("box"), _el$4 = createElement("box"), _el$6 = createElement("text"), _el$8 = createElement("box");
      insertNode(_el$, _el$2);
      setProp(_el$, "flexShrink", 0);
      insertNode(_el$2, _el$3);
      spread(_el$2, mergeProps3(SplitBorder, {
        "border": ["left"],
        get borderColor() {
          return theme.border.base;
        },
        get backgroundColor() {
          return theme.background.raised.base;
        },
        "paddingLeft": 1,
        "paddingRight": 2,
        "paddingTop": 1,
        "paddingBottom": 1
      }), true);
      insertNode(_el$3, _el$4);
      insertNode(_el$3, _el$8);
      setProp(_el$3, "gap", 1);
      insertNode(_el$4, _el$6);
      setProp(_el$4, "flexDirection", "row");
      setProp(_el$4, "justifyContent", "space-between");
      setProp(_el$4, "paddingLeft", 1);
      insert(_el$4, createComponent2(Show, {
        get when() {
          return tabList().length > 1;
        },
        get fallback() {
          return (() => {
            var _el$14 = createElement("text");
            insert(_el$14, () => tabList()[0]?.label ?? "");
            effect((_p$) => {
              var _v$5 = theme.text.base, _v$6 = TextAttributes2.BOLD;
              _v$5 !== _p$.e && (_p$.e = setProp(_el$14, "fg", _v$5, _p$.e));
              _v$6 !== _p$.t && (_p$.t = setProp(_el$14, "attributes", _v$6, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$14;
          })();
        },
        get children() {
          var _el$5 = createElement("box");
          setProp(_el$5, "flexDirection", "row");
          setProp(_el$5, "gap", 2);
          insert(_el$5, createComponent2(For, {
            get each() {
              return tabList();
            },
            children: (t) => {
              const isActive = createMemo(() => tabs.active() === t.id);
              return (() => {
                var _el$15 = createElement("text");
                setProp(_el$15, "onMouseUp", () => tabs.setActive(t.id));
                insert(_el$15, () => t.label);
                effect((_p$) => {
                  var _v$7 = isActive() ? theme.text.base : theme.text.muted, _v$8 = isActive() ? TextAttributes2.BOLD : void 0;
                  _v$7 !== _p$.e && (_p$.e = setProp(_el$15, "fg", _v$7, _p$.e));
                  _v$8 !== _p$.t && (_p$.t = setProp(_el$15, "attributes", _v$8, _p$.t));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0
                });
                return _el$15;
              })();
            }
          }));
          return _el$5;
        }
      }), _el$6);
      insertNode(_el$6, createTextNode(`esc`));
      setProp(_el$6, "onMouseUp", close);
      insert(_el$3, createComponent2(SubagentsTab, {
        get sessionID() {
          return props.sessionID;
        }
      }), _el$8);
      insert(_el$3, createComponent2(ShellTab, {
        get sessionID() {
          return props.sessionID;
        }
      }), _el$8);
      insert(_el$3, createComponent2(ScriptsTab, {
        get sessionID() {
          return props.sessionID;
        }
      }), _el$8);
      insert(_el$3, createComponent2(Show, {
        get when() {
          return props.terminals;
        },
        get children() {
          return createComponent2(TerminalsTab, {
            get sessionID() {
              return props.sessionID;
            },
            get visibleTerminalID() {
              return props.visibleTerminalID;
            }
          });
        }
      }), _el$8);
      setProp(_el$8, "flexDirection", "row");
      setProp(_el$8, "gap", 2);
      setProp(_el$8, "paddingLeft", 1);
      setProp(_el$8, "flexShrink", 0);
      insert(_el$8, createComponent2(For, {
        get each() {
          return footerHints();
        },
        children: (hint) => (() => {
          var _el$16 = createElement("text"), _el$17 = createElement("span"), _el$18 = createElement("b"), _el$19 = createTextNode(` `), _el$20 = createElement("span");
          insertNode(_el$16, _el$17);
          insertNode(_el$16, _el$20);
          insertNode(_el$17, _el$18);
          insertNode(_el$17, _el$19);
          insert(_el$18, () => hint.label);
          insert(_el$20, () => hint.shortcut);
          effect((_p$) => {
            var _v$9 = {
              fg: theme.text.base
            }, _v$0 = {
              fg: theme.text.muted
            };
            _v$9 !== _p$.e && (_p$.e = setProp(_el$17, "style", _v$9, _p$.e));
            _v$0 !== _p$.t && (_p$.t = setProp(_el$20, "style", _v$0, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$16;
        })()
      }), null);
      insert(_el$8, createComponent2(Show, {
        get when() {
          return tabList().length > 1;
        },
        get children() {
          var _el$9 = createElement("text"), _el$0 = createElement("span"), _el$1 = createElement("b"), _el$11 = createTextNode(` `), _el$12 = createElement("span");
          insertNode(_el$9, _el$0);
          insertNode(_el$9, _el$12);
          insertNode(_el$0, _el$1);
          insertNode(_el$0, _el$11);
          insertNode(_el$1, createTextNode(`tabs`));
          insertNode(_el$12, createTextNode(`←/→`));
          effect((_p$) => {
            var _v$ = {
              fg: theme.text.base
            }, _v$2 = {
              fg: theme.text.muted
            };
            _v$ !== _p$.e && (_p$.e = setProp(_el$0, "style", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = setProp(_el$12, "style", _v$2, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$9;
        }
      }), null);
      effect((_p$) => {
        var _v$3 = props.open, _v$4 = theme.text.muted;
        _v$3 !== _p$.e && (_p$.e = setProp(_el$, "visible", _v$3, _p$.e));
        _v$4 !== _p$.t && (_p$.t = setProp(_el$6, "fg", _v$4, _p$.t));
        return _p$;
      }, {
        e: void 0,
        t: void 0
      });
      return _el$;
    }
  });
}

export { Composer };
