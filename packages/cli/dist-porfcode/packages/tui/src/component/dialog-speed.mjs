import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useNewDesigns } from '../config/index.mjs';
import { useLocal } from '../context/local.mjs';
import { useDialog } from '../ui/dialog.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { titlecase } from '../util/locale.mjs';

function DialogSpeed() {
  const local = useLocal();
  const dialog = useDialog();
  const newDesigns = useNewDesigns();
  const options = createMemo(() => {
    const speeds = local.model.speed.list();
    const option = (speed) => ({
      value: speed.id,
      title: titlecase(speed.id),
      footer: speed.price === void 0 ? void 0 : `${Number(speed.price.toFixed(2))}× price`,
      onSelect: () => {
        dialog.clear();
        local.model.speed.set(speed.id);
      }
    });
    return [...speeds.filter((speed) => !speed.faster).map(option), {
      value: "standard",
      title: "Standard",
      onSelect: () => {
        dialog.clear();
        local.model.speed.set(void 0);
      }
    }, ...speeds.filter((speed) => speed.faster).map(option)];
  });
  return createComponent2(DialogSelect, {
    get options() {
      return options();
    },
    title: "Select speed",
    get renderFilter() {
      return !newDesigns();
    },
    get current() {
      return local.model.speed.current() ?? "standard";
    },
    flat: true
  });
}

export { DialogSpeed };
