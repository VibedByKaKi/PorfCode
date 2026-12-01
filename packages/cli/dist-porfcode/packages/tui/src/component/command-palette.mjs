import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createMemo } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { Keymap, COMMAND_PALETTE_COMMAND } from '../context/keymap.mjs';
import '../context/theme.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import '../config/index.mjs';
import { settings, DialogConfig, settingID } from './dialog-config.mjs';

function isSuggestedPaletteCommand(command) {
  const suggested = command.suggested;
  if (typeof suggested === "boolean") return suggested;
  if (typeof suggested === "function") return suggested() === true;
  return false;
}
function CommandPaletteDialog() {
  const commands = Keymap.useCommands();
  const shortcuts = Keymap.useShortcuts();
  const options = createMemo(() => commands().flatMap((command) => {
    if (!command.id || !command.palette || command.id === COMMAND_PALETTE_COMMAND) return [];
    const footer = shortcuts.all(command.id);
    return {
      title: command.title ?? command.id,
      description: command.description,
      category: command.group,
      searchText: [command.id, command.description].filter(Boolean).join(" "),
      searchFooter: [command.group, footer].filter(Boolean).join(" · "),
      footer,
      value: command.id,
      suggested: isSuggestedPaletteCommand(command),
      onSelect: (dialog) => {
        dialog.clear();
        command.run();
      }
    };
  }));
  const settingOptions = settings.map((setting) => ({
    title: setting.title,
    category: setting.category,
    searchText: setting.keywords?.join(" "),
    searchFooter: `Settings · ${setting.category}`,
    value: `setting:${settingID(setting)}`,
    onSelect: (dialog) => {
      dialog.replace(() => createComponent2(DialogConfig, {
        get current() {
          return settingID(setting);
        }
      }));
    }
  }));
  let ref;
  const list = () => {
    if (ref?.filter) return [...options(), ...settingOptions];
    return [...options().filter((option) => option.suggested).map((option) => ({
      ...option,
      value: `suggested:${option.value}`,
      category: "Suggested"
    })), ...options()];
  };
  return createComponent2(DialogSelect, {
    ref: (value) => ref = value,
    title: "Commands",
    searchInTitle: true,
    titlePlaceholder: "Search commands",
    get options() {
      return list();
    },
    flat: true,
    filterThreshold: 0.7
  });
}

export { CommandPaletteDialog };
