import { createComponent as createComponent2 } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, createMemo, createEffect, onCleanup, onMount, createContext, useContext, on, batch } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import path__default from 'path';
import { stat } from 'fs/promises';
import { fileURLToPath } from 'url';
import { resolve, load } from '../../../plugin/src/host.mjs';
import { resolveSlots } from './structure.mjs';
import { createStore, produce, reconcile, unwrap } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/store/dist/store.mjs';
import { a as k } from '../../../../node_modules/.bun/remeda@2.26.0/node_modules/remeda/dist/chunk-HGKLN5KY.mjs';
import { useConfig } from '../config/index.mjs';
import { useTuiLifecycle } from '../context/runtime.mjs';
import { useClient } from '../context/client.mjs';
import { useData } from '../context/data.mjs';
import { errorMessage } from '../util/error.mjs';
import { usePluginHost, createPluginContext } from './api.mjs';
import { createSourceWatcher } from './watch.mjs';
import { mergePluginTargets, discoverPluginTargets } from './discovery.mjs';
import { localSource, createPluginSources } from '../../../plugin/src/source.mjs';
import { isMissingPath } from '../util/config-directories.mjs';
import { createMarkdownRenderer } from './markdown.mjs';
import { useLog } from '../context/log.mjs';

const PluginContext = createContext();
function PluginProvider(props) {
  const host = usePluginHost();
  const log = useLog({
    component: "plugin"
  });
  const config = useConfig();
  const lifecycle = useTuiLifecycle();
  const client = useClient();
  const data = useData();
  const [serverPlugins, setServerPlugins] = createSignal([]);
  const serverTuiPlugins = createMemo(() => serverPlugins().filter((plugin) => plugin.state.status === "active" && plugin.features.tui === true && (plugin.source.type === "package" || plugin.source.type === "local")));
  const directory = config.path ? path__default.dirname(config.path) : process.cwd();
  const [store, setStore] = createStore({
    ready: false,
    states: [],
    registrations: {}
  });
  const setupFailures = /* @__PURE__ */ new Map();
  let operationID = 0;
  const trace = (stage, tags, task) => {
    const id = ++operationID;
    const started = Date.now();
    log.debug("plugin operation started", {
      id,
      stage,
      ...tags
    });
    const stalled = setTimeout(() => log.warn("plugin operation stalled", {
      id,
      stage,
      elapsedMs: Date.now() - started,
      ...tags
    }), 5e3);
    return task().then((value) => {
      log.debug("plugin operation completed", {
        id,
        stage,
        durationMs: Date.now() - started,
        ...tags
      });
      return value;
    }, (error) => {
      log.warn("plugin operation failed", {
        id,
        stage,
        durationMs: Date.now() - started,
        error: errorMessage(error),
        ...tags
      });
      throw error;
    }).finally(() => clearTimeout(stalled));
  };
  const markdown = createMarkdownRenderer(() => Object.values(store.registrations).flatMap((registration) => registration.active ? [registration.markdown] : []));
  const clearContributions = (id) => {
    setStore("registrations", id, "routes", reconcile({}));
    setStore("registrations", id, "slots", reconcile({}));
    setStore("registrations", id, "markdown", reconcile({}));
  };
  const activate = async (id) => {
    const item = store.registrations[id];
    if (!item) return false;
    await deactivate(id);
    batch(() => {
      clearContributions(id);
      setStore("registrations", id, "cleanups", []);
    });
    const owned = [];
    const context = createPluginContext({
      host,
      id,
      options: item.options,
      owned,
      registry: {
        has: (kind, name) => Boolean(store.registrations[id]?.[kind][name]),
        set: (kind, name, value) => setStore("registrations", id, kind, name, () => value),
        remove: (kind, name) => setStore("registrations", produce((registrations) => {
          if (!registrations[id]) return;
          delete registrations[id][kind][name];
        })),
        active: () => Boolean(store.registrations[id]?.active)
      }
    });
    const cleanup = await trace("setup", {
      plugin: id,
      target: item.target
    }, () => setup(item.plugin, context, owned)).catch((error) => {
      clearContributions(id);
      if (item.target) setupFailures.set(item.target, {
        version: item.version,
        options: snapshotOptions(item.options),
        error: errorMessage(error)
      });
      throw error;
    });
    if (cleanup) owned.push(async () => cleanup());
    if (item.target && sameGeneration(setupFailures.get(item.target), item)) setupFailures.delete(item.target);
    batch(() => {
      setStore("registrations", id, "cleanups", owned);
      setStore("registrations", id, "active", true);
      setStore("states", (items) => items.map((state) => "id" in state && state.id === id ? {
        target: state.target,
        id,
        status: "active"
      } : state));
    });
    return true;
  };
  const deactivate = async (id) => {
    const item = store.registrations[id];
    if (!item?.active) return false;
    const cleanups = [...item.cleanups];
    batch(() => {
      setStore("registrations", id, "active", false);
      setStore("registrations", id, "cleanups", []);
    });
    await trace("cleanup", {
      plugin: id,
      target: item.target,
      cleanups: cleanups.length
    }, () => disposeAll(cleanups)).finally(() => batch(() => {
      if (store.registrations[id]) {
        clearContributions(id);
      }
      setStore("states", (items) => items.map((state) => "id" in state && state.id === id ? {
        target: state.target,
        id,
        status: "inactive"
      } : state));
    }));
    return true;
  };
  const deactivateNoisily = (id) => deactivate(id).catch((error) => host.toast.show({
    variant: "error",
    title: "Plugin",
    message: `${id}: cleanup failed: ${errorMessage(error)}`
  }));
  let loading = Promise.resolve();
  const enqueue = (task) => {
    const result = loading.catch(() => void 0).then(task);
    loading = result.then(() => void 0, () => void 0);
    return result;
  };
  let pending;
  const watcher = createSourceWatcher(() => {
    clearTimeout(pending);
    pending = setTimeout(() => {
      void enqueue(reconcile$1).catch(() => void 0);
    }, 100);
  });
  const stopWatching = () => {
    clearTimeout(pending);
    watcher.dispose();
  };
  const sources = createPluginSources(watcher.wait);
  onCleanup(stopWatching);
  const npmFailures = /* @__PURE__ */ new Map();
  let reconciliationID = 0;
  const reconcile$1 = async () => {
    const id = ++reconciliationID;
    const started = Date.now();
    log.info("plugin reconciliation started", {
      id
    });
    await trace("watch", {
      reconciliation: id,
      directories: props.directories
    }, () => Promise.all(props.directories.map(watcher.wait)).then(() => void 0));
    const entries = mergePluginTargets([...(await trace("discover", {
      reconciliation: id,
      directories: props.directories
    }, () => discoverPluginTargets(props.directories))).map((entry) => ({
      entry,
      install: true,
      optional: true
    })), ...serverTuiPlugins().map((plugin) => ({
      entry: plugin.source.type === "package" ? plugin.source.target : plugin.source.path,
      install: false,
      optional: true
    })), ...(config.data.plugins ?? []).map((entry) => ({
      entry,
      install: true,
      optional: false
    }))], directory);
    const {
      builtins
    } = await import('./builtins.mjs');
    const desired = /* @__PURE__ */ new Map();
    for (const plugin of builtins) desired.set(plugin.id, {
      plugin,
      source: "builtin",
      version: "builtin",
      enabled: true
    });
    const failures = [];
    for (const source of entries) {
      const entry = source.entry;
      const target = typeof entry === "string" ? entry : entry.package;
      if (target.startsWith("-")) {
        for (const item of desired.values()) if (matches(target.slice(1), item.plugin.id)) item.enabled = false;
        continue;
      }
      const selected = [...desired.values()].filter((item) => matches(target, item.plugin.id));
      if (selected.length || target === "*" || target.endsWith(".*") || target.startsWith("opencode.")) {
        for (const item of selected) item.enabled = true;
        continue;
      }
      const options = typeof entry === "string" ? void 0 : entry.options;
      const local = localSource(target, directory);
      if (local && await stat(local).then((info) => info.isFile(), (error) => isMissingPath(error) ? false : Promise.reject(error))) continue;
      if (local) await watcher.add(fileURLToPath(local));
      const previous = Object.values(store.registrations).find((registration) => registration.target === target);
      const memo = local ? void 0 : npmFailures.get(target);
      const resolved2 = memo ? {
        status: "failed",
        error: memo
      } : await resolvePlugin(target, local, options, previous, props.packages, source.install, sources.read, trace, id).catch((error) => ({
        status: "failed",
        error: errorMessage(error)
      }));
      if (resolved2.status === "unsupported") {
        if (source.optional) continue;
        failures.push({
          target,
          status: "unsupported"
        });
        continue;
      }
      if (resolved2.status === "failed") {
        if (!local && !previous) npmFailures.set(target, resolved2.error);
        failures.push({
          target,
          id: previous?.plugin.id,
          status: "failed",
          error: previous?.active ? `${resolved2.error} (previous version still active)` : resolved2.error
        });
        if (previous) desired.set(previous.plugin.id, toDesired(previous));
        continue;
      }
      const setupFailure = setupFailures.get(target);
      if (setupFailure && sameGeneration(setupFailure, {
        version: resolved2.version,
        options
      }) && previous) {
        failures.push({
          target,
          id: previous.plugin.id,
          status: "failed",
          error: previous.active ? `${setupFailure.error} (previous version still active)` : setupFailure.error
        });
        desired.set(previous.plugin.id, toDesired(previous));
        continue;
      }
      setupFailures.delete(target);
      desired.set(resolved2.plugin.id, {
        plugin: resolved2.plugin,
        source: "external",
        target,
        version: resolved2.version,
        options,
        enabled: true
      });
    }
    const currentIds = Object.keys(store.registrations);
    const desiredIds = [...desired.keys()];
    const structural = currentIds.length !== desiredIds.length || currentIds.some((id2, index) => desiredIds[index] !== id2);
    if (structural) {
      await Promise.all(Object.entries(store.registrations).filter(([, registration]) => registration.active).map(([id2]) => deactivateNoisily(id2)));
      setStore("registrations", reconcile({}));
    }
    const changed = structural ? desiredIds : desiredIds.filter((id2) => {
      const registration = store.registrations[id2];
      const item = desired.get(id2);
      return !sameGeneration(registration, item) || registration.active !== item.enabled;
    });
    const errors = /* @__PURE__ */ new Map();
    for (const id2 of changed) {
      const item = desired.get(id2);
      const registration = store.registrations[id2];
      const replaced = !registration || !sameGeneration(registration, item);
      const fallback = replaced && registration ? toDesired(registration) : void 0;
      if (replaced) {
        if (registration) await deactivateNoisily(id2);
        setStore("registrations", id2, toRegistration(item));
      }
      if (!item.enabled) {
        await deactivateNoisily(id2);
        continue;
      }
      const error = await activate(id2).then(() => void 0, errorMessage);
      if (!error) continue;
      errors.set(id2, error);
      if (!fallback) continue;
      setStore("registrations", id2, toRegistration(fallback));
      if (!fallback.enabled) continue;
      const restored = await activate(id2).then(() => true, () => false);
      if (restored) errors.set(id2, `${error} (previous version still active)`);
    }
    const failedTargets = new Set(failures.map((failure) => failure.target));
    const states = [...[...desired.values()].flatMap((item) => {
      if (item.target === void 0) return [];
      if (failedTargets.has(item.target)) return [];
      const error = errors.get(item.plugin.id);
      if (error) return [{
        target: item.target,
        id: item.plugin.id,
        status: "failed",
        error
      }];
      const status = store.registrations[item.plugin.id]?.active ? "active" : "inactive";
      return [{
        target: item.target,
        id: item.plugin.id,
        status
      }];
    }), ...failures];
    for (const state of states) if (state.status === "failed" && !store.states.some((prev) => prev.status === "failed" && prev.target === state.target && prev.error === state.error)) host.toast.show({
      variant: "error",
      title: `Plugin failed: ${state.target}`,
      message: "Run /plugins to view details.",
      action: {
        label: "Open plugins",
        run: () => host.keymap.dispatch("plugins.list")
      }
    });
    setStore("states", reconcile(states));
    log.info("plugin reconciliation completed", {
      id,
      durationMs: Date.now() - started,
      plugins: desired.size
    });
  };
  const slotItems = /* @__PURE__ */ new WeakMap();
  const [mounted, setMounted] = createStore({});
  const registerSlot = (slotPath) => {
    setMounted(slotPath, (count) => (count ?? 0) + 1);
    return () => setMounted(produce((counts) => {
      const count = counts[slotPath];
      if (count && count > 1) counts[slotPath] = count - 1;
      else delete counts[slotPath];
    }));
  };
  const claims = createMemo(() => Object.entries(store.registrations).flatMap(([id, registration]) => Object.entries(registration.active ? registration.slots : {}).map(([key, slot]) => {
    const cached = slotItems.get(slot.render);
    if (cached) return cached;
    const item = {
      key: `${id}/${key}`,
      plugin: id,
      placement: unwrap(slot.placement),
      render: slot.render
    };
    slotItems.set(slot.render, item);
    return item;
  })));
  const resolved = createMemo(() => resolveSlots({
    paths: new Set(Object.keys(mounted)),
    claims: claims()
  }));
  createEffect(on(() => JSON.stringify([serverTuiPlugins(), config.data.plugins ?? []]), () => {
    npmFailures.clear();
    void enqueue(reconcile$1).then(() => setStore("ready", true), () => setStore("ready", true));
  }));
  const syncServerPlugins = () => client.api.plugin.list({
    location: data.location.default()
  }).then((response) => {
    const failed = response.data.filter((plugin) => plugin.state.status === "failed" && !serverPlugins().some((previous) => serverPluginName(previous) === serverPluginName(plugin) && k(previous.state, plugin.state)));
    setServerPlugins(response.data);
    const first = failed[0];
    if (!first) return;
    host.toast.show({
      variant: "error",
      title: failed.length === 1 ? `Plugin failed: ${serverPluginName(first)}` : `${failed.length} plugins failed`,
      message: (failed.length > 1 ? `${failed.map(serverPluginName).join(", ")}
` : "") + "Run /plugins to view details.",
      action: {
        label: "Open plugins",
        run: () => host.keymap.dispatch("plugins.list")
      }
    });
  }).catch(() => void 0);
  createEffect(on(() => JSON.stringify(data.location.default()), () => void syncServerPlugins()));
  onCleanup(client.event.on("plugin.updated", syncServerPlugins));
  onCleanup(client.event.on("server.connected", syncServerPlugins));
  onMount(() => {
    let disposing;
    const dispose = () => {
      if (disposing) return disposing;
      stopWatching();
      disposing = loading.catch(() => void 0).then(() => Promise.all(Object.entries(store.registrations).filter(([, registration]) => registration.active).map(([id]) => deactivate(id).catch(() => void 0)))).then(() => setStore("registrations", reconcile({}))).finally(sources.dispose);
      return disposing;
    };
    const unregister = lifecycle.add(dispose);
    onCleanup(() => {
      unregister();
      void dispose();
    });
  });
  return createComponent2(PluginContext.Provider, {
    value: {
      ready: () => store.ready,
      list: () => store.states,
      server: serverPlugins,
      registered: () => Object.entries(store.registrations).map(([id, plugin]) => ({
        id,
        source: plugin.source,
        active: plugin.active
      })),
      route: (id, name) => store.registrations[id]?.routes[name]?.render,
      slots: {
        register: registerSlot,
        resolved
      },
      markdown,
      // Manual dialog toggles join the same chain as reconciles so a
      // toggle mid-reload cannot mix registrations across generations.
      activate: (id) => enqueue(() => activate(id)),
      deactivate: (id) => enqueue(() => deactivate(id))
    },
    get children() {
      return props.children;
    }
  });
}
function serverPluginName(plugin) {
  return plugin.id ?? (plugin.source.type === "package" ? plugin.source.target : plugin.source.type === "local" ? plugin.source.path : plugin.source.type);
}
async function disposeAll(cleanups) {
  const failures = [];
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup().catch((error) => failures.push(error));
  if (failures.length) throw failures[0];
}
async function setup(plugin, context, owned) {
  try {
    return await plugin.setup(context);
  } catch (error) {
    await disposeAll(owned).catch(() => void 0);
    throw error;
  }
}
function matches(selector, id) {
  return selector === "*" || selector === id || selector.endsWith(".*") && id.startsWith(selector.slice(0, -1));
}
async function resolvePlugin(spec, local, options, previous, packages, install, readSource, trace, reconciliation) {
  if (!local && previous && sameOptions(previous.options, options)) return {
    status: "unchanged",
    plugin: previous.plugin,
    version: previous.version
  };
  const target = local ? {
    directory: fileURLToPath(local)
  } : await trace("prepare", {
    reconciliation,
    target: spec,
    install
  }, () => packages.prepare(spec, install));
  const entrypoint = resolve(target).tui;
  if (!entrypoint) return {
    status: "unsupported"
  };
  let source = local ? await trace("read", {
    reconciliation,
    target: spec,
    entrypoint
  }, () => readSource(entrypoint)) : {
    version: entrypoint,
    module: await trace("load", {
      reconciliation,
      target: spec,
      entrypoint
    }, () => load(entrypoint))
  };
  while (true) {
    const version = source.version;
    if (previous && previous.version === version && sameOptions(previous.options, options)) return {
      status: "unchanged",
      plugin: previous.plugin,
      version
    };
    const mod = source.module;
    if (local) {
      const observed = await readSource(entrypoint);
      if (version !== observed.version) {
        source = observed;
        continue;
      }
    }
    if (typeof mod !== "object" || mod === null || !("default" in mod) || !isPlugin(mod.default)) throw new Error(`Invalid V2 TUI plugin module: ${spec}`);
    return {
      status: "loaded",
      plugin: mod.default,
      version
    };
  }
}
function toRegistration(item) {
  return {
    plugin: item.plugin,
    source: item.source,
    target: item.target,
    version: item.version,
    options: snapshotOptions(item.options),
    active: false,
    routes: {},
    slots: {},
    markdown: {},
    cleanups: []
  };
}
function toDesired(item) {
  return {
    plugin: item.plugin,
    source: item.source,
    target: item.target,
    version: item.version,
    options: item.options,
    enabled: item.active
  };
}
function sameOptions(a, b) {
  return k(a ?? null, b ?? null);
}
function sameGeneration(a, b) {
  return a?.version === b.version && sameOptions(a.options, b.options);
}
function snapshotOptions(options) {
  return options ? structuredClone(unwrap(options)) : void 0;
}
function isPlugin(value) {
  return typeof value === "object" && value !== null && "id" in value && typeof value.id === "string" && value.id.length > 0 && "setup" in value && typeof value.setup === "function";
}
function usePlugin() {
  const value = useContext(PluginContext);
  if (!value) throw new Error("PluginProvider is missing");
  return value;
}

export { PluginProvider, usePlugin };
