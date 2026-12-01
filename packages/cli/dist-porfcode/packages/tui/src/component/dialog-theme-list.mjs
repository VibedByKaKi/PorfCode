import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { useThemes } from '../context/theme.mjs';
import { useDialog } from '../ui/dialog.mjs';
import { onCleanup } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';

function DialogThemeList(props) {
  const themes = useThemes();
  const options = Object.keys(themes.all()).sort((a, b) => a.localeCompare(b, void 0, {
    sensitivity: "base"
  })).map((value) => ({
    title: value,
    value
  }));
  const dialog = useDialog();
  let confirmed = false;
  let ref;
  const initial = themes.selected;
  onCleanup(() => {
    if (!confirmed) themes.set(initial);
  });
  return createComponent2(DialogSelect, {
    title: "Themes",
    searchInTitle: true,
    titlePlaceholder: "Search themes",
    options,
    current: initial,
    get onCancel() {
      return props.onClose;
    },
    onMove: (opt) => {
      themes.set(opt.value);
    },
    onSelect: (opt) => {
      themes.set(opt.value);
      confirmed = true;
      if (props.onClose) return props.onClose();
      dialog.clear();
    },
    ref: (r) => {
      ref = r;
    },
    onFilter: (query) => {
      if (query.length === 0) {
        themes.set(initial);
        return;
      }
      const first = ref.filtered[0];
      if (first) themes.set(first.value);
    }
  });
}

export { DialogThemeList };
