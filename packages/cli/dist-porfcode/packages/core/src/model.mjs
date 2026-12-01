import * as Model from "./model.mjs";
import { ID as ID$1, Family as Family$1, Info as Info$1, Event, Ref as Ref$1, VariantID as VariantID$1, Capabilities as Capabilities$1 } from '../../schema/src/model.mjs';
import { node as node$1, Service as Service$1, modelSettings, ID as ID$2, builtinPackages } from './provider.mjs';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { node as node$2, Service as Service$2 } from './bus.mjs';
import { create, shutdown } from './state.mjs';
import { node as node$3, Service as Service$3 } from './location.mjs';
import { freeze } from '../../../node_modules/.bun/immer@11.1.4/node_modules/immer/dist/immer.mjs';
import { rewrite, mergeOverlay, mergeHeaders } from './aisdk-native.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, addFinalizer, fn, tap, sync, forkScoped, map, andThen } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Event as Event$1 } from '../../schema/src/provider.mjs';
import { runForEach } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { Service as Service$4 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const ID = ID$1;
const VariantID = VariantID$1;
const Family = Family$1;
const Capabilities = Capabilities$1;
const mergeCapabilities = (config, base) => {
  const fallback = base ?? Capabilities.default();
  return {
    tools: config.tools ?? fallback.tools,
    freeform: (config.freeform ?? base?.freeform)?.slice(),
    input: [...config.input ?? fallback.input],
    output: [...config.output ?? fallback.output],
    temperature: config.temperature ?? base?.temperature
  };
};
const Ref = Ref$1;
const Info = Info$1;
class Service extends Service$4()("@opencode/Model") {
}
const layer = effect(
  Service,
  gen(function* () {
    const providers = yield* Service$1;
    const bus = yield* Service$2;
    const location$1 = yield* Service$3;
    const disableFree = ["1", "true"].includes(process.env.OPENCODE_DISABLE_FREE_MODELS?.toLowerCase() ?? "");
    let input;
    const state = create({
      name: "model",
      initial: () => ({
        models: new Map((input?.available ?? []).map((record) => [record.provider.id, record.models]))
      }),
      editor: (data) => {
        const owned = /* @__PURE__ */ new WeakSet();
        const drafts = /* @__PURE__ */ new WeakSet();
        const writable = (providerID) => {
          const current = data.models.get(providerID);
          if (!current) return void 0;
          if (owned.has(current)) return current;
          const copy = new Map(current);
          owned.add(copy);
          data.models.set(providerID, copy);
          return copy;
        };
        const draft = (providerID, modelID) => {
          const models = writable(providerID);
          if (!models) return void 0;
          const current = models.get(modelID);
          if (!current) return void 0;
          if (drafts.has(current)) return current;
          const copy = structuredClone(current);
          drafts.add(copy);
          models.set(modelID, copy);
          return copy;
        };
        return {
          list: (providerID) => {
            const ids = providerID === void 0 ? Array.from(data.models.keys()) : [providerID];
            return ids.flatMap(
              (id) => Array.from(data.models.get(id)?.keys() ?? []).flatMap((modelID) => draft(id, modelID) ?? [])
            );
          },
          get: draft,
          update: (providerID, modelID, update) => {
            const models = writable(providerID);
            if (!models) return;
            const model = draft(providerID, modelID) ?? Info.default(providerID, modelID);
            update(model);
            model.id = modelID;
            model.providerID = providerID;
            const provider = input?.records.get(providerID)?.provider;
            rewrite(model, {
              builtins: builtinPackages,
              specifier: model.package ?? provider?.package,
              providerID,
              canonical: model.canonical ?? provider?.canonical,
              modelID: model.modelID ?? modelID
            });
            drafts.add(model);
            models.set(modelID, model);
          },
          remove: (providerID, modelID) => {
            writable(providerID)?.delete(modelID);
          },
          default: {
            get: () => data.defaultModel,
            set: (providerID, modelID) => {
              data.defaultModel = { providerID, modelID };
            }
          },
          provider: {
            list: () => Array.from(input?.records.values() ?? []),
            get: (providerID) => input?.records.get(providerID)
          }
        };
      },
      // read() also refreshes dependencies changed inside a State.batch before notification.
      notify: () => notify
    });
    yield* addFinalizer(() => shutdown(state.reload()));
    let cached;
    const merged = /* @__PURE__ */ new WeakMap();
    const read = fn("Model.snapshot")(function* () {
      while (true) {
        const current = yield* providers.snapshot();
        if (input !== current) {
          input = current;
          state.invalidate();
        }
        const data = state.get();
        if (cached?.data === data) return cached;
        if (current !== (yield* providers.snapshot())) continue;
        const byProvider = new Map(
          Array.from(data.models, ([providerID, models]) => {
            const provider = current.records.get(providerID)?.provider;
            return [
              providerID,
              new Map(
                Array.from(models, ([id, model]) => {
                  const reusable = merged.get(model);
                  if (reusable && reusable.provider === provider) return [id, reusable.model];
                  const value = {
                    ...model,
                    ...provider?.canonical === void 0 ? {} : { canonical: provider.canonical },
                    package: model.package ?? provider?.package,
                    compatibility: provider?.compatibility === void 0 ? model.compatibility : { ...provider.compatibility, ...model.compatibility },
                    settings: mergeOverlay(
                      modelSettings(provider?.settings),
                      modelSettings(model.settings)
                    ),
                    headers: mergeHeaders(provider?.headers, model.headers),
                    body: mergeOverlay(provider?.body, model.body)
                  };
                  merged.set(model, { provider, model: value });
                  return [id, value];
                })
              )
            ];
          })
        );
        if (disableFree)
          for (const providerID of [ID$2.opencode, ID$2.make("opencode-go")])
            byProvider.get(providerID)?.forEach((model, id, models) => {
              if (!model.cost.some((cost) => cost.input > 0)) models.delete(id);
            });
        byProvider.forEach(
          (models) => models.forEach((model, id) => {
            const base = model.experimental?.speed?.base;
            if (base && model.enabled && !models.get(base)?.enabled) models.set(id, { ...model, enabled: false });
          })
        );
        const other = /* @__PURE__ */ new Map();
        byProvider.forEach(
          (models) => models.forEach((model, id) => {
            if ((model.type ?? "chat") === "chat") return;
            models.delete(id);
            if (model.enabled) other.set(model.type, [...other.get(model.type) ?? [], model]);
          })
        );
        const all = Array.from(byProvider.values()).flatMap((models) => Array.from(models.values())).sort((left, right) => right.time.released - left.time.released);
        other.forEach((models) => models.sort((left, right) => right.time.released - left.time.released));
        cached = freeze(
          { data, all, available: preferFree(all.filter((model) => model.enabled)), other, byProvider },
          true
        );
        return cached;
      }
    });
    const prepare = providers.snapshot().pipe(
      tap(
        (current) => sync(() => {
          if (input === current) return;
          input = current;
          state.invalidate();
        })
      )
    );
    const reload = () => prepare.pipe(andThen(state.reload()));
    let published;
    const notify = gen(function* () {
      const value = yield* read();
      if (value === published) return;
      published = value;
      yield* bus.publish(
        Event.Updated,
        {},
        {
          location: { directory: location$1.directory, workspaceID: location$1.workspaceID }
        }
      );
    });
    yield* bus.subscribe(Event$1.Updated).pipe(
      runForEach(() => notify),
      forkScoped({ startImmediately: true })
    );
    return Service.of({
      transform: (update) => prepare.pipe(andThen(state.transform(update))),
      reload,
      get: fn("Model.get")(
        (providerID, modelID) => read().pipe(map((value) => value.byProvider.get(providerID)?.get(modelID)))
      ),
      all: fn("Model.all")(() => read().pipe(map((value) => value.all))),
      available: fn("Model.available")(
        (types) => read().pipe(
          map(
            (value) => types === void 0 || types.length === 0 ? value.available : [...new Set(types)].flatMap(
              (type) => type === "chat" ? value.available : value.other.get(type) ?? []
            )
          )
        )
      ),
      default: fn("Model.default")(function* () {
        const value = yield* read();
        const requested = value.data.defaultModel;
        const model = requested && value.byProvider.get(requested.providerID)?.get(requested.modelID);
        return model?.enabled ? model : value.available.find(supportsText);
      }),
      small: fn("Model.small")(function* (providerID) {
        const value = yield* read();
        const models = value.available.filter(
          (model) => model.providerID === providerID && model.status === "active" && model.capabilities.input.some((item) => item.startsWith("text")) && model.capabilities.output.some((item) => item.startsWith("text"))
        );
        return ["gpt-luna", "gemini-flash-lite", "gemini-flash", "claude-haiku"].flatMap(
          (family) => models.find((model) => model.family === family) ?? []
        )[0];
      })
    });
  })
);
const node = makeLocationNode({ service: Service, layer, deps: [node$1, node$2, node$3] });
const PREFERRED_FREE = [
  "big-pickle",
  "deepseek-v4.1-flash-free",
  "muse-spark-1.3-contributor-free"
];
function preferFree(models) {
  const freeOnly = models.every(
    (model) => model.providerID === ID$2.opencode && !model.cost.some((cost) => cost.input > 0)
  );
  if (!freeOnly) return models;
  const picks = PREFERRED_FREE.flatMap((id) => models.find((model) => model.id === id) ?? []);
  return [...picks, ...models.filter((model) => !picks.includes(model))];
}
function supportsText(model) {
  return (model.capabilities.input.length === 0 || model.capabilities.input.some((item) => item.startsWith("text"))) && (model.capabilities.output.length === 0 || model.capabilities.output.some((item) => item.startsWith("text")));
}
function compatibility(input) {
  if (typeof input === "string") return { reasoningField: input };
  if (typeof input !== "object" || input === null || Array.isArray(input) || !("field" in input)) return void 0;
  return typeof input.field === "string" ? { reasoningField: input.field } : void 0;
}

export { Capabilities, Event, Family, ID, Info, Ref, Service, VariantID, compatibility, mergeCapabilities, node, supportsText };
