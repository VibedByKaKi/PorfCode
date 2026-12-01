import { createSignal, createMemo, createEffect, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

function createDelayedPresence(source, delay, equals) {
  const [visible, setVisible] = createSignal(false);
  const value = equals ? createMemo(source, void 0, {
    equals: (previous, next) => {
      if (previous === void 0 || next === void 0) return previous === next;
      return equals(previous, next);
    }
  }) : source;
  createEffect(() => {
    const current = value();
    setVisible(false);
    if (current === void 0) return;
    const remaining = typeof delay === "function" ? delay(current) : delay;
    if (remaining <= 0) {
      setVisible(true);
      return;
    }
    const timer = setTimeout(() => setVisible(true), remaining);
    onCleanup(() => clearTimeout(timer));
  });
  return visible;
}

export { createDelayedPresence };
