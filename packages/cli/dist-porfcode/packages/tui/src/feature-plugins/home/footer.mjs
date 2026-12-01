import { createComponent as createComponent2, useTerminalDimensions, createElement, insertNode, setProp, insert, effect, memo as memo2, createTextNode } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { define } from '../../../../plugin/src/tui/plugin.mjs';
import { createMemo, Show, Switch, Match } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { usePlugin } from '../../plugin/context.mjs';
import { Slot } from '../../plugin/render.mjs';

function homeFooterVisibility(width) {
  return {
    mcpCommand: width >= 64,
    pluginCommand: width >= 80,
    version: width >= 64
  };
}
function Mcp(props) {
  const dimensions = useTerminalDimensions();
  const visibility = createMemo(() => homeFooterVisibility(dimensions().width));
  const list = createMemo(() => props.context.data.location.mcp.server.list(props.context.location) ?? []);
  const failed = createMemo(() => list().filter((item) => item.status.status === "failed").length);
  const count = createMemo(() => list().filter((item) => item.status.status === "connected").length);
  return createComponent2(Show, {
    get when() {
      return list().length;
    },
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("text");
      insertNode(_el$, _el$2);
      setProp(_el$, "gap", 1);
      setProp(_el$, "flexDirection", "row");
      setProp(_el$, "flexShrink", 0);
      setProp(_el$, "onMouseUp", () => props.context.keymap.dispatch("mcp.list"));
      insert(_el$2, createComponent2(Switch, {
        get children() {
          return [createComponent2(Match, {
            get when() {
              return failed();
            },
            get children() {
              return [(() => {
                var _el$3 = createElement("span");
                insertNode(_el$3, createTextNode(`⊙ `));
                effect((_$p) => setProp(_el$3, "style", {
                  fg: props.context.theme.text.feedback.error.base
                }, _$p));
                return _el$3;
              })(), memo2(() => failed()), " MCP failed"];
            }
          }), createComponent2(Match, {
            when: true,
            get children() {
              return [(() => {
                var _el$5 = createElement("span"), _el$6 = createTextNode(`⊙ `);
                insertNode(_el$5, _el$6);
                effect((_$p) => setProp(_el$5, "style", {
                  fg: count() > 0 ? props.context.theme.text.feedback.success.base : props.context.theme.text.muted
                }, _$p));
                return _el$5;
              })(), memo2(() => count()), " MCP"];
            }
          })];
        }
      }));
      insert(_el$, createComponent2(Show, {
        get when() {
          return visibility().mcpCommand;
        },
        get children() {
          var _el$8 = createElement("text");
          insertNode(_el$8, createTextNode(`/mcps`));
          effect((_$p) => setProp(_el$8, "fg", props.context.theme.text.muted, _$p));
          return _el$8;
        }
      }), null);
      effect((_$p) => setProp(_el$2, "fg", props.context.theme.text.base, _$p));
      return _el$;
    }
  });
}
function Plugins(props) {
  const dimensions = useTerminalDimensions();
  const visibility = createMemo(() => homeFooterVisibility(dimensions().width));
  const plugins = usePlugin();
  const failed = createMemo(() => plugins.list().filter((item) => item.status === "failed").length + plugins.server().filter((item) => item.state.status === "failed").length);
  return createComponent2(Show, {
    get when() {
      return failed();
    },
    get children() {
      var _el$0 = createElement("box"), _el$1 = createElement("text"), _el$10 = createElement("span"), _el$12 = createTextNode(` plugin`), _el$13 = createTextNode(` failed`);
      insertNode(_el$0, _el$1);
      setProp(_el$0, "gap", 1);
      setProp(_el$0, "flexDirection", "row");
      setProp(_el$0, "flexShrink", 0);
      setProp(_el$0, "onMouseUp", () => props.context.keymap.dispatch("plugins.list"));
      insertNode(_el$1, _el$10);
      insertNode(_el$1, _el$12);
      insertNode(_el$1, _el$13);
      insertNode(_el$10, createTextNode(`⊙ `));
      insert(_el$1, failed, _el$12);
      insert(_el$1, () => failed() === 1 ? "" : "s", _el$13);
      insert(_el$0, createComponent2(Show, {
        get when() {
          return visibility().pluginCommand;
        },
        get children() {
          var _el$14 = createElement("text");
          insertNode(_el$14, createTextNode(`/plugins`));
          effect((_$p) => setProp(_el$14, "fg", props.context.theme.text.muted, _$p));
          return _el$14;
        }
      }), null);
      effect((_p$) => {
        var _v$ = props.context.theme.text.base, _v$2 = {
          fg: props.context.theme.text.feedback.error.base
        };
        _v$ !== _p$.e && (_p$.e = setProp(_el$1, "fg", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = setProp(_el$10, "style", _v$2, _p$.t));
        return _p$;
      }, {
        e: void 0,
        t: void 0
      });
      return _el$0;
    }
  });
}
function View(props) {
  const dimensions = useTerminalDimensions();
  const visibility = createMemo(() => homeFooterVisibility(dimensions().width));
  return createComponent2(Show, {
    get when() {
      return memo2(() => dimensions().height >= 14)() && dimensions().width >= 44;
    },
    get children() {
      var _el$16 = createElement("box"), _el$17 = createElement("box");
      insertNode(_el$16, _el$17);
      setProp(_el$16, "width", "100%");
      setProp(_el$16, "paddingLeft", 2);
      setProp(_el$16, "paddingRight", 2);
      setProp(_el$16, "flexDirection", "row");
      setProp(_el$16, "flexShrink", 0);
      setProp(_el$16, "gap", 2);
      insert(_el$16, createComponent2(Mcp, {
        get context() {
          return props.context;
        }
      }), _el$17);
      insert(_el$16, createComponent2(Plugins, {
        get context() {
          return props.context;
        }
      }), _el$17);
      insert(_el$16, createComponent2(Slot, {
        path: "home.footer.status"
      }), _el$17);
      setProp(_el$17, "flexGrow", 1);
      insert(_el$16, createComponent2(Show, {
        get when() {
          return visibility().version;
        },
        get children() {
          var _el$18 = createElement("box"), _el$19 = createElement("text");
          insertNode(_el$18, _el$19);
          setProp(_el$18, "flexShrink", 0);
          insert(_el$19, () => props.context.app.version);
          effect((_$p) => setProp(_el$19, "fg", props.context.theme.text.muted, _$p));
          return _el$18;
        }
      }), null);
      effect((_p$) => {
        var _v$3 = dimensions().height < 16 ? 0 : 1, _v$4 = dimensions().height < 16 ? 0 : 1;
        _v$3 !== _p$.e && (_p$.e = setProp(_el$16, "paddingTop", _v$3, _p$.e));
        _v$4 !== _p$.t && (_p$.t = setProp(_el$16, "paddingBottom", _v$4, _p$.t));
        return _p$;
      }, {
        e: void 0,
        t: void 0
      });
      return _el$16;
    }
  });
}
const HomeFooter = define({
  id: "opencode.home.footer",
  setup(context) {
    context.ui.slot({
      append: "home.footer",
      render: () => createComponent2(View, {
        context
      })
    });
  }
});

export { HomeFooter as default, homeFooterVisibility };
