import { createComponent as createComponent2, createElement, use, setProp, insert, insertNode, effect } from '../../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo, createSignal, createEffect, on, onCleanup, Show, For } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import '../../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { useData } from '../../../context/data.mjs';
import { useClient } from '../../../context/client.mjs';
import { useTheme } from '../../../context/theme.mjs';
import { Keymap } from '../../../context/keymap.mjs';
import { duration } from '../../../../../util/src/duration.mjs';
import { scriptLabel } from '../../../util/session.mjs';
import { useComposerTab } from './context.mjs';
import { TextAttributes2 } from '../../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function ScriptsTab(props) {
  const data = useData();
  const client = useClient();
  const theme = useTheme();
  const composer = useComposerTab();
  const shortcuts = Keymap.useShortcuts();
  const runningScripts = createMemo(() => data.session.get(props.sessionID)?.parentID ? [] : data.job.list(props.sessionID).filter((job) => job.kind === "codemode" && job.sessionID === props.sessionID));
  const entries = createMemo(() => {
    if (!composer.active("scripts")) return [];
    const messages = data.session.message.list(props.sessionID);
    return runningScripts().map((job) => ({
      id: job.id,
      label: scriptLabel(messages, job),
      started: job.time.started
    }));
  });
  const [store, setStore] = createStore({
    selected: 0
  });
  const [now, setNow] = createSignal(Date.now());
  let scroll;
  createEffect(() => {
    const count = runningScripts().length;
    if (store.selected >= count) setStore("selected", Math.max(0, count - 1));
  });
  createEffect(() => {
    if (!composer.active("scripts")) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1e3);
    onCleanup(() => clearInterval(timer));
  });
  createEffect(() => {
    if (!scroll || scroll.isDestroyed) return;
    const target = scroll.getChildren()[store.selected];
    if (!target) return;
    const y = target.y - scroll.y;
    if (y >= scroll.height || y < 0) {
      const center = Math.floor(scroll.height / 2);
      scroll.scrollBy(y - center);
    }
  });
  createEffect(on(() => runningScripts().length > 0, (running) => {
    if (!running) return;
    onCleanup(composer.register({
      id: "scripts",
      label: "Scripts",
      hints: () => runningScripts()[store.selected] ? [{
        label: "cancel",
        shortcut: shortcuts.get("composer.script.cancel") ?? ""
      }] : []
    }));
  }));
  Keymap.createLayer(() => ({
    mode: "composer",
    enabled: () => composer.active("scripts"),
    priority: 1,
    commands: [{
      id: "composer.script.up",
      title: "Previous script",
      group: "Composer",
      run() {
        if (store.selected === 0) {
          composer.close();
          return;
        }
        setStore("selected", (prev) => prev - 1);
      }
    }, {
      id: "composer.script.down",
      title: "Next script",
      group: "Composer",
      run() {
        const count = runningScripts().length;
        if (count === 0) return;
        setStore("selected", (prev) => (prev + 1) % count);
      }
    }, {
      id: "composer.script.cancel",
      title: "Cancel script",
      group: "Composer",
      run() {
        const job = runningScripts()[store.selected];
        if (job) void client.api.experimental.job.cancel({
          id: job.id
        });
      }
    }]
  }));
  return createComponent2(Show, {
    get when() {
      return composer.active("scripts");
    },
    get children() {
      var _el$ = createElement("scrollbox");
      use((r) => scroll = r, _el$);
      setProp(_el$, "scrollbarOptions", {
        visible: false
      });
      setProp(_el$, "maxHeight", 5);
      insert(_el$, createComponent2(For, {
        get each() {
          return entries();
        },
        children: (entry, index) => {
          const active = createMemo(() => index() === store.selected);
          const elapsed = createMemo(() => {
            const ms = Math.max(0, now() - entry.started);
            return ms < 6e4 ? `${Math.floor(ms / 1e3)}s` : duration(ms);
          });
          return (() => {
            var _el$2 = createElement("box"), _el$3 = createElement("box"), _el$4 = createElement("text"), _el$5 = createElement("text");
            insertNode(_el$2, _el$3);
            insertNode(_el$2, _el$5);
            setProp(_el$2, "flexDirection", "row");
            setProp(_el$2, "gap", 1);
            setProp(_el$2, "paddingLeft", 1);
            setProp(_el$2, "paddingRight", 1);
            setProp(_el$2, "onMouseMove", () => setStore("selected", index()));
            insertNode(_el$3, _el$4);
            setProp(_el$3, "flexGrow", 1);
            setProp(_el$3, "minWidth", 0);
            setProp(_el$3, "flexDirection", "row");
            setProp(_el$4, "wrapMode", "none");
            setProp(_el$4, "truncate", true);
            insert(_el$4, () => entry.label);
            setProp(_el$5, "wrapMode", "none");
            setProp(_el$5, "flexShrink", 0);
            insert(_el$5, elapsed);
            effect((_p$) => {
              var _v$ = active() ? theme.background.action.primary.focused : theme.background.action.primary.base, _v$2 = active() ? theme.text.action.primary.focused : theme.text.action.primary.base, _v$3 = active() ? TextAttributes2.BOLD : void 0, _v$4 = active() ? theme.text.action.primary.focused : theme.text.muted;
              _v$ !== _p$.e && (_p$.e = setProp(_el$2, "backgroundColor", _v$, _p$.e));
              _v$2 !== _p$.t && (_p$.t = setProp(_el$4, "fg", _v$2, _p$.t));
              _v$3 !== _p$.a && (_p$.a = setProp(_el$4, "attributes", _v$3, _p$.a));
              _v$4 !== _p$.o && (_p$.o = setProp(_el$5, "fg", _v$4, _p$.o));
              return _p$;
            }, {
              e: void 0,
              t: void 0,
              a: void 0,
              o: void 0
            });
            return _el$2;
          })();
        }
      }));
      return _el$;
    }
  });
}

export { ScriptsTab };
