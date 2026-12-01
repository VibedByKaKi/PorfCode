import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useLocal } from '../context/local.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { useDialog } from '../ui/dialog.mjs';

function DialogAgent() {
  const local = useLocal();
  const dialog = useDialog();
  const options = createMemo(() => local.agent.list().map((item) => {
    return {
      value: item.id,
      title: item.id,
      description: item.description
    };
  }));
  return createComponent2(DialogSelect, {
    title: "Select agent",
    searchInTitle: true,
    titlePlaceholder: "Search agents",
    get current() {
      return local.agent.current()?.id;
    },
    get options() {
      return options();
    },
    onSelect: (option) => {
      local.agent.set(option.value);
      dialog.clear();
    }
  });
}

export { DialogAgent };
