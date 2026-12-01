import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal, createEffect } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { MouseButton2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

function createPaneResize(options) {
  const [preferredSize, setPreferredSize] = createSignal(options.value());
  const [hovered, setHovered] = createSignal(false);
  const [resizing, setResizing] = createSignal(false);
  let requestedSize = options.value();
  createEffect(() => {
    if (resizing()) return;
    requestedSize = options.value();
    setPreferredSize(requestedSize);
  });
  const size = () => options.clamp(preferredSize());
  const commit = (value) => {
    const next = options.clamp(value);
    setPreferredSize(next);
    if (requestedSize === next) return;
    requestedSize = next;
    options.onCommit(next);
  };
  let moved = false;
  let lastBoundaryClick = 0;
  const finish = (event) => {
    if (!resizing()) return;
    const next = moved ? options.fromMouse(event) : size();
    setResizing(false);
    lastBoundaryClick = moved ? 0 : Date.now();
    commit(next);
    setHovered(options.contains(event, options.clamp(next)));
    event.stopPropagation();
  };
  return {
    preferredSize,
    size,
    hovered,
    resizing,
    onMouseOver: () => setHovered(true),
    onMouseOut: () => setHovered(false),
    onMouseDown: (event) => {
      if (event.button !== MouseButton2.LEFT) return;
      const now = Date.now();
      if (now - lastBoundaryClick < 300) {
        lastBoundaryClick = 0;
        setResizing(false);
        setHovered(false);
        commit(options.defaultValue());
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      moved = false;
      setResizing(true);
      event.preventDefault();
      event.stopPropagation();
    },
    onMouseDrag: (event) => {
      if (!resizing()) return;
      moved = true;
      lastBoundaryClick = 0;
      setPreferredSize(options.clamp(options.fromMouse(event)));
      event.stopPropagation();
    },
    onMouseDragEnd: finish,
    onMouseUp: finish
  };
}

export { createPaneResize };
