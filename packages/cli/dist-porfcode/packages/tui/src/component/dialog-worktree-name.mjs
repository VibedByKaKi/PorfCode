import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { Slug } from '../../../core/src/util/slug.mjs';
import { useNewDesigns } from '../config/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import '../../../../node_modules/.bun/@opentui_keymap@0.9.12_d4fca1f84f8e9c2c/node_modules/@opentui/keymap/src/addons/index.mjs';
import '../config/keybind.mjs';
import '../context/theme.mjs';
import { DialogPrompt } from '../ui/dialog-prompt.mjs';

function DialogWorktreeName(props) {
  const newDesigns = useNewDesigns();
  return createComponent2(DialogPrompt, {
    title: "Name worktree",
    placeholder: "Worktree name",
    onConfirm: (value) => props.onConfirm(slugify(value) || Slug.create()),
    get actions() {
      return [{
        title: newDesigns() ? "generate name" : "generate one",
        command: "dialog.worktree.generate",
        commandTitle: "Generate worktree name",
        onTrigger: (prompt) => prompt.setValue(Slug.create())
      }];
    }
  });
}
DialogWorktreeName.show = (dialog) => new Promise((resolve) => {
  dialog.replace(() => createComponent2(DialogWorktreeName, {
    onConfirm: resolve
  }), () => resolve(null));
});
function slugify(input) {
  return input.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").replace(/-+$/, "");
}

export { DialogWorktreeName };
