import { createComponent as createComponent2, createElement, insertNode, setProp, insert, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, createMemo, createEffect, Show, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useTheme } from '../context/theme.mjs';
import { Spinner } from './spinner.mjs';

function StartupLoading(props) {
  const theme = useTheme();
  const [show, setShow] = createSignal(false);
  const text = createMemo(() => props.ready() ? "Finishing startup…" : "Loading plugins…");
  let wait;
  let hold;
  let stamp = 0;
  createEffect(() => {
    if (props.ready()) {
      if (wait) {
        clearTimeout(wait);
        wait = void 0;
      }
      if (!show()) return;
      if (hold) return;
      const left = 3e3 - (Date.now() - stamp);
      if (left <= 0) {
        setShow(false);
        return;
      }
      hold = setTimeout(() => {
        hold = void 0;
        setShow(false);
      }, left).unref();
      return;
    }
    if (hold) {
      clearTimeout(hold);
      hold = void 0;
    }
    if (show()) return;
    if (wait) return;
    wait = setTimeout(() => {
      wait = void 0;
      stamp = Date.now();
      setShow(true);
    }, 500).unref();
  });
  onCleanup(() => {
    if (wait) clearTimeout(wait);
    if (hold) clearTimeout(hold);
  });
  return createComponent2(Show, {
    get when() {
      return show();
    },
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("box");
      insertNode(_el$, _el$2);
      setProp(_el$, "position", "absolute");
      setProp(_el$, "zIndex", 5e3);
      setProp(_el$, "left", 0);
      setProp(_el$, "right", 0);
      setProp(_el$, "bottom", 1);
      setProp(_el$, "justifyContent", "center");
      setProp(_el$, "alignItems", "center");
      setProp(_el$2, "paddingLeft", 1);
      setProp(_el$2, "paddingRight", 1);
      insert(_el$2, createComponent2(Spinner, {
        get color() {
          return theme.text.muted;
        },
        get children() {
          return text();
        }
      }));
      effect((_$p) => setProp(_el$2, "backgroundColor", theme.background.raised.base, _$p));
      return _el$;
    }
  });
}

export { StartupLoading };
