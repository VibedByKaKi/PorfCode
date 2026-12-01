import { createComponent as createComponent2, createElement, insertNode, setProp, createTextNode, effect } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, createMemo } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useConfig, useNewDesigns } from '../config/index.mjs';
import { DIALOG_LIST_INSET } from '../ui/dialog.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { useTheme } from '../context/theme.mjs';
import { useToast } from '../ui/toast.mjs';

const experiments = [{
  id: "new-designs",
  title: "New designs",
  description: "Preview the new TUI designs",
  default: true
}, {
  id: "client-mcp",
  title: "TUI tools",
  description: "Let the agent open terminals in this TUI (requires server support)"
}, {
  id: "session-find",
  title: "Find in session",
  description: "Search the open session's messages with /find or <leader>f"
}];
function DialogExperiments() {
  const config = useConfig();
  const newDesigns = useNewDesigns();
  const theme = useTheme();
  const toast = useToast();
  const [selected, setSelected] = createSignal();
  const [saving, setSaving] = createSignal(false);
  const enabled = (experiment) => (config.data.experimental?.[experiment.id] ?? experiment.default ?? false) === true;
  const options = createMemo(() => experiments.map((experiment) => ({
    title: experiment.title,
    searchText: experiment.description,
    footer: enabled(experiment) ? "on" : "off",
    value: experiment
  })));
  async function change(experiment = selected()) {
    if (saving()) return;
    if (!experiment) return;
    const next = !enabled(experiment);
    setSaving(true);
    await config.update((draft) => {
      if (!draft.experimental || typeof draft.experimental !== "object") draft.experimental = {};
      draft.experimental[experiment.id] = next;
    }).catch(toast.error).finally(() => setSaving(false));
  }
  return createComponent2(DialogSelect, {
    title: "Experiments",
    get options() {
      return options();
    },
    get renderFilter() {
      return experiments.length > 0;
    },
    onMove: (option) => setSelected(option.value),
    onSelect: (option) => void change(option.value),
    get emptyView() {
      return (() => {
        var _el$ = createElement("box"), _el$2 = createElement("text");
        insertNode(_el$, _el$2);
        setProp(_el$, "paddingLeft", DIALOG_LIST_INSET);
        setProp(_el$, "paddingRight", DIALOG_LIST_INSET);
        insertNode(_el$2, createTextNode(`No experiments available`));
        effect((_$p) => setProp(_el$2, "fg", theme.text.muted, _$p));
        return _el$;
      })();
    },
    get footerHints() {
      return experiments.length > 0 && !newDesigns() ? [{
        title: "change",
        label: "←/→"
      }] : [];
    },
    get bindings() {
      return experiments.length > 0 ? [{
        bind: "left",
        title: "Previous value",
        group: "Experiments",
        run: () => void change()
      }, {
        bind: "right",
        title: "Next value",
        group: "Experiments",
        run: () => void change()
      }] : [];
    }
  });
}

export { DialogExperiments, experiments };
