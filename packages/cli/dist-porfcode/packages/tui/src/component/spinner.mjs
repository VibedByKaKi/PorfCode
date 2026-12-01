import { onAnimationTick, createComponent as createComponent2, memo as memo2, createElement, insertNode, setProp, insert, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, Show } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useTheme } from '../context/theme.mjs';
import { useConfig } from '../config/index.mjs';
import './spinner-renderable.mjs';
import { SPINNER_FRAMES } from './spinner-frames.mjs';
import { ShimmerText } from './shimmer-text.mjs';

function Spinner(props) {
  const theme = useTheme();
  const config = useConfig().data;
  const color = () => props.color ?? theme.text.muted;
  const [frame, setFrame] = createSignal(0);
  onAnimationTick(() => (config.animations ?? true) && props.shimmer ? 1e3 / 80 : void 0, (_deltaTime, ticks) => setFrame((value) => (value + ticks) % SPINNER_FRAMES.length));
  return createComponent2(Show, {
    get when() {
      return config.animations ?? true;
    },
    get fallback() {
      return (() => {
        var _el$ = createElement("text");
        insert(_el$, (() => {
          var _c$ = memo2(() => !!props.children);
          return () => _c$() ? ["⋯ ", memo2(() => props.children)] : "⋯";
        })());
        effect((_$p) => setProp(_el$, "fg", color(), _$p));
        return _el$;
      })();
    },
    get children() {
      return createComponent2(Show, {
        get when() {
          return props.shimmer;
        },
        get fallback() {
          return (() => {
            var _el$2 = createElement("box"), _el$3 = createElement("box"), _el$4 = createElement("spinner");
            insertNode(_el$2, _el$3);
            setProp(_el$2, "flexDirection", "row");
            setProp(_el$2, "gap", 1);
            insertNode(_el$3, _el$4);
            setProp(_el$3, "flexShrink", 0);
            setProp(_el$4, "frames", SPINNER_FRAMES);
            setProp(_el$4, "interval", 80);
            insert(_el$2, createComponent2(Show, {
              get when() {
                return props.children;
              },
              get children() {
                var _el$5 = createElement("text");
                insert(_el$5, () => props.children);
                effect((_$p) => setProp(_el$5, "fg", color(), _$p));
                return _el$5;
              }
            }), null);
            effect((_p$) => {
              var _v$ = props.children ? 1 : 0, _v$2 = color();
              _v$ !== _p$.e && (_p$.e = setProp(_el$2, "flexShrink", _v$, _p$.e));
              _v$2 !== _p$.t && (_p$.t = setProp(_el$4, "color", _v$2, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$2;
          })();
        },
        children: (shimmer) => createComponent2(ShimmerText, {
          get fg() {
            return color();
          },
          get shimmer() {
            return shimmer();
          },
          get children() {
            return [memo2(() => SPINNER_FRAMES[frame()]), " ", memo2(() => props.children)];
          }
        })
      });
    }
  });
}

export { SPINNER_FRAMES, Spinner };
