import { createComponent as createComponent2, createElement, setProp, insert, memo as memo2, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { ClientError } from '../../../client/src/promise/generated/client-error.mjs';
import { createSignal, onMount, Show, onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useClient } from '../context/client.mjs';
import { useTheme } from '../context/theme.mjs';
import { SplitBorder } from '../ui/border.mjs';
import { useToast } from '../ui/toast.mjs';
import { errorMessage } from '../util/error.mjs';
import { isRecord } from '../util/record.mjs';
import { Spinner } from './spinner.mjs';

const retries = 30;
function MigrationOverlay(props) {
  const client = useClient();
  const toast = useToast();
  const theme = useTheme();
  const [progress, setProgress] = createSignal();
  const abort = new AbortController();
  const interval = props.interval ?? 1e3;
  onMount(async () => {
    await wait(interval, abort.signal);
    void (async () => {
      let failures = 0;
      while (!abort.signal.aborted) {
        const status = await client.api.experimental.migration.v1.status({
          signal: abort.signal
        }).catch((error) => {
          if (abort.signal.aborted || !transient(error) || ++failures > retries) throw error;
          return void 0;
        });
        if (status) {
          failures = 0;
          setProgress(status.status === "running" ? status.progress : void 0);
          if (status.status === "completed") return;
          if (status.status === "error") throw new Error(status.error);
        }
        await wait(interval, abort.signal);
      }
    })().catch((error) => {
      if (abort.signal.aborted) return;
      setProgress(void 0);
      toast.show({
        variant: "error",
        title: "Data migration failed",
        message: errorMessage(error),
        duration: 1e4
      });
    });
  });
  onCleanup(() => abort.abort());
  const count = (value) => {
    if (value.numerator === void 0) return "";
    if (value.denominator === void 0) return ` ${value.numerator}`;
    return ` ${value.numerator}/${value.denominator}`;
  };
  return createComponent2(Show, {
    get when() {
      return progress();
    },
    children: (value) => (() => {
      var _el$ = createElement("box");
      setProp(_el$, "position", "absolute");
      setProp(_el$, "zIndex", 1e4);
      setProp(_el$, "top", 1);
      setProp(_el$, "right", 2);
      setProp(_el$, "flexDirection", "row");
      setProp(_el$, "border", ["left"]);
      setProp(_el$, "paddingLeft", 2);
      setProp(_el$, "paddingRight", 2);
      setProp(_el$, "paddingTop", 1);
      setProp(_el$, "paddingBottom", 1);
      insert(_el$, createComponent2(Spinner, {
        get color() {
          return theme.text.feedback.info.base;
        },
        get children() {
          return [memo2(() => value().label), memo2(() => count(value()))];
        }
      }));
      effect((_p$) => {
        var _v$ = theme.background.raised.high, _v$2 = theme.text.feedback.info.base, _v$3 = SplitBorder.customBorderChars;
        _v$ !== _p$.e && (_p$.e = setProp(_el$, "backgroundColor", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = setProp(_el$, "borderColor", _v$2, _p$.t));
        _v$3 !== _p$.a && (_p$.a = setProp(_el$, "customBorderChars", _v$3, _p$.a));
        return _p$;
      }, {
        e: void 0,
        t: void 0,
        a: void 0
      });
      return _el$;
    })()
  });
}
function transient(error) {
  if (!(error instanceof ClientError)) return false;
  if (error.reason === "Transport") return true;
  return error.reason === "UnexpectedStatus" && isRecord(error.cause) && Number(error.cause.status) >= 500;
}
function wait(delay, signal) {
  return new Promise((resolve) => {
    const timer = setTimeout(done, delay);
    signal.addEventListener("abort", done, {
      once: true
    });
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
  });
}

export { MigrationOverlay };
