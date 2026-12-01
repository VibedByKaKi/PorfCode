import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { useDialog } from '../ui/dialog.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { createSignal, createMemo } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { datetime, truncate } from '../util/locale.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useTheme } from '../context/theme.mjs';
import { usePromptStash } from '../prompt/stash.mjs';

function getRelativeTime(timestamp) {
  const now = Date.now();
  const diff = now - timestamp;
  const seconds = Math.floor(diff / 1e3);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (seconds < 60) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return datetime(timestamp);
}
function getStashPreview(input, maxLength = 50) {
  const firstLine = input.split("\n")[0].trim();
  return truncate(firstLine, maxLength);
}
function DialogStash(props) {
  const dialog = useDialog();
  const stash = usePromptStash();
  const theme = useTheme().surface("dialog");
  const shortcuts = Keymap.useShortcuts();
  const [toDelete, setToDelete] = createSignal();
  const options = createMemo(() => {
    const entries = stash.list();
    return entries.map((entry, index) => {
      const isDeleting = toDelete() === index;
      const lineCount = (entry.prompt.text.match(/\n/g)?.length ?? 0) + 1;
      return {
        title: isDeleting ? `Press ${shortcuts.get("stash.delete")} again to confirm` : getStashPreview(entry.prompt.text),
        bg: isDeleting ? theme.background.action.destructive.focused : void 0,
        fg: isDeleting ? theme.text.action.destructive.focused : void 0,
        value: index,
        description: getRelativeTime(entry.timestamp),
        footer: lineCount > 1 ? `~${lineCount} lines` : void 0
      };
    }).toReversed();
  });
  return createComponent2(DialogSelect, {
    title: "Stash",
    get options() {
      return options();
    },
    onMove: () => {
      setToDelete(void 0);
    },
    onSelect: (option) => {
      const entries = stash.list();
      const entry = entries[option.value];
      if (entry) {
        stash.remove(option.value);
        props.onSelect(entry);
      }
      dialog.clear();
    },
    actions: [{
      command: "stash.delete",
      title: "delete",
      onTrigger: (option) => {
        if (toDelete() === option.value) {
          stash.remove(option.value);
          setToDelete(void 0);
          return;
        }
        setToDelete(option.value);
      }
    }]
  });
}

export { DialogStash };
