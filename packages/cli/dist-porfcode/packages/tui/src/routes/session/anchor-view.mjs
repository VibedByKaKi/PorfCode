import { createElement, use as use$1, setProp, insert, effect } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createEffect, createSignal, onCleanup } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { entryRef } from './anchors.mjs';
import { use } from './render-context.mjs';

function visitEntries(nodes, visit) {
  nodes.forEach((node) => {
    if (node.type === "entry") visit(node.entry);
    if (node.type === "group") visitEntries(node.children, visit);
  });
}
function useEntryAnchor(props) {
  const ctx = use();
  createEffect(() => {
    const entry = props.entry();
    const node = props.node();
    const ref = entry && entryRef(entry);
    if (!ref || !node) return;
    onCleanup(ctx.anchors.register({
      target: {
        type: "part",
        ref
      },
      node
    }));
  });
}
function EntryAnchor(props) {
  const [node, setNode] = createSignal();
  useEntryAnchor({
    entry: () => props.entry,
    node
  });
  return (() => {
    var _el$ = createElement("box");
    use$1(setNode, _el$);
    setProp(_el$, "flexShrink", 0);
    insert(_el$, () => props.children);
    effect((_$p) => setProp(_el$, "marginTop", props.marginTop, _$p));
    return _el$;
  })();
}
function GroupAnchor(props) {
  const ctx = use();
  const [node, setNode] = createSignal();
  createEffect(() => {
    const target = node();
    const groupID = props.groupID;
    if (!target || !groupID || !props.active) return;
    onCleanup(ctx.anchors.register({
      target: {
        type: "group",
        groupID
      },
      node: target
    }));
  });
  return (() => {
    var _el$2 = createElement("box");
    use$1(setNode, _el$2);
    setProp(_el$2, "flexDirection", "column");
    setProp(_el$2, "flexShrink", 0);
    insert(_el$2, () => props.children);
    return _el$2;
  })();
}

export { EntryAnchor, GroupAnchor, useEntryAnchor, visitEntries };
