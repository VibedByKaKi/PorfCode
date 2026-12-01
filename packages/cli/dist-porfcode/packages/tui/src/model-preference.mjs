import { writeJsonAtomic, readJson } from './util/persistence.mjs';
import { isRecord } from './util/record.mjs';
import { safeWatch } from './util/watch.mjs';
import { Flock } from '../../util/src/flock.mjs';
import path__default from 'node:path';

function models(value) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!isRecord(item)) return [];
    if (typeof item.providerID !== "string" || item.providerID.length === 0) return [];
    if (typeof item.modelID !== "string" || item.modelID.length === 0) return [];
    return [{ providerID: item.providerID, modelID: item.modelID }];
  });
}
function variants(value) {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).flatMap(([key, item]) => {
      if (key.length === 0 || typeof item !== "string" || item.length === 0) return [];
      return [[key, item]];
    })
  );
}
function normalizeModelVariant(value) {
  return value === "default" ? void 0 : value;
}
function modelPreferenceKey(model) {
  return `${model.providerID}/${model.modelID}`;
}
function recentModels(model, recent) {
  const seen = /* @__PURE__ */ new Set();
  return [model, ...recent].filter((item) => {
    const key = modelPreferenceKey(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 10).map((item) => ({ providerID: item.providerID, modelID: item.modelID }));
}
function favoriteModels(model, favorite, enabled, same = (item) => modelPreferenceKey(item) === modelPreferenceKey(model)) {
  const current = favorite.filter((item) => !same(item));
  return enabled ? [model, ...current] : current;
}
function cycleModelSpeed(current, speeds) {
  const order = [
    ...speeds.filter((speed) => !speed.faster).map((speed) => speed.id),
    void 0,
    ...speeds.filter((speed) => speed.faster).map((speed) => speed.id)
  ];
  return order[(order.indexOf(current) + 1) % order.length];
}
function cycleModelVariant(current, variants2) {
  const named = variants2.filter((variant) => variant !== "default");
  if (named.length === 0) return void 0;
  const value = normalizeModelVariant(current);
  if (value === void 0) return named[0];
  const index = named.indexOf(value);
  if (index === -1 || index === named.length - 1) return void 0;
  return named[index + 1];
}
function decodeModelPreference(value) {
  const root = isRecord(value) ? value : {};
  return {
    ...root,
    recent: models(root.recent),
    favorite: models(root.favorite),
    variant: variants(root.variant),
    speed: variants(root.speed)
  };
}
function preference(value) {
  return {
    recent: value.recent,
    favorite: value.favorite,
    variant: value.variant,
    speed: value.speed
  };
}
function patch(value) {
  return {
    ...value.recent === void 0 ? {} : { recent: models(value.recent) },
    ...value.favorite === void 0 ? {} : { favorite: models(value.favorite) },
    ...value.variant === void 0 ? {} : { variant: variants(value.variant) },
    ...value.speed === void 0 ? {} : { speed: variants(value.speed) }
  };
}
function createModelPreferenceRepository(filePath) {
  let pending = Promise.resolve();
  let revision = 0;
  let watcher;
  let reload;
  const listeners = /* @__PURE__ */ new Set();
  const read = () => readJson(filePath).then(decodeModelPreference).catch(() => decodeModelPreference(void 0));
  function update(change) {
    const result = pending.then(
      () => Flock.withLock(
        filePath,
        async () => {
          const current = await read();
          await writeJsonAtomic(filePath, { ...current, ...patch(change(preference(current))) });
        },
        { dir: path__default.join(path__default.dirname(filePath), "locks") }
      )
    );
    pending = result.then(
      () => void 0,
      () => void 0
    );
    return result;
  }
  function load() {
    return pending.then(read).then(preference);
  }
  async function refresh() {
    const current = ++revision;
    const value = await load();
    if (current !== revision) return;
    listeners.forEach((listener) => listener(value));
  }
  return {
    load,
    addRecent(model) {
      return update((current) => ({ recent: recentModels(model, current.recent) }));
    },
    setFavorite(model, enabled, same) {
      return update((current) => ({ favorite: favoriteModels(model, current.favorite, enabled, same) }));
    },
    subscribe(listener) {
      listeners.add(listener);
      void refresh();
      if (!watcher) {
        watcher = safeWatch(path__default.dirname(filePath), (_event, filename) => {
          const changed = filename?.toString();
          const name = path__default.basename(filePath);
          if (changed !== void 0 && changed !== name && !changed.startsWith(name + ".")) return;
          clearTimeout(reload);
          reload = setTimeout(() => void refresh(), 50);
        });
        watcher?.on("error", () => {
          watcher = void 0;
        });
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        clearTimeout(reload);
        watcher?.close();
        watcher = void 0;
      };
    },
    async resolveVariant(model) {
      return normalizeModelVariant((await load()).variant[modelPreferenceKey(model)]);
    },
    saveVariant(model, value) {
      const key = modelPreferenceKey(model);
      const next = normalizeModelVariant(value) ?? "default";
      return update((current) => ({ variant: { ...current.variant, [key]: next } }));
    },
    saveSpeed(model, value) {
      return update((current) => ({ speed: { ...current.speed, [modelPreferenceKey(model)]: value } }));
    }
  };
}

export { createModelPreferenceRepository, cycleModelSpeed, cycleModelVariant, decodeModelPreference, favoriteModels, modelPreferenceKey, normalizeModelVariant, recentModels };
