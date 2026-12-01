import { createComponent as createComponent2, createElement, createTextNode, insertNode, insert, effect, setProp } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { define } from '../../../../plugin/src/tui/plugin.mjs';
import { createMemo, Show } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useUsageLimits } from '../../component/usage.mjs';
import { useLocal } from '../../context/local.mjs';
import { usageLevel, formatDollars } from '../../util/usage-limits.mjs';

function SidebarLimit(props) {
  const theme = props.context.theme;
  const local = useLocal();
  const limits = useUsageLimits();
  const state = createMemo(() => {
    const selected = local.model.current();
    const model = limits.models().find((item) => item.providerID === selected?.providerID && item.id === selected?.modelID);
    const usage = model && limits.usage(model);
    if (!model || !usage) return;
    const level = usageLevel(usage, model);
    return {
      left: usage.left,
      danger: level === "out" || level === "reached"
    };
  });
  return createComponent2(Show, {
    get when() {
      return state();
    },
    children: (value) => (() => {
      var _el$ = createElement("box"), _el$2 = createElement("text"), _el$3 = createElement("b"), _el$5 = createElement("text"), _el$6 = createTextNode(` remaining`);
      insertNode(_el$, _el$2);
      insertNode(_el$, _el$5);
      insertNode(_el$2, _el$3);
      insertNode(_el$3, createTextNode(`Limit`));
      insertNode(_el$5, _el$6);
      insert(_el$5, () => formatDollars(value().left), _el$6);
      effect((_p$) => {
        var _v$ = theme.text.base, _v$2 = value().danger ? theme.text.feedback.error.base : theme.text.muted;
        _v$ !== _p$.e && (_p$.e = setProp(_el$2, "fg", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = setProp(_el$5, "fg", _v$2, _p$.t));
        return _p$;
      }, {
        e: void 0,
        t: void 0
      });
      return _el$;
    })()
  });
}
const SidebarLimit$1 = define({
  id: "opencode.sidebar.limit",
  setup(context) {
    context.ui.slot({
      append: "sidebar.content",
      render: () => createComponent2(SidebarLimit, {
        context
      })
    });
  }
});

export { SidebarLimit, SidebarLimit$1 as default };
