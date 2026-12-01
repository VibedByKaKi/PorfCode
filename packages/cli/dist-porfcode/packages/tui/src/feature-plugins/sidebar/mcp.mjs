import { createComponent as createComponent2, createElement, insertNode, setProp, insert, effect, createTextNode, memo as memo2 } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { define } from '../../../../plugin/src/tui/plugin.mjs';
import { createMemo, Show, For, Switch, Match } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { DialogMcp } from '../../component/dialog-mcp.mjs';

function SidebarMcp(props) {
  const [view, updateView] = props.context.storage.store("view", {
    initial: {
      open: true
    }
  });
  const theme = props.context.theme;
  const session = createMemo(() => props.context.data.session.get(props.sessionID));
  const list = createMemo(() => props.context.data.location.mcp.server.list(session()?.location) ?? []);
  const on = createMemo(() => list().filter((item) => item.status.status === "connected").length);
  const bad = createMemo(() => list().filter((item) => item.status.status === "failed" || item.status.status === "needs_auth").length);
  const dot = (status) => {
    if (status === "connected") return theme.text.feedback.success.base;
    if (status === "failed") return theme.text.feedback.error.base;
    if (status === "disabled") return theme.text.muted;
    if (status === "needs_auth") return theme.text.feedback.warning.base;
    return theme.text.muted;
  };
  return createComponent2(Show, {
    get when() {
      return list().length > 0;
    },
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("box"), _el$4 = createElement("text"), _el$5 = createElement("b");
      insertNode(_el$, _el$2);
      insertNode(_el$2, _el$4);
      setProp(_el$2, "flexDirection", "row");
      setProp(_el$2, "gap", 1);
      setProp(_el$2, "onMouseDown", () => {
        if (list().length <= 2) return;
        void updateView((draft) => {
          draft.open = !draft.open;
        }).catch((error) => console.error("Failed to persist MCP sidebar state", error));
      });
      insert(_el$2, createComponent2(Show, {
        get when() {
          return list().length > 2;
        },
        get children() {
          var _el$3 = createElement("text");
          insert(_el$3, () => view.open ? "▼" : "▶");
          effect((_$p) => setProp(_el$3, "fg", theme.text.base, _$p));
          return _el$3;
        }
      }), _el$4);
      insertNode(_el$4, _el$5);
      insertNode(_el$5, createTextNode(`MCP`));
      insert(_el$4, createComponent2(Show, {
        get when() {
          return !view.open;
        },
        get children() {
          var _el$7 = createElement("span"), _el$8 = createTextNode(` (`), _el$0 = createTextNode(` active`), _el$1 = createTextNode(`)`);
          insertNode(_el$7, _el$8);
          insertNode(_el$7, _el$0);
          insertNode(_el$7, _el$1);
          insert(_el$7, on, _el$0);
          insert(_el$7, (() => {
            var _c$ = memo2(() => bad() > 0);
            return () => _c$() ? `, ${bad()} error${bad() > 1 ? "s" : ""}` : "";
          })(), _el$1);
          effect((_$p) => setProp(_el$7, "style", {
            fg: theme.text.muted
          }, _$p));
          return _el$7;
        }
      }), null);
      insert(_el$, createComponent2(Show, {
        get when() {
          return list().length <= 2 || view.open;
        },
        get children() {
          return createComponent2(For, {
            get each() {
              return list();
            },
            children: (item) => (() => {
              var _el$10 = createElement("box"), _el$11 = createElement("text"), _el$13 = createElement("text"), _el$14 = createElement("b"), _el$15 = createElement("text");
              insertNode(_el$10, _el$11);
              insertNode(_el$10, _el$13);
              insertNode(_el$10, _el$15);
              setProp(_el$10, "flexDirection", "row");
              setProp(_el$10, "gap", 1);
              setProp(_el$10, "minWidth", 0);
              setProp(_el$10, "onMouseUp", () => props.context.ui.dialog.show(() => createComponent2(DialogMcp, {
                get initialServer() {
                  return item.name;
                },
                get details() {
                  return item.status.status === "failed";
                }
              })));
              insertNode(_el$11, createTextNode(`•`));
              setProp(_el$11, "flexShrink", 0);
              insertNode(_el$13, _el$14);
              setProp(_el$13, "wrapMode", "none");
              setProp(_el$13, "truncate", true);
              setProp(_el$13, "flexGrow", 1);
              setProp(_el$13, "flexShrink", 1);
              setProp(_el$13, "minWidth", 0);
              insert(_el$14, () => item.name);
              setProp(_el$15, "wrapMode", "none");
              setProp(_el$15, "flexShrink", 0);
              insert(_el$15, createComponent2(Switch, {
                get fallback() {
                  return item.status.status;
                },
                get children() {
                  return [createComponent2(Match, {
                    get when() {
                      return item.status.status === "connected";
                    },
                    children: "Connected"
                  }), createComponent2(Match, {
                    get when() {
                      return item.status.status === "pending";
                    },
                    children: "Connecting"
                  }), createComponent2(Match, {
                    get when() {
                      return item.status.status === "failed";
                    },
                    children: "Error"
                  }), createComponent2(Match, {
                    get when() {
                      return item.status.status === "disabled";
                    },
                    children: "Disabled"
                  }), createComponent2(Match, {
                    get when() {
                      return item.status.status === "needs_auth";
                    },
                    children: "Sign in"
                  })];
                }
              }));
              effect((_p$) => {
                var _v$ = {
                  fg: dot(item.status.status)
                }, _v$2 = theme.text.base, _v$3 = item.status.status === "failed" ? theme.text.feedback.error.base : theme.text.muted;
                _v$ !== _p$.e && (_p$.e = setProp(_el$11, "style", _v$, _p$.e));
                _v$2 !== _p$.t && (_p$.t = setProp(_el$13, "fg", _v$2, _p$.t));
                _v$3 !== _p$.a && (_p$.a = setProp(_el$15, "fg", _v$3, _p$.a));
                return _p$;
              }, {
                e: void 0,
                t: void 0,
                a: void 0
              });
              return _el$10;
            })()
          });
        }
      }), null);
      effect((_$p) => setProp(_el$4, "fg", theme.text.base, _$p));
      return _el$;
    }
  });
}
const SidebarMcp$1 = define({
  id: "opencode.sidebar.mcp",
  setup(context) {
    context.ui.slot({
      append: "sidebar.content",
      render: (props) => createComponent2(SidebarMcp, {
        context,
        get sessionID() {
          return props.sessionID;
        }
      })
    });
  }
});

export { SidebarMcp, SidebarMcp$1 as default };
