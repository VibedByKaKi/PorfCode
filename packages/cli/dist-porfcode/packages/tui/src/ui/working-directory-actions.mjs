import { useRenderer, createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { openPath } from '../../../util/src/open.mjs';
import { useClipboard } from '../context/clipboard.mjs';
import { useDialog } from './dialog.mjs';
import { DialogSelect } from './dialog-select.mjs';
import { useToast } from './toast.mjs';

function useWorkingDirectoryActions(input) {
  const clipboard = useClipboard();
  const dialog = useDialog();
  const renderer = useRenderer();
  const toast = useToast();
  const [hovered, setHovered] = createSignal(false);
  function openMenu() {
    if (renderer.getSelection()?.getSelectedText()) return;
    const directory = input.directory();
    if (!directory) return;
    dialog.replace(() => createComponent2(DialogSelect, {
      title: "Working directory",
      renderFilter: false,
      get options() {
        return [{
          title: "Copy path",
          value: "location.copy",
          description: directory,
          onSelect: (dialog2) => {
            void clipboard.write(directory).then(() => {
              dialog2.clear();
              toast.show({
                message: "Path copied to clipboard",
                variant: "info"
              });
            }, toast.error);
          }
        }, {
          title: "Open folder",
          value: "location.open",
          description: "in system file manager",
          onSelect: (dialog2) => {
            dialog2.clear();
            void openPath(directory).catch(toast.error);
          }
        }, ...input.onMove ? [{
          title: "Workspaces",
          value: "session.move",
          description: "to another working directory",
          onSelect: () => void input.onMove?.()
        }] : []];
      }
    }));
  }
  return {
    hovered,
    onMouseOver: () => setHovered(true),
    onMouseOut: () => setHovered(false),
    onMouseUp: openMenu
  };
}

export { useWorkingDirectoryActions };
