import { createEffect, on, createSignal, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createAnimatable, tween } from '../ui/animation.mjs';

function createDebouncedSignal(value, ms) {
  const [get, set] = createSignal(value);
  let timer;
  const debounced = (next) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = void 0;
      set(() => next);
    }, ms);
  };
  onCleanup(() => {
    if (timer) clearTimeout(timer);
  });
  return [get, debounced];
}
function createFadeIn(show, enabled) {
  const alpha = createAnimatable(
    { value: show() ? 1 : 0 },
    {
      enabled,
      transition: tween({ duration: 0.16 })
    }
  );
  let revealed = show();
  createEffect(
    on([show, enabled], ([visible, animate]) => {
      if (!visible) {
        alpha.jump({ value: 0 });
        return;
      }
      if (!animate || revealed) {
        revealed = true;
        alpha.jump({ value: 1 });
        return;
      }
      revealed = true;
      alpha.animate({ value: 1 });
    })
  );
  return () => alpha.value().value;
}

export { createDebouncedSignal, createFadeIn };
