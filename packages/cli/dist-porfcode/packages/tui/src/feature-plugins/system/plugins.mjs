import { createComponent as createComponent2, createElement, insertNode, createTextNode, effect, setProp, insert } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { define } from '../../../../plugin/src/tui/plugin.mjs';
import { createSignal, createResource, onMount, onCleanup, createMemo, createEffect, Show } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import path__default from 'path';
import { DialogErrorDetails } from '../../component/dialog-error-details.mjs';
import { Spinner } from '../../component/spinner.mjs';
import { usePlugin } from '../../plugin/context.mjs';
import { DialogSelect } from '../../ui/dialog-select.mjs';
import { useDialog } from '../../ui/dialog.mjs';
import { errorMessage } from '../../util/error.mjs';

const id = "opencode.plugins";
function PluginsDialog(props) {
  const dialog = useDialog();
  const [locked, setLocked] = createSignal(false);
  const [checking, setChecking] = createSignal(false);
  const [focused, setFocused] = createSignal();
  const [detail, setDetail] = createSignal();
  const [showInternal, setShowInternal] = createSignal(false);
  const [pending, setPending] = createSignal([]);
  const [server, {
    refetch,
    mutate
  }] = createResource(() => props.context.location ?? props.context.data.location.default(), (location) => props.context.client.plugin.list({
    location
  }).then((result) => result.data));
  onMount(() => dialog.setSize("large"));
  onCleanup(props.context.data.on("plugin.updated", () => void refetch()));
  const updating = (entry) => pending().includes(entry.key) || entry.runtime === "server" && entry.plugin.source.type === "package" && entry.plugin.source.updating === true;
  const updatable = (entry) => entry !== void 0 && outdated(entry) && !updating(entry);
  const entries = createMemo(() => {
    const builtins = props.plugins.registered().filter((plugin) => plugin.id !== id && plugin.source === "builtin").map((plugin) => ({
      key: `tui:${plugin.id}`,
      runtime: "tui",
      internal: true,
      id: plugin.id,
      target: plugin.id,
      status: plugin.active ? "active" : "inactive"
    }));
    const external = props.plugins.list().filter((plugin) => plugin.status !== "unsupported").map((plugin) => ({
      key: `tui:${plugin.id ?? plugin.target}`,
      runtime: "tui",
      internal: false,
      id: plugin.id,
      target: plugin.target,
      status: plugin.status,
      error: plugin.status === "failed" ? plugin.error : void 0
    }));
    const serverEntries = (server() ?? []).filter((plugin) => plugin.features.server || plugin.state.status === "failed").map((plugin) => ({
      key: `server:${plugin.id ?? source(plugin, props.context)}`,
      runtime: "server",
      internal: plugin.source.type === "builtin",
      plugin
    }));
    return [...[...builtins, ...external].sort((a, b) => label(a, props.context).localeCompare(label(b, props.context))), ...serverEntries.sort((a, b) => label(a, props.context).localeCompare(label(b, props.context)))];
  });
  const visibleEntries = createMemo(() => entries().filter((entry) => showInternal() || !entry.internal || status(entry) === "failed"));
  createEffect(() => {
    if (visibleEntries().some((entry) => entry.key === focused())) return;
    const first = visibleEntries().find((entry) => entry.runtime === "tui") ?? visibleEntries()[0];
    setFocused(first?.key);
  });
  const options = createMemo(() => visibleEntries().map((entry) => ({
    title: label(entry, props.context),
    value: entry.key,
    category: entry.runtime === "tui" ? "TUI" : "Server",
    searchText: entry.runtime === "tui" ? entry.target : source(entry.plugin, props.context),
    footer: updating(entry) ? "updating" : footer(entry),
    footerColor: status(entry) === "failed" ? props.context.theme.text.feedback.error.base : outdated(entry) ? props.context.theme.text.feedback.info.base : props.context.theme.text.muted,
    gutter: updating(entry) ? (color) => createComponent2(Spinner, {
      color
    }) : status(entry) === "failed" ? () => (() => {
      var _el$ = createElement("text");
      insertNode(_el$, createTextNode(`x`));
      effect((_$p) => setProp(_el$, "fg", props.context.theme.text.feedback.error.base, _$p));
      return _el$;
    })() : void 0
  })));
  const focusedEntry = createMemo(() => entries().find((entry) => entry.key === focused()));
  const focusedTui = createMemo(() => {
    const entry = focusedEntry();
    if (entry?.runtime !== "tui" || !entry.id) return;
    return entry;
  });
  const toggleTitle = createMemo(() => {
    const entry = focusedTui();
    if (!entry) return "toggle";
    return props.plugins.registered().find((plugin) => plugin.id === entry.id)?.active ? "disable" : "enable";
  });
  const toggle = (entry) => {
    if (locked() || entry?.runtime !== "tui" || !entry.id) return;
    const current = props.plugins.registered().find((plugin) => plugin.id === entry.id);
    if (!current) return;
    setLocked(true);
    void (current.active ? props.plugins.deactivate(current.id) : props.plugins.activate(current.id)).then((ok) => {
      if (ok) return;
      props.context.ui.toast.show({
        variant: "error",
        message: `Failed to update plugin ${current.id}`
      });
    }).catch((cause) => {
      props.context.ui.toast.show({
        variant: "error",
        message: errorMessage(cause)
      });
    }).finally(() => setLocked(false));
  };
  const update = (entry) => {
    if (entry?.runtime !== "server" || entry.plugin.source.type !== "package" || !updatable(entry)) return;
    const location = props.context.location ?? props.context.data.location.default();
    setPending((keys) => [...keys, entry.key]);
    props.context.client.plugin.update({
      location,
      targets: [entry.plugin.source.target]
    }).then(() => refetch()).catch((cause) => {
      props.context.ui.toast.show({
        variant: "error",
        message: errorMessage(cause)
      });
    }).finally(() => setPending((keys) => keys.filter((key) => key !== entry.key)));
  };
  const check = () => {
    if (checking()) return;
    setChecking(true);
    props.context.client.plugin.check({
      location: props.context.location ?? props.context.data.location.default()
    }).then((result) => {
      mutate(result.data);
    }).catch((cause) => {
      props.context.ui.toast.show({
        variant: "error",
        message: errorMessage(cause)
      });
    }).finally(() => setChecking(false));
  };
  return (() => {
    var _el$3 = createElement("box");
    insert(_el$3, createComponent2(Show, {
      get when() {
        return detail();
      },
      get fallback() {
        return createComponent2(DialogSelect, {
          title: "Plugins",
          get options() {
            return options();
          },
          get locked() {
            return locked();
          },
          preserveSelection: true,
          bindings: [{
            bind: "ctrl+a",
            title: "Toggle internal plugins",
            group: "Plugins",
            run: () => {
              setShowInternal((value) => !value);
            }
          }],
          get footerHints() {
            return [...pluginError(focusedEntry()) && !focusedTui() ? [{
              title: "view error",
              label: "enter",
              group: "primary"
            }] : [], {
              title: `${showInternal() ? "hide" : "show"} internal`,
              label: "ctrl+a"
            }];
          },
          onMove: (option) => setFocused(option.value),
          onSelect: (option) => {
            const entry = entries().find((entry2) => entry2.key === option.value);
            if (entry?.runtime === "tui" && entry.id && props.plugins.registered().some((plugin) => plugin.id === entry.id)) return toggle(entry);
            if (pluginError(entry)) setDetail(entry);
          },
          get actions() {
            return [{
              title: checking() ? "checking for updates" : "check for updates",
              command: "dialog.plugins.check",
              selection: "none",
              hidden: !entries().some((entry) => entry.runtime === "server" && entry.plugin.source.type === "package"),
              disabled: checking(),
              onTrigger: check
            }, {
              title: "view error",
              command: "dialog.plugins.error",
              hidden: !pluginError(focusedTui()),
              onTrigger: (option) => {
                const entry = entries().find((entry2) => entry2.key === option.value);
                if (pluginError(entry)) setDetail(entry);
              }
            }, {
              title: toggleTitle(),
              command: "plugins.toggle",
              side: "right",
              hidden: !focusedTui(),
              onTrigger: (option) => toggle(entries().find((entry) => entry.key === option.value))
            }, {
              title: "update",
              command: "dialog.plugins.update",
              side: "right",
              hidden: !updatable(focusedEntry()),
              onTrigger: (option) => update(entries().find((entry) => entry.key === option.value))
            }];
          }
        });
      },
      children: (entry) => createComponent2(DialogErrorDetails, {
        get title() {
          return `${entry().runtime === "tui" ? "TUI" : "Server"} plugin error`;
        },
        get source() {
          return pluginSource(entry(), props.context);
        },
        get error() {
          return pluginError(entry()) ?? "Unknown plugin error";
        },
        get diagnosticRef() {
          return pluginErrorRef(entry());
        },
        get context() {
          return `Plugin: ${label(entry(), props.context)}
Status: failed
Runtime: ${entry().runtime}
Source: ${pluginSource(entry(), props.context)}`;
        },
        onBack: () => {
          setDetail();
          dialog.setSize("large");
        }
      })
    }));
    return _el$3;
  })();
}
function label(entry, context) {
  if (entry.runtime === "tui") return entry.id ?? entry.target;
  return entry.plugin.id ?? source(entry.plugin, context);
}
function pluginSource(entry, context) {
  if (entry.runtime === "tui") return entry.target;
  return source(entry.plugin, context);
}
function source(plugin, context) {
  if (plugin.source.type === "package") return plugin.source.target;
  if (plugin.source.type === "local") return context.ui.format.path(plugin.source.path);
  return plugin.source.type;
}
function isLocal(entry) {
  if (entry.runtime === "server") return entry.plugin.source.type === "local";
  const target = entry.target;
  return target.startsWith("file://") || target.startsWith("./") || target.startsWith("../") || path__default.isAbsolute(target);
}
function status(entry) {
  if (entry.runtime === "server") return entry.plugin.state.status;
  return entry.status;
}
function outdated(entry) {
  return entry.runtime === "server" && entry.plugin.source.type === "package" && entry.plugin.source.outdated === true;
}
function footer(entry) {
  const details = [...status(entry) === "active" ? [] : [status(entry)], ...isLocal(entry) ? ["local"] : [], ...entry.runtime === "server" && entry.plugin.source.type === "package" && entry.plugin.source.version ? [displayVersion(entry.plugin.source.version)] : [], ...outdated(entry) ? ["update available"] : []];
  return details.length ? details.join(", ") : void 0;
}
function displayVersion(version) {
  return /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(version) ? version.slice(0, 7) : version;
}
function pluginError(entry) {
  if (entry?.runtime === "server") return entry.plugin.state.status === "failed" ? entry.plugin.state.error : void 0;
  return entry?.error;
}
function pluginErrorRef(entry) {
  if (entry.runtime === "server" && entry.plugin.state.status === "failed") return entry.plugin.state.ref;
}
function Commands(props) {
  const plugins = usePlugin();
  props.context.keymap.layer(() => ({
    mode: "global",
    commands: [{
      id: "plugins.list",
      title: "Plugins",
      group: "System",
      slash: {
        name: "plugins"
      },
      palette: true,
      run() {
        props.context.ui.dialog.show(() => createComponent2(PluginsDialog, {
          get context() {
            return props.context;
          },
          plugins
        }));
      }
    }]
  }));
  return null;
}
const Plugins = define({
  id,
  setup(context) {
    context.ui.slot({
      append: "app",
      render: () => createComponent2(Commands, {
        context
      })
    });
  }
});

export { PluginsDialog, Plugins as default };
