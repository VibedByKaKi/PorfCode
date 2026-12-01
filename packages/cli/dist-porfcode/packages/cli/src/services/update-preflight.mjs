import * as UpdatePreflight from "./update-preflight.mjs";
import { render, createComponent as createComponent2, useTerminalDimensions, createElement, createTextNode, insertNode, setProp, insert, effect, memo as memo2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { OPENCODE_VERSION as version } from '../version.mjs';
import '../../../tui/src/component/spinner-renderable.mjs';
import { createSignal, createEffect, on, createMemo, onMount, Show, For, Index, untrack, onCleanup, batch } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import '../../../tui/src/context/theme.mjs';
import '../../../tui/src/config/index.mjs';
import { SPINNER_FRAMES } from '../../../tui/src/component/spinner-frames.mjs';
import '../../../tui/src/component/shimmer-text.mjs';
import { go } from '../../../tui/src/logo.mjs';
import { setTimeout } from 'node:timers/promises';
import { createCliRenderer2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { TextAttributes2, RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const stages = ["Keeping your session safe", "Starting the new background service", "Loading OpenCode"];
const stageFloor = 480;
const transitionDuration = 420;
const completionHold = 650;
const make = () => {
  let session;
  return {
    begin: (from) => {
      if (!process.stdout.isTTY || !process.stdin.isTTY) return false;
      session ??= open(from).catch(() => {
        process.stderr.write("Restarting background server (version mismatch)...\n");
        return void 0;
      });
      return true;
    },
    loading: () => {
      void session?.then((active) => active?.loading());
    },
    finish: async () => {
      const active = await session;
      return active?.finish();
    },
    fail: async (message) => {
      const active = await session;
      await active?.fail(message);
    },
    close: async () => {
      const active = await session;
      await active?.close();
    }
  };
};
async function open(from) {
  const [active, setActive] = createSignal(0);
  const [outcome, setOutcome] = createSignal("running");
  const [failure, setFailure] = createSignal("");
  const [animating, setAnimating] = createSignal(true);
  let resolveOutcome;
  const renderer = await createCliRenderer2({
    stdin: process.stdin,
    useMouse: false,
    autoFocus: false,
    openConsoleOnError: false,
    exitOnCtrlC: false,
    screenMode: "split-footer",
    footerHeight: 4,
    targetFps: 60,
    useKittyKeyboard: {},
    consoleOptions: {
      keyBindings: [{
        name: "y",
        ctrl: true,
        action: "copy-selection"
      }]
    },
    externalOutputMode: "capture-stdout",
    consoleMode: "disabled"
  });
  await render(() => createComponent2(UpdateFooter, {
    from,
    active,
    outcome,
    failure,
    animating,
    renderer,
    onOutcomeSettled: () => resolveOutcome?.()
  }), renderer).catch(async (error) => {
    if (!renderer.isDestroyed) renderer.destroy();
    await renderer.closed;
    throw error;
  });
  let shownAt = performance.now();
  const waitForStage = async () => {
    const remaining = stageFloor - (performance.now() - shownAt);
    if (remaining > 0) await setTimeout(remaining);
  };
  const advance = async (stage) => {
    await waitForStage();
    if (outcome() !== "running") return;
    setActive(stage);
    shownAt = performance.now();
  };
  const auto = advance(1);
  const transitionTo = async (next, hold) => {
    const settled2 = Promise.withResolvers();
    resolveOutcome = settled2.resolve;
    setOutcome(next);
    const completed = await Promise.race([settled2.promise.then(() => true), setTimeout(transitionDuration + 500).then(() => false)]);
    resolveOutcome = void 0;
    setAnimating(false);
    if (completed) await setTimeout(hold);
  };
  let closing;
  const close = () => closing ??= (async () => {
    setAnimating(false);
    if (renderer.isDestroyed) return renderer.closed.catch(() => {
    });
    renderer.pause();
    await Promise.race([renderer.idle(), setTimeout(500)]);
    renderer.destroy();
    await renderer.closed.catch(() => {
    });
  })();
  let loading;
  const load = () => loading ??= (async () => {
    await auto;
    await advance(2);
  })();
  let settled;
  const settle = (task) => settled ??= task();
  return {
    loading: load,
    finish: async () => {
      await settle(async () => {
        await load();
        await waitForStage();
        await transitionTo("success", completionHold);
      });
      await close();
      return void 0;
    },
    fail: (message) => settle(async () => {
      setFailure(message);
      await transitionTo("failure", 250);
      await close();
    }),
    close
  };
}
const colors = {
  accent: RGBA2.fromHex("#a6b8ff"),
  accentBright: RGBA2.fromHex("#eef1ff"),
  accentDim: RGBA2.fromHex("#596998"),
  error: RGBA2.fromHex("#ff8192"),
  muted: RGBA2.fromHex("#808080"),
  success: RGBA2.fromHex("#8bd5a5"),
  text: RGBA2.fromHex("#eeeeee")
};
const monogram = go.right.slice(1);
const sweepBlend = 8;
const textDim = RGBA2.fromHex("#4c4c4c");
const rampSteps = 32;
const blend = (from, to, amount) => RGBA2.fromValues(from.r + (to.r - from.r) * amount, from.g + (to.g - from.g) * amount, from.b + (to.b - from.b) * amount);
const ramp = (from, to) => Array.from({
  length: rampSteps + 1
}, (_, step) => blend(from, to, step / rampSteps));
const railRamp = ramp(colors.accentDim, colors.accentBright);
const monogramRamp = ramp(colors.muted, colors.accent);
const rampCache = /* @__PURE__ */ new Map();
const rampFor = (color) => {
  const cached = rampCache.get(color);
  if (cached) return cached;
  const result = ramp(textDim, color);
  rampCache.set(color, result);
  return result;
};
const shade = (palette, brightness) => palette[Math.round(Math.max(0, Math.min(1, brightness)) * rampSteps)];
const styled = (text, color, bold) => Array.from(text).map((char) => ({
  char,
  color,
  bold
}));
const phrase = (...segments) => segments.flatMap((segment, index) => [...index > 0 ? styled(" ", colors.muted) : [], ...styled(segment[0], segment[1], segment[2])]);
function Monogram(props) {
  const shadow = createMemo(() => {
    const ink = props.ink();
    return RGBA2.fromValues(ink.r * 0.25, ink.g * 0.25, ink.b * 0.25);
  });
  return (() => {
    var _el$ = createElement("box");
    setProp(_el$, "flexDirection", "column");
    insert(_el$, createComponent2(For, {
      each: monogram,
      children: (line) => (() => {
        var _el$2 = createElement("box");
        setProp(_el$2, "flexDirection", "row");
        insert(_el$2, createComponent2(For, {
          get each() {
            return Array.from(line);
          },
          children: (char) => char === "_" ? (() => {
            var _el$3 = createElement("text");
            insertNode(_el$3, createTextNode(` `));
            setProp(_el$3, "selectable", false);
            effect((_$p) => setProp(_el$3, "bg", shadow(), _$p));
            return _el$3;
          })() : (() => {
            var _el$5 = createElement("text");
            setProp(_el$5, "selectable", false);
            insert(_el$5, char);
            effect((_$p) => setProp(_el$5, "fg", props.ink(), _$p));
            return _el$5;
          })()
        }));
        return _el$2;
      })()
    }));
    return _el$;
  })();
}
function createTransition(render2) {
  const [state, setState] = createSignal();
  const [progress, setProgress] = createSignal(0);
  let elapsed = 0;
  const cells = createMemo(() => {
    const transition = state();
    if (!transition) return void 0;
    return render2(transition, progress());
  });
  return {
    start(from, to, done) {
      elapsed = 0;
      setProgress(0);
      setState({
        from,
        to,
        done
      });
    },
    tick(deltaTime) {
      const transition = state();
      if (!transition) return;
      elapsed = Math.min(transitionDuration, elapsed + deltaTime);
      setProgress(elapsed / transitionDuration);
      if (elapsed < transitionDuration) return;
      setState(void 0);
      transition.done?.();
    },
    cells,
    progress
  };
}
const createSweep = () => createTransition((transition, progress) => {
  const length = Math.max(transition.from.length, transition.to.length);
  const front = smoothstep(progress) * (length + 2 * sweepBlend) - sweepBlend;
  return Array.from({
    length
  }, (_, index) => {
    const passed = Math.max(0, Math.min(1, (front - index) / sweepBlend));
    const brightness = smoothstep(Math.abs(passed * 2 - 1));
    const cell = (passed >= 0.5 ? transition.to[index] : transition.from[index]) ?? {
      char: " ",
      color: colors.text
    };
    return {
      ...cell,
      color: shade(rampFor(cell.color), brightness)
    };
  });
});
const createFade = () => createTransition((transition, progress) => {
  const entering = progress >= 0.5;
  const brightness = smoothstep(entering ? progress * 2 - 1 : 1 - progress * 2);
  return (entering ? transition.to : transition.from).map((cell) => ({
    ...cell,
    color: shade(rampFor(cell.color), brightness)
  }));
});
const smoothstep = (value) => value * value * (3 - 2 * value);
const frameDone = Promise.resolve();
function UpdateFooter(props) {
  const term = useTerminalDimensions();
  const [position, setPosition] = createSignal(0);
  const [pulse, setPulse] = createSignal(0);
  const headerFade = createFade();
  const statusSweep = createSweep();
  const runningHeader = () => phrase(["OpenCode", colors.muted, true], ["is updating", colors.muted], ...props.from ? [["from", colors.muted], [props.from, colors.accentDim]] : [], ["to", colors.muted], [version, colors.accent]);
  const completedHeader = phrase(["OpenCode", colors.muted, true], ["updated to", colors.muted], [version, colors.accent]);
  const pausedHeader = phrase(["OpenCode", colors.muted, true], ["update paused", colors.muted]);
  const outcomeStatus = () => props.outcome() === "success" ? [...styled("✓", colors.success), ...styled(" Ready", colors.text)] : [...styled("!", colors.error), ...styled(" " + props.failure(), colors.text)];
  let previousStage = stages[0];
  createEffect(on(props.active, (index) => {
    if (props.outcome() !== "running") return;
    const next = stages[index];
    if (next === previousStage) return;
    statusSweep.start(styled(previousStage, colors.text), styled(next, colors.text));
    previousStage = next;
  }));
  createEffect(on(props.outcome, (outcome) => {
    if (outcome === "running") return;
    const visibleStatus = untrack(statusSweep.cells) ?? styled(previousStage, colors.text);
    headerFade.start(runningHeader(), outcome === "success" ? completedHeader : pausedHeader);
    statusSweep.start([...styled("  ", colors.text), ...visibleStatus], outcomeStatus(), props.onOutcomeSettled);
  }, {
    defer: true
  }));
  const header = createMemo(() => headerFade.cells() ?? (props.outcome() === "success" ? completedHeader : props.outcome() === "failure" ? pausedHeader : runningHeader()));
  const monogramInk = createMemo(() => props.outcome() === "success" ? shade(monogramRamp, smoothstep(headerFade.progress())) : colors.muted);
  const rail = createMemo(() => {
    const width = Math.max(0, Math.min(30, term().width - 39));
    if (width === 0) return [];
    const filled = Math.round(position() * width);
    const glowRadius = 6;
    const span = Math.max(1, filled + glowRadius * 2);
    const center = pulse() * span - glowRadius;
    const success = props.outcome() === "success";
    const completion = smoothstep(headerFade.progress());
    return Array.from({
      length: width
    }, (_, index) => {
      const color = index >= filled ? colors.muted : shade(railRamp, Math.max(0, 1 - Math.abs(index - center) / glowRadius) ** 2);
      return {
        char: success || index < filled ? "━" : "·",
        color: success ? blend(color, colors.accent, completion) : color
      };
    });
  });
  onMount(() => {
    let value = 0;
    let velocity = 0;
    let phase = 0;
    const frame = (deltaTime) => {
      if (!props.animating()) return frameDone;
      const elapsed = Math.min(0.032, deltaTime / 1e3);
      const stiffness = 110;
      const damping = 2 * Math.sqrt(stiffness);
      const target = props.outcome() === "success" ? 1 : (props.active() + 1) / stages.length;
      velocity += (stiffness * (target - value) - damping * velocity) * elapsed;
      value += velocity * elapsed;
      phase = (phase + deltaTime / 900) % 1;
      batch(() => {
        setPosition(Math.max(0, Math.min(1, value)));
        setPulse(phase);
      });
      headerFade.tick(deltaTime);
      statusSweep.tick(deltaTime);
      return frameDone;
    };
    props.renderer.setFrameCallback(frame);
    onCleanup(() => props.renderer.removeFrameCallback(frame));
  });
  return (() => {
    var _el$6 = createElement("box"), _el$7 = createElement("box"), _el$0 = createElement("box"), _el$1 = createElement("text"), _el$10 = createTextNode(`/`);
    insertNode(_el$6, _el$7);
    setProp(_el$6, "width", "100%");
    setProp(_el$6, "height", 4);
    setProp(_el$6, "flexDirection", "row");
    setProp(_el$6, "gap", 1);
    setProp(_el$6, "paddingLeft", 1);
    insert(_el$6, createComponent2(Monogram, {
      ink: monogramInk
    }), _el$7);
    insertNode(_el$7, _el$0);
    setProp(_el$7, "flexDirection", "column");
    setProp(_el$7, "flexGrow", 1);
    setProp(_el$7, "overflow", "hidden");
    insert(_el$7, createComponent2(CellLine, {
      get cells() {
        return header();
      }
    }), _el$0);
    insert(_el$7, createComponent2(Show, {
      get when() {
        return props.outcome() === "running";
      },
      get fallback() {
        return createComponent2(CellLine, {
          get cells() {
            return statusSweep.cells() ?? outcomeStatus();
          }
        });
      },
      get children() {
        var _el$8 = createElement("box"), _el$9 = createElement("spinner");
        insertNode(_el$8, _el$9);
        setProp(_el$8, "flexDirection", "row");
        setProp(_el$8, "gap", 1);
        setProp(_el$9, "frames", SPINNER_FRAMES);
        setProp(_el$9, "interval", 80);
        insert(_el$8, createComponent2(CellLine, {
          get cells() {
            return statusSweep.cells() ?? styled(stages[props.active()], colors.text);
          }
        }), null);
        effect((_$p) => setProp(_el$9, "color", colors.accent, _$p));
        return _el$8;
      }
    }), _el$0);
    insertNode(_el$0, _el$1);
    setProp(_el$0, "flexDirection", "row");
    setProp(_el$0, "gap", 1);
    insert(_el$0, createComponent2(CellLine, {
      get cells() {
        return rail();
      }
    }), _el$1);
    insertNode(_el$1, _el$10);
    insert(_el$1, (() => {
      var _c$ = memo2(() => props.outcome() === "success");
      return () => _c$() ? stages.length : props.active() + 1;
    })(), _el$10);
    insert(_el$1, () => stages.length, null);
    effect((_p$) => {
      var _v$ = props.animating(), _v$2 = colors.muted;
      _v$ !== _p$.e && (_p$.e = setProp(_el$6, "live", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$1, "fg", _v$2, _p$.t));
      return _p$;
    }, {
      e: void 0,
      t: void 0
    });
    return _el$6;
  })();
}
function CellLine(props) {
  return (() => {
    var _el$11 = createElement("text");
    setProp(_el$11, "truncate", true);
    insert(_el$11, createComponent2(Index, {
      get each() {
        return props.cells;
      },
      children: (cell) => (() => {
        var _el$12 = createElement("span");
        insert(_el$12, () => cell().char);
        effect((_$p) => setProp(_el$12, "style", {
          fg: cell().color,
          attributes: cell().bold ? TextAttributes2.BOLD : TextAttributes2.NONE
        }, _$p));
        return _el$12;
      })()
    }));
    return _el$11;
  })();
}

export { make };
