import { createComponent as createComponent2, createElement, use, setProp, insert, insertNode, effect, createTextNode } from '../../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo, createEffect, onMount, Show, For, onCleanup } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { createStore } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import '../../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { useData } from '../../../context/data.mjs';
import { useClient } from '../../../context/client.mjs';
import { useTheme } from '../../../context/theme.mjs';
import { Keymap } from '../../../context/keymap.mjs';
import { useComposerTab } from './context.mjs';
import { useDialog } from '../../../ui/dialog.mjs';
import { DialogShellOutput } from '../../../component/dialog-shell-output.mjs';
import { TextAttributes2 } from '../../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function ShellTab(props) {
  const data = useData();
  const client = useClient();
  const theme = useTheme();
  const composer = useComposerTab();
  const shortcuts = Keymap.useShortcuts();
  const dialog = useDialog();
  const entries = createMemo(() => data.shell.listBySession(props.sessionID).filter((shell) => shell.status === "running"));
  const [store, setStore] = createStore({
    selected: 0
  });
  let scroll;
  const selectedEntry = createMemo(() => entries()[store.selected]);
  const open = () => {
    const entry = selectedEntry();
    if (entry) dialog.replace(() => createComponent2(DialogShellOutput, {
      shell: entry,
      get location() {
        return entry.location;
      }
    }));
  };
  createEffect(() => {
    if (store.selected >= entries().length) setStore("selected", Math.max(0, entries().length - 1));
  });
  createEffect(() => {
    if (!scroll) return;
    const target = scroll.getChildren()[store.selected];
    if (!target) return;
    const y = target.y - scroll.y;
    if (y >= scroll.height || y < 0) {
      const center = Math.floor(scroll.height / 2);
      scroll.scrollBy(y - center);
    }
  });
  onMount(() => {
    const cleanup = composer.register({
      id: "shell",
      label: "Shell",
      hints: () => selectedEntry() ? [{
        label: "output",
        shortcut: shortcuts.get("composer.shell.select") ?? ""
      }, {
        label: "kill",
        shortcut: shortcuts.get("composer.shell.kill") ?? ""
      }] : []
    });
    onCleanup(cleanup);
  });
  Keymap.createLayer(() => ({
    mode: "composer",
    enabled: () => composer.active("shell"),
    priority: 1,
    commands: [{
      id: "composer.shell.up",
      title: "Previous shell",
      group: "Composer",
      run() {
        if (store.selected === 0) {
          composer.close();
          return;
        }
        setStore("selected", (prev) => prev - 1);
      }
    }, {
      id: "composer.shell.down",
      title: "Next shell",
      group: "Composer",
      run() {
        const list = entries();
        if (list.length === 0) return;
        setStore("selected", (prev) => (prev + 1) % list.length);
      }
    }, {
      id: "composer.shell.select",
      title: "View shell output",
      group: "Composer",
      run: open
    }, {
      id: "composer.shell.kill",
      title: "Kill shell command",
      group: "Composer",
      run() {
        const entry = selectedEntry();
        if (!entry) return;
        void client.api.shell.remove({
          id: entry.id,
          location: {
            directory: entry.location.directory
          }
        });
      }
    }]
  }));
  return createComponent2(Show, {
    get when() {
      return composer.active("shell");
    },
    get children() {
      var _el$ = createElement("scrollbox");
      use((r) => scroll = r, _el$);
      setProp(_el$, "scrollbarOptions", {
        visible: false
      });
      setProp(_el$, "maxHeight", 5);
      insert(_el$, createComponent2(Show, {
        get when() {
          return entries().length > 0;
        },
        get fallback() {
          return (() => {
            var _el$2 = createElement("text");
            insertNode(_el$2, createTextNode(` No shell commands`));
            effect((_$p) => setProp(_el$2, "fg", theme.text.muted, _$p));
            return _el$2;
          })();
        },
        get children() {
          return createComponent2(For, {
            get each() {
              return entries();
            },
            children: (shell, index) => {
              const active = createMemo(() => index() === store.selected);
              return (() => {
                var _el$4 = createElement("box"), _el$5 = createElement("text");
                insertNode(_el$4, _el$5);
                setProp(_el$4, "flexDirection", "row");
                setProp(_el$4, "paddingLeft", 1);
                setProp(_el$4, "paddingRight", 1);
                setProp(_el$4, "onMouseMove", () => setStore("selected", index()));
                setProp(_el$4, "onMouseUp", () => {
                  setStore("selected", index());
                  open();
                });
                setProp(_el$5, "wrapMode", "none");
                insert(_el$5, () => shell.command.split("\n", 1)[0]);
                effect((_p$) => {
                  var _v$ = active() ? theme.background.action.primary.focused : theme.background.action.primary.base, _v$2 = active() ? theme.text.action.primary.focused : theme.text.action.primary.base, _v$3 = active() ? TextAttributes2.BOLD : void 0;
                  _v$ !== _p$.e && (_p$.e = setProp(_el$4, "backgroundColor", _v$, _p$.e));
                  _v$2 !== _p$.t && (_p$.t = setProp(_el$5, "fg", _v$2, _p$.t));
                  _v$3 !== _p$.a && (_p$.a = setProp(_el$5, "attributes", _v$3, _p$.a));
                  return _p$;
                }, {
                  e: void 0,
                  t: void 0,
                  a: void 0
                });
                return _el$4;
              })();
            }
          });
        }
      }));
      return _el$;
    }
  });
}

export { ShellTab };
