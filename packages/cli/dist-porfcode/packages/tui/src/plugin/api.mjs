import { useRenderer, createComponent as createComponent2, memo as memo2, createElement, insert } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { PluginContextProvider } from '../../../plugin/src/tui/solid.mjs';
import { getOwner, ErrorBoundary, onMount, children, createMemo, untrack, createRoot, onCleanup, runWithOwner, createUniqueId } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { useClient } from '../context/client.mjs';
import { useData } from '../context/data.mjs';
import { Keymap } from '../context/keymap.mjs';
import { useRoute } from '../context/route.mjs';
import { useTuiPaths, useTuiApp } from '../context/runtime.mjs';
import { useLocation } from '../context/location.mjs';
import { useThemes } from '../context/theme.mjs';
import { DialogAlert } from '../ui/dialog-alert.mjs';
import { DialogConfirm } from '../ui/dialog-confirm.mjs';
import { DialogPrompt } from '../ui/dialog-prompt.mjs';
import { DialogSelect } from '../ui/dialog-select.mjs';
import { useDialog } from '../ui/dialog.mjs';
import { useToast } from '../ui/toast.mjs';
import { useAttention } from '../context/attention.mjs';
import { useStorage } from '../context/storage.mjs';
import { useSessionTabs } from '../context/session-tabs.mjs';
import { useOptionalPanel } from '../context/panel.mjs';
import { useLocal } from '../context/local.mjs';
import { errorMessage } from '../util/error.mjs';
import { abbreviateHome } from '../util/path-format.mjs';
import { infoStringToFiletype2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';

const placements = ["prepend", "append", "before", "after", "replace"];
function usePluginHost() {
  return {
    owner: getOwner(),
    renderer: useRenderer(),
    client: useClient(),
    data: useData(),
    route: useRoute(),
    keymap: Keymap.use(),
    shortcuts: Keymap.useShortcuts(),
    keymapState: Keymap.useState(),
    app: useTuiApp(),
    paths: useTuiPaths(),
    location: useLocation(),
    themes: useThemes(),
    dialog: useDialog(),
    toast: useToast(),
    attention: useAttention(),
    storage: useStorage(),
    sessionTabs: useSessionTabs(),
    panel: useOptionalPanel(),
    local: useLocal()
  };
}
function createPluginContext(input) {
  const host = input.host;
  input.owned.push(async () => host.panel?.release(input.id));
  let context;
  let claims = 0;
  const provide = (render) => createComponent2(PluginContextProvider, {
    value: context,
    get children() {
      return render();
    }
  });
  const dialogApi = createDialogApi(host.dialog, (render) => createComponent2(PluginBoundary, {
    get id() {
      return input.id;
    },
    where: "dialog",
    onCrash: () => host.dialog.clear(),
    get children() {
      return provide(render);
    }
  }));
  const toastApi = {
    show(options) {
      const toast = {
        title: options.title,
        message: options.message,
        variant: options.variant ?? "info",
        duration: options.duration
      };
      const sessionID = options.sessionID;
      if (sessionID === void 0) {
        host.toast.show(toast);
        return;
      }
      const route = host.route.data;
      if (route.type === "session" && host.data.session.root(route.sessionID) === host.data.session.root(sessionID)) {
        host.toast.show(toast);
        return;
      }
      host.toast.show({
        ...toast,
        title: toast.title ?? host.data.session.get(sessionID)?.title,
        action: {
          label: "Open",
          run: () => host.route.navigate({
            type: "session",
            sessionID
          })
        }
      });
    }
  };
  const registration = (kind, name) => {
    let registered = true;
    const unregister = () => {
      if (!registered) return;
      registered = false;
      if (!input.registry.active()) return;
      input.registry.remove(kind, name);
    };
    input.owned.push(async () => unregister());
    return unregister;
  };
  let cleanups = /* @__PURE__ */ new Set();
  input.owned.push(async () => {
    const active = cleanups;
    cleanups = void 0;
    active?.forEach((dispose) => dispose());
  });
  context = {
    options: input.options ?? {},
    get location() {
      return host.location.current;
    },
    app: {
      version: host.app.version,
      channel: host.app.channel
    },
    renderer: host.renderer,
    client: host.client.api,
    data: host.data,
    attention: host.attention,
    get theme() {
      return host.themes.current;
    },
    get themeMode() {
      return host.themes.mode();
    },
    markdown: {
      registerCodeBlockRenderer(language, render) {
        const name = infoStringToFiletype2(language);
        if (!name) throw new Error("Markdown code-block language is required");
        if (input.registry.has("markdown", name)) {
          throw new Error(`Markdown code-block renderer already registered: ${name}`);
        }
        input.registry.set("markdown", name, render);
        return registration("markdown", name);
      }
    },
    keymap: {
      layer(factory) {
        const active = cleanups;
        if (!active) return;
        Keymap.validateCommands(untrack(factory).commands);
        const caller = getOwner();
        createRoot((dispose) => {
          active.add(dispose);
          onCleanup(() => active.delete(dispose));
          if (caller) runWithOwner(caller, () => onCleanup(dispose));
          Keymap.createLayer(factory);
        }, caller ?? host.owner);
      },
      dispatch: host.keymap.dispatch,
      shortcuts: host.shortcuts.list,
      commands: host.keymapState.commands,
      pending: host.keymapState.pending,
      active: host.keymapState.active,
      mode: host.keymap.mode
    },
    storage: {
      store: (key, options) => host.storage.store(`plugin.${input.id}.${key}`, options),
      memory: (key, options) => host.storage.memory(`plugin.${input.id}.${key}`, options)
    },
    ui: {
      dialog: dialogApi,
      toast: toastApi,
      format: {
        path: (value) => abbreviateHome(value, host.paths.home)
      },
      router: {
        register(page) {
          if (input.registry.has("routes", page.name)) throw new Error(`Route already registered: ${page.name}`);
          input.registry.set("routes", page.name, {
            ...page,
            render: (data) => provide(() => page.render(data))
          });
          return registration("routes", page.name);
        },
        navigate(destination) {
          if (destination.type === "plugin") {
            host.route.navigate({
              ...destination,
              id: "id" in destination ? destination.id : input.id
            });
            return;
          }
          host.route.navigate(destination);
        },
        current() {
          return host.route.data;
        }
      },
      panel: {
        open(name, options) {
          if (!host.panel || !input.registry.active()) return false;
          const route = host.route.data;
          if (route.type !== "session") return false;
          host.panel.open({
            plugin: input.id,
            name,
            sessionID: route.sessionID
          }, options?.presentation);
          return true;
        },
        close: () => host.panel?.release(input.id),
        current() {
          const current = host.panel?.current();
          if (current?.plugin !== input.id) return;
          return {
            name: current.name,
            sessionID: current.sessionID
          };
        }
      },
      tabs: {
        enabled: host.sessionTabs.enabled,
        list: () => host.sessionTabs.tabs().map((tab) => {
          const status = host.sessionTabs.status(tab.sessionID);
          return {
            ...tab,
            active: host.sessionTabs.current() === tab.sessionID,
            ...status,
            attention: Boolean(status.attention)
          };
        }),
        open(sessionID) {
          if (!host.sessionTabs.enabled()) return false;
          host.sessionTabs.open(sessionID);
          return true;
        },
        focus(sessionID) {
          if (!host.sessionTabs.enabled()) return false;
          host.sessionTabs.select(sessionID);
          return true;
        },
        move(sessionID, index) {
          if (!host.sessionTabs.enabled()) return false;
          const target = host.data.session.root(sessionID);
          if (!host.sessionTabs.tabs().some((tab) => tab.sessionID === target)) return false;
          host.sessionTabs.move(target, index);
          return true;
        },
        close(sessionID) {
          if (!host.sessionTabs.enabled()) return false;
          const target = sessionID ?? host.sessionTabs.current();
          if (!target || !host.sessionTabs.tabs().some((tab) => tab.sessionID === target)) return false;
          host.sessionTabs.close(target);
          return true;
        }
      },
      model: {
        current() {
          const selection = host.local.model.selection();
          if (!selection) return;
          return {
            providerID: selection.providerID,
            modelID: selection.modelID,
            variant: selection.variant
          };
        },
        variant: {
          list: () => host.local.model.variant.list(),
          set(variant) {
            if (!host.local.model.selection()) return false;
            if (variant !== void 0 && !host.local.model.variant.list().includes(variant)) return false;
            host.local.model.variant.set(variant);
            return true;
          }
        }
      },
      slot(value) {
        const key = `slot#${claims++}`;
        const kinds = placements.filter((item) => value[item] !== void 0);
        if (kinds.length !== 1) throw new Error("Slot claim requires exactly one placement key");
        const kind = kinds[0];
        input.registry.set("slots", key, {
          placement: {
            kind,
            target: value[kind]
          },
          // The registration map erases the path-specific input type.
          render: (slotInput) => provide(() => value.render(slotInput))
        });
        return registration("slots", key);
      }
    }
  };
  return context;
}
function settle(resolve) {
  let settled = false;
  return (value) => {
    if (settled) return;
    settled = true;
    resolve(value);
  };
}
function createDialogApi(dialog, provide) {
  const api = {
    show(render, onClose) {
      dialog.replace(() => provide(render), onClose);
    },
    set(options) {
      dialog.setSize(options.size ?? "medium");
      dialog.setCentered(options.centered ?? false);
    },
    clear() {
      dialog.clear();
    },
    alert(options) {
      return new Promise((resolve) => {
        const done = settle(resolve);
        api.show(() => createComponent2(DialogAlert, {
          get title() {
            return options.title;
          },
          get message() {
            return options.message;
          },
          onConfirm: done
        }), done);
      });
    },
    confirm(options) {
      return new Promise((resolve) => {
        const done = settle(resolve);
        api.show(() => createComponent2(DialogConfirm, {
          get title() {
            return options.title;
          },
          get message() {
            return options.message;
          },
          get label() {
            return options.label;
          },
          onConfirm: () => done(true),
          onCancel: () => done(false)
        }), () => done(void 0));
      });
    },
    prompt(options) {
      return new Promise((resolve) => {
        const done = settle(resolve);
        api.show(() => createComponent2(DialogPrompt, {
          get title() {
            return options.title;
          },
          get description() {
            return options.description ? () => (() => {
              var _el$ = createElement("text");
              insert(_el$, () => options.description);
              return _el$;
            })() : void 0;
          },
          get placeholder() {
            return options.placeholder;
          },
          get value() {
            return options.value;
          },
          onConfirm: (value) => {
            done(value);
            api.clear();
          }
        }), () => done(void 0));
      });
    },
    select(options) {
      return new Promise((resolve) => {
        const done = settle(resolve);
        const search = options.search;
        const id = createUniqueId();
        api.show(() => createComponent2(DialogSelect, {
          get title() {
            return options.title;
          },
          get placeholder() {
            return options.placeholder;
          },
          get options() {
            return options.options.map((option) => ({
              ...option
            }));
          },
          get current() {
            return options.current;
          },
          search: search && ((query) => search(query, options.options.filter((option) => !option.disabled))),
          get actions() {
            return options.actions?.map((action, index) => {
              const base = {
                command: `plugin.dialog.select.${id}.${index}`,
                title: action.title,
                side: action.side,
                bind: action.bind
              };
              if (action.selection === "none") return {
                ...base,
                selection: action.selection,
                onTrigger: action.onTrigger
              };
              return {
                ...base,
                onTrigger: (option) => action.onTrigger(option.value)
              };
            });
          },
          onSelect: (option) => {
            done(option.value);
            api.clear();
          }
        }), () => done(void 0));
      });
    }
  };
  return api;
}
function PluginBoundary(props) {
  const toast = useToast();
  return createComponent2(ErrorBoundary, {
    fallback: (error) => {
      onMount(() => {
        toast.show({
          variant: "error",
          title: "Plugin",
          message: `${props.id} crashed in ${props.where}: ${errorMessage(error)}`
        });
        props.onCrash?.();
      });
      return null;
    },
    get children() {
      return createComponent2(PluginOutput, {
        get children() {
          return props.children;
        }
      });
    }
  });
}
function PluginOutput(props) {
  const output = children(() => props.children);
  const nodes = createMemo(() => {
    const resolved = output.toArray();
    if (resolved.some((node) => typeof node === "string" || typeof node === "number")) throw new Error("rendered bare text; wrap it in <text>");
    return resolved;
  });
  return memo2(nodes);
}

export { PluginBoundary, createDialogApi, createPluginContext, usePluginHost };
