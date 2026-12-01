import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useLocal } from '../context/local.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { useDialog } from '../ui/dialog.mjs';
import { useNewDesigns } from '../config/index.mjs';

function DialogVariant() {
  const local = useLocal();
  const dialog = useDialog();
  const newDesigns = useNewDesigns();
  const options = createMemo(() => [{
    value: "default",
    title: "Default",
    onSelect: () => {
      dialog.clear();
      local.model.variant.set(void 0);
    }
  }, ...local.model.variant.list().filter((variant) => variant !== "default").map((variant) => ({
    value: variant,
    title: variant,
    onSelect: () => {
      dialog.clear();
      local.model.variant.set(variant);
    }
  }))]);
  return createComponent2(DialogSelect, {
    get options() {
      return options();
    },
    title: "Select variant",
    get renderFilter() {
      return !newDesigns();
    },
    get current() {
      return local.model.variant.current() ?? "default";
    },
    flat: true
  });
}

export { DialogVariant };
