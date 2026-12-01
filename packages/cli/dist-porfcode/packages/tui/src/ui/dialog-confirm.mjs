import { createComponent as createComponent2, createElement, insert, effect, setProp } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme } from '../context/theme.mjs';
import { useNewDesigns } from '../config/index.mjs';
import { useDialog, DialogLayout, DialogButtons, DialogHeader } from './dialog.mjs';
import { createStore } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { titlecase } from '../util/locale.mjs';

const keys = ["cancel", "confirm"];
function DialogConfirm(props) {
  const dialog = useDialog();
  const theme = useTheme().surface("dialog");
  const newDesigns = useNewDesigns();
  const [store, setStore] = createStore({
    active: "confirm"
  });
  const choose = (key) => {
    if (key === "confirm") props.onConfirm?.();
    if (key === "cancel") props.onCancel?.();
    dialog.clear();
  };
  const toggle = () => setStore("active", store.active === "confirm" ? "cancel" : "confirm");
  Keymap.createLayer(() => ({
    mode: "modal",
    commands: [{
      bind: "return",
      title: "Confirm dialog selection",
      group: "Dialog",
      run: () => choose(store.active)
    }, {
      bind: "left",
      title: "Previous dialog option",
      group: "Dialog",
      run: toggle
    }, {
      bind: "right",
      title: "Next dialog option",
      group: "Dialog",
      run: toggle
    }, {
      bind: "tab",
      title: "Next dialog option",
      group: "Dialog",
      run: toggle
    }, {
      bind: "shift+tab",
      title: "Previous dialog option",
      group: "Dialog",
      run: toggle
    }, ...newDesigns() ? [{
      bind: "escape",
      title: "Cancel",
      group: "Dialog",
      run: () => choose("cancel")
    }] : []]
  }));
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        get title() {
          return props.title;
        }
      });
    },
    get buttons() {
      return createComponent2(DialogButtons, {
        get buttons() {
          return keys.map((key) => ({
            label: titlecase(props.label?.[key] ?? key),
            run: () => choose(key)
          }));
        },
        get active() {
          return keys.indexOf(store.active);
        },
        onActive: (index) => setStore("active", keys[index])
      });
    },
    get children() {
      var _el$ = createElement("text");
      insert(_el$, () => props.message);
      effect((_$p) => setProp(_el$, "fg", theme.text.muted, _$p));
      return _el$;
    }
  });
}

export { DialogConfirm };
