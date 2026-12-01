import { createComponent as createComponent2, createElement, setProp, insert, insertNode, effect } from '../../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, onMount, createEffect, Show, For, createMemo, onCleanup } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import '../../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { Keymap } from '../../../context/keymap.mjs';
import { useSessionTerminals } from '../../../context/session-terminals.mjs';
import { useTheme } from '../../../context/theme.mjs';
import { useToast } from '../../../ui/toast.mjs';
import { useComposerTab } from './context.mjs';
import { TextAttributes2 } from '../../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function TerminalsTab(props) {
  const composer = useComposerTab();
  const terminals = useSessionTerminals();
  const theme = useTheme();
  const toast = useToast();
  const failure = () => toast.show({
    variant: "error",
    message: "Unable to load terminal"
  });
  const [selected, setSelected] = createSignal();
  const session = () => terminals.get(props.sessionID);
  const entries = () => session()?.terminals ?? [];
  onMount(() => {
    const cleanup = composer.register({
      id: "terminals",
      label: "Terminals"
    });
    onCleanup(cleanup);
  });
  createEffect(() => {
    if (!composer.active("terminals")) return;
    const index = entries().findIndex((terminal) => terminal.id === props.visibleTerminalID);
    setSelected(index < 0 ? void 0 : index);
  });
  const select = () => {
    const index = selected();
    if (index === void 0) return;
    const terminal = entries()[index];
    composer.close();
    if (terminal) {
      void terminals.selectTerminal(props.sessionID, terminal.id).catch(failure);
      return;
    }
    void terminals.newTerminal(props.sessionID).catch(failure);
  };
  Keymap.createLayer(() => ({
    mode: "composer",
    enabled: () => composer.active("terminals"),
    priority: 1,
    commands: [{
      id: "composer.terminal.up",
      title: "Previous terminal",
      group: "Composer",
      run: () => setSelected((index) => ((index ?? 0) + entries().length) % (entries().length + 1))
    }, {
      id: "composer.terminal.down",
      title: "Next terminal",
      group: "Composer",
      run: () => setSelected((index) => ((index ?? -1) + 1) % (entries().length + 1))
    }, {
      id: "composer.terminal.select",
      title: "Select terminal",
      group: "Composer",
      run: select
    }]
  }));
  return createComponent2(Show, {
    get when() {
      return composer.active("terminals");
    },
    get children() {
      var _el$ = createElement("scrollbox");
      setProp(_el$, "scrollbarOptions", {
        visible: false
      });
      setProp(_el$, "maxHeight", 5);
      insert(_el$, createComponent2(For, {
        get each() {
          return [...entries(), void 0];
        },
        children: (terminal, index) => {
          const active = createMemo(() => index() === selected());
          const current = () => terminal !== void 0 && terminal.id === props.visibleTerminalID;
          return (() => {
            var _el$2 = createElement("box"), _el$3 = createElement("text");
            insertNode(_el$2, _el$3);
            setProp(_el$2, "flexDirection", "row");
            setProp(_el$2, "paddingLeft", 1);
            setProp(_el$2, "paddingRight", 1);
            setProp(_el$2, "onMouseMove", () => setSelected(index()));
            setProp(_el$2, "onMouseUp", () => {
              setSelected(index());
              select();
            });
            setProp(_el$3, "wrapMode", "none");
            setProp(_el$3, "truncate", true);
            insert(_el$3, () => terminal?.foregroundProcess ?? terminal?.title ?? "+ New terminal");
            effect((_p$) => {
              var _v$ = active() ? theme.background.action.primary.focused : current() ? theme.background.action.primary.selected : theme.background.action.primary.base, _v$2 = active() ? theme.text.action.primary.focused : current() ? theme.text.action.primary.selected : theme.text.action.primary.base, _v$3 = active() ? TextAttributes2.BOLD : void 0;
              _v$ !== _p$.e && (_p$.e = setProp(_el$2, "backgroundColor", _v$, _p$.e));
              _v$2 !== _p$.t && (_p$.t = setProp(_el$3, "fg", _v$2, _p$.t));
              _v$3 !== _p$.a && (_p$.a = setProp(_el$3, "attributes", _v$3, _p$.a));
              return _p$;
            }, {
              e: void 0,
              t: void 0,
              a: void 0
            });
            return _el$2;
          })();
        }
      }));
      return _el$;
    }
  });
}

export { TerminalsTab };
