import { useRenderer } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, createEffect, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

const clocks = /* @__PURE__ */ new Map();
const smoothstep = (progress) => progress * progress * (3 - 2 * progress);
function spring(options) {
  return {
    type: "spring",
    visualDuration: options.visualDuration,
    restDelta: options.restDelta ?? 2e-3,
    restSpeed: options.restSpeed ?? 2e-3
  };
}
function tween(options) {
  return {
    type: "tween",
    duration: options.duration,
    ease: options.ease ?? smoothstep
  };
}
function createAnimatable(initial, options) {
  const renderer = useRenderer();
  const enabled = options.enabled ?? (() => true);
  const state = /* @__PURE__ */ new Map();
  const [value, setValue] = createSignal(clone(initial), { equals: false });
  let target = clone(initial);
  let started = renderer.clock.now();
  let previous = started;
  rebuild(initial);
  const step = (now) => {
    if (!enabled()) {
      jump(target);
      return false;
    }
    const delta = Math.min(0.05, (now - previous) / 1e3);
    previous = now;
    const moving = options.transition.type === "spring" ? advanceSpring(delta) : advanceTween(now);
    if (!moving) {
      jump(target);
      return false;
    }
    setValue(() => read());
    return true;
  };
  function animate(next) {
    if (sameTarget(next)) return;
    target = clone(next);
    if (!enabled() || !sameShape(next)) return jump(next);
    started = renderer.clock.now();
    previous = started;
    for (const [key, current] of state) {
      current.from = [...current.value];
      current.target = values(next[key]);
    }
    if (settled()) return jump(next);
    schedule(renderer, step);
  }
  function jump(next) {
    target = clone(next);
    unschedule(renderer, step);
    rebuild(next);
    setValue(() => clone(next));
  }
  function stop() {
    unschedule(renderer, step);
  }
  function rebuild(next) {
    state.clear();
    for (const [key, nextValue] of Object.entries(next)) {
      const value2 = values(nextValue);
      state.set(key, {
        scalar: typeof nextValue === "number",
        value: value2,
        target: [...value2],
        velocity: value2.map(() => 0),
        from: [...value2]
      });
    }
    started = renderer.clock.now();
    previous = started;
  }
  function sameShape(next) {
    const entries = Object.entries(next);
    if (entries.length !== state.size) return false;
    return entries.every(([key, nextValue]) => {
      const current = state.get(key);
      if (!current || current.scalar !== (typeof nextValue === "number")) return false;
      return current.value.length === values(nextValue).length;
    });
  }
  function sameTarget(next) {
    if (!sameShape(next)) return false;
    return Object.entries(next).every(
      ([key, value2]) => values(value2).every((part, index) => part === state.get(key).target[index])
    );
  }
  function settled() {
    return [...state.values()].every(
      (current) => current.value.every((value2, index) => value2 === current.target[index]) && current.velocity.every((velocity) => velocity === 0)
    );
  }
  function advanceSpring(delta) {
    const transition = options.transition;
    if (transition.type !== "spring") return false;
    const frequency = 2 * Math.PI / (Math.max(1e-3, transition.visualDuration) * 1.2);
    let moving = false;
    for (const current of state.values()) {
      current.value.forEach((value2, index) => {
        const target2 = current.target[index];
        const velocity = current.velocity[index];
        const offset = value2 - target2;
        const decay = Math.exp(-frequency * delta);
        const nextVelocity = velocity + frequency * offset;
        current.value[index] = target2 + (offset + nextVelocity * delta) * decay;
        current.velocity[index] = (velocity - frequency * nextVelocity * delta) * decay;
        moving ||= Math.abs(current.value[index] - target2) > transition.restDelta || Math.abs(current.velocity[index]) > transition.restSpeed;
      });
    }
    return moving;
  }
  function advanceTween(now) {
    const transition = options.transition;
    if (transition.type !== "tween") return false;
    const progress = Math.min(1, (now - started) / 1e3 / Math.max(1e-3, transition.duration));
    const eased = transition.ease(progress);
    for (const current of state.values())
      current.value.forEach((_, index) => {
        const from = current.from[index];
        current.value[index] = from + (current.target[index] - from) * eased;
        current.velocity[index] = 0;
      });
    return progress < 1;
  }
  function read() {
    return Object.fromEntries(
      [...state].map(([key, current]) => [key, current.scalar ? current.value[0] : [...current.value]])
    );
  }
  createEffect(() => {
    if (enabled()) return;
    jump(target);
  });
  onCleanup(stop);
  return { value, animate, jump };
}
function values(value) {
  return typeof value === "number" ? [value] : [...value];
}
function clone(target) {
  return Object.fromEntries(
    Object.entries(target).map(([key, value]) => [key, typeof value === "number" ? value : [...value]])
  );
}
function schedule(renderer, task) {
  const clock = clocks.get(renderer);
  if (clock) return void clock.tasks.add(task);
  const tasks = /* @__PURE__ */ new Set([task]);
  const stop = renderer.onAnimationTick(60, (_deltaTime, _ticks, now) => {
    for (const task2 of tasks) if (!task2(now)) unschedule(renderer, task2);
  });
  clocks.set(renderer, { tasks, stop });
}
function unschedule(renderer, task) {
  const clock = clocks.get(renderer);
  if (!clock?.tasks.delete(task) || clock.tasks.size > 0) return;
  clock.stop();
  clocks.delete(renderer);
}

export { createAnimatable, spring, tween };
