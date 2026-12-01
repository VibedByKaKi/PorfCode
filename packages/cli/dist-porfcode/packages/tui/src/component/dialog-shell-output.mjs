import { useTerminalDimensions, createComponent as createComponent2, createElement, insertNode, setProp, insert, createTextNode, effect, use } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { isShellNotFoundError } from '../../../client/src/promise/generated/types.mjs';
import { createSignal, createMemo, createEffect, Show, onCleanup, untrack } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import stripAnsi from '../../../../node_modules/.bun/strip-ansi@7.1.2/node_modules/strip-ansi/index.mjs';
import { tail } from '../../../util/src/text-boundary.mjs';
import { useNewDesigns } from '../config/index.mjs';
import { useClient } from '../context/client.mjs';
import { useClipboard } from '../context/clipboard.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme } from '../context/theme.mjs';
import { useDialog, DialogLayout, DialogFooter, DialogHeader } from '../ui/dialog.mjs';
import { useToast } from '../ui/toast.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

const PAGE_BYTES = 64 * 1024;
function DialogShellOutput(props) {
  const client = useClient();
  const dialog = useDialog();
  const theme = useTheme().surface("dialog");
  const dimensions = useTerminalDimensions();
  const clipboard = useClipboard();
  const toast = useToast();
  const newDesigns = useNewDesigns();
  const [copied, setCopied] = createSignal();
  const [info, setInfo] = createSignal(props.shell);
  const [output, setOutput] = createSignal();
  const [omitted, setOmitted] = createSignal(false);
  const [error, setError] = createSignal("");
  const text = createMemo(() => stripAnsi(output() ?? "").replace(/\r\n?/g, "\n"));
  const height = () => Math.max(3, Math.floor(dimensions().height * 0.6) - 6);
  let scroll;
  dialog.setSize("xlarge");
  dialog.setCentered(true);
  createEffect(() => {
    const id = props.shell.id;
    const location = {
      directory: props.location.directory
    };
    let cursor;
    let disposed = false;
    let missing = false;
    let timer;
    const load = async () => {
      if (untrack(info).status === "running") {
        const current = await client.api.shell.get({
          id,
          location
        });
        if (disposed) return false;
        setInfo(current.data);
      }
      if (cursor === void 0) {
        const head = await client.api.shell.output({
          id,
          location,
          cursor: Number.MAX_SAFE_INTEGER
        });
        if (disposed) return false;
        cursor = Math.max(0, head.data.size - PAGE_BYTES);
        setOmitted(cursor > 0);
      }
      const page = await client.api.shell.output({
        id,
        location,
        cursor,
        limit: PAGE_BYTES
      });
      if (disposed) return false;
      const advanced = page.data.cursor > cursor;
      cursor = page.data.cursor;
      setOutput((previous) => {
        const next = (previous ?? "") + page.data.output;
        if (next.length > PAGE_BYTES) setOmitted(true);
        return tail(next, PAGE_BYTES);
      });
      setError("");
      return advanced && cursor < page.data.size;
    };
    const poll = () => {
      void load().catch((cause) => {
        if (disposed) return;
        missing = isShellNotFoundError(cause);
        setError(missing ? "Shell output is no longer available." : "Unable to read shell output. Retrying…");
      }).then((more) => {
        if (!disposed && !missing) timer = setTimeout(poll, more ? 0 : 1e3);
      });
    };
    poll();
    onCleanup(() => {
      disposed = true;
      clearTimeout(timer);
    });
  });
  const status = () => {
    if (info().status === "running") return "Running";
    if (info().status === "timeout") return "Timed out";
    if (info().status === "killed") return "Killed";
    return info().exit === void 0 ? "Exited" : `Exited · code ${info().exit}`;
  };
  const copy = (kind) => {
    const value = kind === "command" ? props.shell.command : text();
    if (!value) return;
    void clipboard.write(value).then(() => setCopied(kind)).catch(toast.error);
  };
  const copyAction = (kind, key) => copied() === kind ? {
    title: "✓ copied",
    color: theme.text.feedback.success.base,
    onTrigger: () => copy(kind)
  } : {
    title: `copy ${kind}`,
    key,
    onTrigger: () => copy(kind)
  };
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [...newDesigns() ? [{
      bind: "c",
      title: "Copy command",
      group: "Shell",
      run: () => copy("command")
    }, {
      bind: "o",
      title: "Copy output",
      group: "Shell",
      run: () => copy("output")
    }] : [], {
      bind: "up",
      title: "Scroll output up",
      group: "Shell",
      run: () => scroll?.scrollBy(-1)
    }, {
      bind: "down",
      title: "Scroll output down",
      group: "Shell",
      run: () => scroll?.scrollBy(1)
    }, {
      bind: "pageup",
      title: "Previous output page",
      group: "Shell",
      run: () => scroll?.scrollBy(-height())
    }, {
      bind: "pagedown",
      title: "Next output page",
      group: "Shell",
      run: () => scroll?.scrollBy(height())
    }, {
      bind: "home",
      title: "First loaded output",
      group: "Shell",
      run: () => scroll?.scrollTo(0)
    }, {
      bind: "end",
      title: "Follow shell output",
      group: "Shell",
      run: () => scroll?.scrollTo(Infinity)
    }]
  }));
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        get gap() {
          return dimensions().width < 60 ? 1 : 2;
        },
        get titleView() {
          return (() => {
            var _el$9 = createElement("text");
            insertNode(_el$9, createTextNode(`Shell output`));
            setProp(_el$9, "flexGrow", 1);
            effect((_p$) => {
              var _v$4 = theme.text.base, _v$5 = TextAttributes2.BOLD;
              _v$4 !== _p$.e && (_p$.e = setProp(_el$9, "fg", _v$4, _p$.e));
              _v$5 !== _p$.t && (_p$.t = setProp(_el$9, "attributes", _v$5, _p$.t));
              return _p$;
            }, {
              e: void 0,
              t: void 0
            });
            return _el$9;
          })();
        },
        get children() {
          var _el$8 = createElement("text");
          insert(_el$8, status);
          effect((_$p) => setProp(_el$8, "fg", theme.text.muted, _$p));
          return _el$8;
        }
      });
    },
    get footer() {
      return {
        actions: {
          primary: [{
            title: "follow",
            key: "end",
            onTrigger: () => scroll?.scrollTo(Infinity)
          }, copyAction("command", "c"), copyAction("output", "o")]
        }
      };
    },
    get legacyFooter() {
      return createComponent2(DialogFooter, {
        actions: {
          secondary: [{
            title: "scroll",
            key: "↑/↓"
          }, {
            title: "follow",
            key: "end"
          }, {
            title: "back",
            key: "esc"
          }]
        }
      });
    },
    get children() {
      var _el$ = createElement("box"), _el$2 = createElement("text"), _el$5 = createElement("scrollbox"), _el$6 = createElement("text");
      insertNode(_el$, _el$2);
      insertNode(_el$, _el$5);
      setProp(_el$, "gap", 1);
      setProp(_el$2, "maxHeight", 3);
      setProp(_el$2, "wrapMode", "word");
      insert(_el$2, () => props.shell.command);
      insert(_el$, createComponent2(Show, {
        get when() {
          return omitted();
        },
        get children() {
          var _el$3 = createElement("text");
          insertNode(_el$3, createTextNode(`Earlier output omitted · showing recent output`));
          effect((_$p) => setProp(_el$3, "fg", theme.text.muted, _$p));
          return _el$3;
        }
      }), _el$5);
      insertNode(_el$5, _el$6);
      use((value) => scroll = value, _el$5);
      setProp(_el$5, "id", "shell-output-scroll");
      setProp(_el$5, "stickyScroll", true);
      setProp(_el$5, "stickyStart", "bottom");
      setProp(_el$5, "scrollbarOptions", {
        visible: false
      });
      setProp(_el$6, "wrapMode", "word");
      insert(_el$6, () => text() || (output() === void 0 ? "Loading output…" : "No captured output. Output redirected to files is not shown here."));
      insert(_el$, createComponent2(Show, {
        get when() {
          return error();
        },
        get children() {
          var _el$7 = createElement("text");
          insert(_el$7, error);
          effect((_$p) => setProp(_el$7, "fg", theme.text.feedback.error.base, _$p));
          return _el$7;
        }
      }), null);
      effect((_p$) => {
        var _v$ = theme.text.muted, _v$2 = height(), _v$3 = theme.text.base;
        _v$ !== _p$.e && (_p$.e = setProp(_el$2, "fg", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = setProp(_el$5, "height", _v$2, _p$.t));
        _v$3 !== _p$.a && (_p$.a = setProp(_el$6, "fg", _v$3, _p$.a));
        return _p$;
      }, {
        e: void 0,
        t: void 0,
        a: void 0
      });
      return _el$;
    }
  });
}

export { DialogShellOutput };
