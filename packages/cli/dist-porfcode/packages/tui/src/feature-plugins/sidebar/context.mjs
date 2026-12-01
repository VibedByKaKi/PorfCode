import { createComponent as createComponent2, createElement, insertNode, createTextNode, insert, effect, setProp } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { define } from '../../../../plugin/src/tui/plugin.mjs';
import { createMemo, Show } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { contextUsage } from '../../util/session.mjs';

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD"
});
function SidebarContext(props) {
  const theme = props.context.theme;
  const msg = createMemo(() => props.context.data.session.message.list(props.sessionID));
  const session = createMemo(() => props.context.data.session.get(props.sessionID));
  const cost = createMemo(() => props.context.data.session.cost(props.sessionID));
  const state = createMemo(() => contextUsage(msg(), props.context.data.location.model.list(session()?.location), session()?.revert?.messageID));
  return createComponent2(Show, {
    get when() {
      return state() || cost() > 0;
    },
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("text"), _el$3 = createElement("b");
      insertNode(_el$, _el$2);
      insertNode(_el$2, _el$3);
      insertNode(_el$3, createTextNode(`Context`));
      insert(_el$, createComponent2(Show, {
        get when() {
          return state();
        },
        children: (value) => [(() => {
          var _el$7 = createElement("text"), _el$8 = createTextNode(` tokens`);
          insertNode(_el$7, _el$8);
          insert(_el$7, () => value().tokens.toLocaleString(), _el$8);
          effect((_$p) => setProp(_el$7, "fg", theme.text.muted, _$p));
          return _el$7;
        })(), createComponent2(Show, {
          get when() {
            return value().percent !== void 0;
          },
          get children() {
            var _el$9 = createElement("text"), _el$0 = createTextNode(`% used`);
            insertNode(_el$9, _el$0);
            insert(_el$9, () => value().percent, _el$0);
            effect((_$p) => setProp(_el$9, "fg", theme.text.muted, _$p));
            return _el$9;
          }
        })]
      }), null);
      insert(_el$, createComponent2(Show, {
        get when() {
          return cost() > 0;
        },
        get children() {
          var _el$5 = createElement("text"), _el$6 = createTextNode(` spent`);
          insertNode(_el$5, _el$6);
          insert(_el$5, () => money.format(cost()), _el$6);
          effect((_$p) => setProp(_el$5, "fg", theme.text.muted, _$p));
          return _el$5;
        }
      }), null);
      effect((_$p) => setProp(_el$2, "fg", theme.text.base, _$p));
      return _el$;
    }
  });
}
const SidebarContext$1 = define({
  id: "opencode.sidebar.context",
  setup(context) {
    context.ui.slot({
      append: "sidebar.content",
      render: (props) => createComponent2(SidebarContext, {
        context,
        get sessionID() {
          return props.sessionID;
        }
      })
    });
  }
});

export { SidebarContext, SidebarContext$1 as default };
