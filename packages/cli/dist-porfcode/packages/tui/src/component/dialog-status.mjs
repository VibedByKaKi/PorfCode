import { createComponent as createComponent2, createElement, createTextNode, insertNode, insert, setProp, memo as memo2, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { useTheme } from '../context/theme.mjs';
import { DialogLayout, DialogHeader } from '../ui/dialog.mjs';
import { useData } from '../context/data.mjs';
import { createMemo, Show, For, Switch, Match } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

function DialogStatus() {
  const data = useData();
  const theme = useTheme().surface("dialog");
  const mcp = createMemo(() => data.location.mcp.server.list() ?? []);
  const color = (status) => {
    if (status === "connected") return theme.text.feedback.success.base;
    if (status === "failed") return theme.text.feedback.error.base;
    if (status === "needs_auth") return theme.text.feedback.warning.base;
    return theme.text.muted;
  };
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        title: "Status"
      });
    },
    get children() {
      return createComponent2(Show, {
        get when() {
          return mcp().length > 0;
        },
        get fallback() {
          return (() => {
            var _el$4 = createElement("text");
            insertNode(_el$4, createTextNode(`No MCP servers`));
            effect((_$p) => setProp(_el$4, "fg", theme.text.base, _$p));
            return _el$4;
          })();
        },
        get children() {
          var _el$ = createElement("box"), _el$2 = createElement("text"), _el$3 = createTextNode(` MCP server`);
          insertNode(_el$, _el$2);
          insertNode(_el$2, _el$3);
          insert(_el$2, () => mcp().length, _el$3);
          insert(_el$2, () => mcp().length === 1 ? "" : "s", null);
          insert(_el$, createComponent2(For, {
            get each() {
              return mcp();
            },
            children: (item) => (() => {
              var _el$6 = createElement("box"), _el$7 = createElement("text"), _el$9 = createElement("text"), _el$0 = createElement("b"), _el$1 = createTextNode(` `), _el$10 = createElement("span");
              insertNode(_el$6, _el$7);
              insertNode(_el$6, _el$9);
              setProp(_el$6, "flexDirection", "row");
              setProp(_el$6, "gap", 1);
              insertNode(_el$7, createTextNode(`•`));
              setProp(_el$7, "flexShrink", 0);
              insertNode(_el$9, _el$0);
              insertNode(_el$9, _el$1);
              insertNode(_el$9, _el$10);
              setProp(_el$9, "wrapMode", "word");
              insert(_el$0, () => item.name);
              insert(_el$10, createComponent2(Switch, {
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
                      return memo2(() => item.status.status === "failed")() && item.status;
                    },
                    children: (val) => val().error
                  }), createComponent2(Match, {
                    get when() {
                      return item.status.status === "disabled";
                    },
                    children: "Disabled in configuration"
                  }), createComponent2(Match, {
                    get when() {
                      return memo2(() => item.status.status === "needs_auth")() && item.status;
                    },
                    children: (val) => `Needs authentication: ${val().error}`
                  })];
                }
              }));
              effect((_p$) => {
                var _v$ = {
                  fg: color(item.status.status)
                }, _v$2 = theme.text.base, _v$3 = {
                  fg: theme.text.muted
                };
                _v$ !== _p$.e && (_p$.e = setProp(_el$7, "style", _v$, _p$.e));
                _v$2 !== _p$.t && (_p$.t = setProp(_el$9, "fg", _v$2, _p$.t));
                _v$3 !== _p$.a && (_p$.a = setProp(_el$10, "style", _v$3, _p$.a));
                return _p$;
              }, {
                e: void 0,
                t: void 0,
                a: void 0
              });
              return _el$6;
            })()
          }), null);
          effect((_$p) => setProp(_el$2, "fg", theme.text.base, _$p));
          return _el$;
        }
      });
    }
  });
}

export { DialogStatus };
