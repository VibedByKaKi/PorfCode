import { useRenderer, onAnimationTick, createElement, setProp, insert, createComponent as createComponent2, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal, createMemo, createEffect, onCleanup, Show } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { oneCellFrame } from '../ui/one-cell-motion.mjs';
import './spinner-renderable.mjs';
import { parseColor2, RGBA2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function OneCellSpinner(props) {
  const renderer = useRenderer();
  const [elapsed, setElapsed] = createSignal(0);
  const sequenced = () => !!props.animation.intro || !!props.animation.once || !!props.animation.pace;
  const frame = createMemo(() => oneCellFrame(props.animation, elapsed()));
  const complete = createMemo(() => frame().complete);
  const base = createMemo(() => parseColor2(props.color));
  const color = createMemo(() => {
    if (props.glow === false) return base();
    if (sequenced()) {
      const color2 = RGBA2.clone(base());
      color2.a *= frame().level;
      return color2;
    }
    const palette = props.animation.levels?.map((level) => {
      const color2 = RGBA2.clone(base());
      color2.a *= level;
      return color2;
    });
    return palette ? (frame2) => palette[frame2] : base();
  });
  createEffect(() => {
    props.animation;
    props.animations;
    setElapsed(props.age ?? 0);
  });
  const step = createMemo(() => {
    if (!sequenced() || props.animations === false || props.paused || complete()) return;
    return Math.max(1e3 / 60, Math.min(40, props.animation.interval / (props.speed ?? 1) / (props.animation.pace?.initial ?? 1)));
  });
  onAnimationTick(() => {
    const ms = step();
    return ms === void 0 ? void 0 : 1e3 / ms;
  }, (_deltaTime, ticks) => setElapsed((value) => value + ticks * step() * (props.speed ?? 1)));
  createEffect(() => {
    if (step() !== void 0) onCleanup(() => renderer.requestRender());
  });
  return (() => {
    var _el$ = createElement("box");
    setProp(_el$, "width", 1);
    setProp(_el$, "height", 1);
    setProp(_el$, "flexShrink", 0);
    insert(_el$, createComponent2(Show, {
      get when() {
        return props.animations !== false;
      },
      get fallback() {
        return (() => {
          var _el$3 = createElement("text");
          insert(_el$3, () => props.still ?? "▪");
          effect((_$p) => setProp(_el$3, "fg", base(), _$p));
          return _el$3;
        })();
      },
      get children() {
        var _el$2 = createElement("spinner");
        effect((_p$) => {
          var _v$ = sequenced() ? [frame().glyph] : props.animation.frames, _v$2 = props.animation.interval / (props.speed ?? 1), _v$3 = !props.paused && !sequenced(), _v$4 = color();
          _v$ !== _p$.e && (_p$.e = setProp(_el$2, "frames", _v$, _p$.e));
          _v$2 !== _p$.t && (_p$.t = setProp(_el$2, "interval", _v$2, _p$.t));
          _v$3 !== _p$.a && (_p$.a = setProp(_el$2, "autoplay", _v$3, _p$.a));
          _v$4 !== _p$.o && (_p$.o = setProp(_el$2, "color", _v$4, _p$.o));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0,
          o: void 0
        });
        return _el$2;
      }
    }));
    return _el$;
  })();
}

export { OneCellSpinner };
