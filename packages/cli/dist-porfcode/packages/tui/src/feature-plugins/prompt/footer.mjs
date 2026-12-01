import { createComponent as createComponent2, useTerminalDimensions, createElement, setProp, insert, insertNode, createTextNode, effect, memo as memo2 } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { define } from '../../../../plugin/src/tui/plugin.mjs';
import { createSignal, createMemo, Switch, Match, Show } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { contextUsage, formatContextUsage } from '../../util/session.mjs';
import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { useInteractivity } from '../../context/interactivity.mjs';
import { stringWidth } from '../../util/string-width.node.mjs';
import { createGoal, GoalStatus } from './goal.mjs';
import { busyCounts, busyTab } from '../../routes/session/composer/tabs.mjs';
import { TextAttributes2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD"
});
function PromptFooter(props) {
  const dimensions = useTerminalDimensions();
  const [liveHovered, setLiveHovered] = createSignal(false);
  const counts = createMemo(() => props.sessionID ? busyCounts({
    data: props.context.data,
    sessionID: props.sessionID,
    location: props.context.location
  }) : {
    scripts: 0,
    subagents: 0,
    shells: 0
  });
  const scripts = createMemo(() => label(counts().scripts, "script"));
  const subagents = createMemo(() => label(counts().subagents, "subagent"));
  const shells = createMemo(() => label(counts().shells, "shell"));
  const status = createMemo(() => {
    if (!props.sessionID) return [];
    const session = props.context.data.session.get(props.sessionID);
    if (!session) return [];
    const usage = contextUsage(props.context.data.session.message.list(props.sessionID), props.context.data.location.model.list(session.location), session.revert?.messageID);
    const cost = props.context.data.session.cost(props.sessionID);
    return [usage ? formatContextUsage(usage.tokens, usage.percent) : void 0, cost > 0 ? money.format(cost) : void 0].filter((item) => Boolean(item));
  });
  const live = createMemo(() => [scripts(), subagents(), shells()].filter((item) => Boolean(item)));
  const goal = createGoal(props.context, () => props.sessionID);
  const interactive = useInteractivity();
  const shortcut = (id) => props.context.keymap.shortcuts(id)[0];
  const layout = createMemo(() => {
    const command = shortcut("command.palette.show");
    if (status().length === 0) return {
      usage: false,
      shortcuts: dimensions().width >= 44
    };
    return promptFooterLayout({
      width: Math.max(0, dimensions().width - 8),
      usage: status(),
      shortcuts: command ? [`${command} commands`] : []
    });
  });
  return createComponent2(Switch, {
    get children() {
      return [createComponent2(Match, {
        get when() {
          return props.mode === "normal";
        },
        get children() {
          return [createComponent2(Switch, {
            get children() {
              return [createComponent2(Match, {
                get when() {
                  return goal() || live().length > 0 || status().length > 0;
                },
                get children() {
                  var _el$ = createElement("box");
                  setProp(_el$, "flexDirection", "row");
                  setProp(_el$, "minWidth", 0);
                  insert(_el$, createComponent2(Show, {
                    get when() {
                      return live().length > 0;
                    },
                    get children() {
                      var _el$2 = createElement("box"), _el$3 = createElement("text");
                      insertNode(_el$2, _el$3);
                      setProp(_el$2, "flexShrink", 0);
                      setProp(_el$2, "onMouseOver", () => setLiveHovered(true));
                      setProp(_el$2, "onMouseOut", () => setLiveHovered(false));
                      setProp(_el$2, "onMouseUp", () => props.context.keymap.dispatch("session.child.first", busyTab(counts())));
                      setProp(_el$3, "wrapMode", "none");
                      insert(_el$3, createComponent2(Show, {
                        get when() {
                          return shortcut("session.child.first");
                        },
                        children: (value) => (() => {
                          var _el$17 = createElement("span"), _el$18 = createTextNode(` `);
                          insertNode(_el$17, _el$18);
                          insert(_el$17, value, _el$18);
                          effect((_$p) => setProp(_el$17, "style", {
                            fg: props.context.theme.text.base
                          }, _$p));
                          return _el$17;
                        })()
                      }), null);
                      insert(_el$3, () => live().join(" · "), null);
                      effect((_$p) => setProp(_el$3, "fg", liveHovered() ? props.context.theme.text.base : props.context.theme.text.muted, _$p));
                      return _el$2;
                    }
                  }), null);
                  insert(_el$, createComponent2(Show, {
                    get when() {
                      return memo2(() => !!props.sessionID)() && goal();
                    },
                    get children() {
                      return [createComponent2(Show, {
                        get when() {
                          return live().length > 0;
                        },
                        get children() {
                          var _el$4 = createElement("text");
                          insertNode(_el$4, createTextNode(` · `));
                          setProp(_el$4, "wrapMode", "none");
                          setProp(_el$4, "flexShrink", 0);
                          effect((_$p) => setProp(_el$4, "fg", props.context.theme.text.muted, _$p));
                          return _el$4;
                        }
                      }), createComponent2(GoalStatus, {
                        get context() {
                          return props.context;
                        },
                        get sessionID() {
                          return props.sessionID ?? "";
                        },
                        goal
                      })];
                    }
                  }), null);
                  insert(_el$, createComponent2(Show, {
                    get when() {
                      return memo2(() => !!(props.showDetails && layout().usage))() && status().length > 0;
                    },
                    get children() {
                      var _el$6 = createElement("text");
                      setProp(_el$6, "wrapMode", "none");
                      setProp(_el$6, "flexShrink", 0);
                      insert(_el$6, createComponent2(Show, {
                        get when() {
                          return live().length > 0 || goal();
                        },
                        children: " · "
                      }), null);
                      insert(_el$6, () => status().join(" · "), null);
                      effect((_$p) => setProp(_el$6, "fg", props.context.theme.text.muted, _$p));
                      return _el$6;
                    }
                  }), null);
                  effect((_$p) => setProp(_el$, "flexShrink", props.showDetails && layout().usage ? 0 : 1, _$p));
                  return _el$;
                }
              }), createComponent2(Match, {
                get when() {
                  return memo2(() => !!props.showDetails)() && layout().shortcuts;
                },
                get children() {
                  var _el$7 = createElement("text"), _el$8 = createTextNode(` `), _el$9 = createElement("span");
                  insertNode(_el$7, _el$8);
                  insertNode(_el$7, _el$9);
                  setProp(_el$7, "flexShrink", 0);
                  insert(_el$7, () => shortcut("agent.cycle"), _el$8);
                  insertNode(_el$9, createTextNode(`agents`));
                  effect((_p$) => {
                    var _v$ = interactive() ? props.context.theme.text.base : props.context.theme.text.action.primary.disabled, _v$2 = interactive() ? 0 : TextAttributes2.DIM, _v$3 = interactive() ? {
                      fg: props.context.theme.text.muted
                    } : {};
                    _v$ !== _p$.e && (_p$.e = setProp(_el$7, "fg", _v$, _p$.e));
                    _v$2 !== _p$.t && (_p$.t = setProp(_el$7, "attributes", _v$2, _p$.t));
                    _v$3 !== _p$.a && (_p$.a = setProp(_el$9, "style", _v$3, _p$.a));
                    return _p$;
                  }, {
                    e: void 0,
                    t: void 0,
                    a: void 0
                  });
                  return _el$7;
                }
              })];
            }
          }), createComponent2(Show, {
            get when() {
              return memo2(() => !!props.showDetails)() && layout().shortcuts;
            },
            get children() {
              var _el$1 = createElement("text"), _el$10 = createTextNode(` `), _el$11 = createElement("span");
              insertNode(_el$1, _el$10);
              insertNode(_el$1, _el$11);
              setProp(_el$1, "wrapMode", "none");
              setProp(_el$1, "flexShrink", 0);
              insert(_el$1, () => shortcut("command.palette.show"), _el$10);
              insertNode(_el$11, createTextNode(`commands`));
              effect((_p$) => {
                var _v$4 = interactive() ? props.context.theme.text.base : props.context.theme.text.action.primary.disabled, _v$5 = interactive() ? 0 : TextAttributes2.DIM, _v$6 = interactive() ? {
                  fg: props.context.theme.text.muted
                } : {};
                _v$4 !== _p$.e && (_p$.e = setProp(_el$1, "fg", _v$4, _p$.e));
                _v$5 !== _p$.t && (_p$.t = setProp(_el$1, "attributes", _v$5, _p$.t));
                _v$6 !== _p$.a && (_p$.a = setProp(_el$11, "style", _v$6, _p$.a));
                return _p$;
              }, {
                e: void 0,
                t: void 0,
                a: void 0
              });
              return _el$1;
            }
          })];
        }
      }), createComponent2(Match, {
        get when() {
          return props.mode === "shell";
        },
        get children() {
          var _el$13 = createElement("text"), _el$14 = createTextNode(`esc `), _el$16 = createElement("span");
          insertNode(_el$13, _el$14);
          insertNode(_el$13, _el$16);
          setProp(_el$13, "flexShrink", 0);
          insert(_el$16, () => dimensions().width < 44 ? "shell" : "exit shell mode");
          effect((_p$) => {
            var _v$7 = props.context.theme.text.base, _v$8 = {
              fg: props.context.theme.text.muted
            };
            _v$7 !== _p$.e && (_p$.e = setProp(_el$13, "fg", _v$7, _p$.e));
            _v$8 !== _p$.t && (_p$.t = setProp(_el$16, "style", _v$8, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$13;
        }
      })];
    }
  });
}
const PromptFooter$1 = define({
  id: "opencode.prompt.footer",
  setup(context) {
    context.ui.slot({
      append: "prompt.footer",
      render: (props) => createComponent2(PromptFooter, {
        context,
        get sessionID() {
          return props.sessionID;
        },
        get mode() {
          return props.mode;
        },
        get showDetails() {
          return props.showDetails;
        }
      })
    });
  }
});
function promptFooterLayout(input) {
  const usage = input.usage.join(" · ");
  const shortcuts = input.shortcuts.join(" · ");
  const available = Math.max(0, input.width - Math.min(28, Math.floor(input.width / 2)));
  if (usage && shortcuts && stringWidth(`${usage} · ${shortcuts}`) <= available) {
    return {
      usage: true,
      shortcuts: true
    };
  }
  if (usage && stringWidth(usage) <= available) return {
    usage: true,
    shortcuts: false
  };
  if (!usage && shortcuts && stringWidth(shortcuts) <= available) return {
    usage: false,
    shortcuts: true
  };
  return {
    usage: false,
    shortcuts: false
  };
}
function label(count, noun) {
  return count ? `${count} ${noun}${count === 1 ? "" : "s"}` : void 0;
}

export { PromptFooter, PromptFooter$1 as default };
