import { define } from '../../../plugin/src/effect/plugin.mjs';
import { ID } from '../../../schema/src/integration.mjs';
import { ID as ID$1 } from '../../../schema/src/provider.mjs';
import { Service as Service$1 } from '../bus.mjs';
import { Service as Service$2 } from '../flag.mjs';
import { supportsText } from '../model.mjs';
import { Service } from '../models-dev.mjs';
import { fn, flatMap, forkScoped, suspend, void as void_, andThen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Event } from '../../../schema/src/models-dev.mjs';
import { runForEach, filter } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const BEDROCK_PROFILE_ONLY_IDS = [
  "amazon.nova-2-lite-v1:0",
  "anthropic.claude-fable-5",
  "anthropic.claude-fable-5-1",
  "anthropic.claude-haiku-4-5-20251001-v1:0",
  "anthropic.claude-haiku-5-5",
  "anthropic.claude-opus-4-1-20250805-v1:0",
  "anthropic.claude-opus-4-5-20251101-v1:0",
  "anthropic.claude-opus-4-7",
  "anthropic.claude-opus-4-8",
  "anthropic.claude-opus-5",
  "anthropic.claude-sonnet-4-5-20250929-v1:0",
  "anthropic.claude-sonnet-5",
  "anthropic.claude-sonnet-5-5",
  "deepseek.r1-v1:0",
  "meta.llama4-maverick-17b-instruct-v1:0",
  "meta.llama4-scout-17b-instruct-v1:0",
  "mistral.pixtral-large-2502-v1:0",
  "writer.palmyra-x4-v1:0",
  "writer.palmyra-x5-v1:0"
];
const ModelsDevPlugin = define({
  id: "opencode.models.dev",
  effect: fn(function* (ctx) {
    const modelsDev = yield* Service;
    const bus = yield* Service$1;
    const flags = yield* Service$2;
    const get = suspend(() => modelsDev.get(flags.current().model_speeds.enabled));
    const loaded = { data: snapshots(yield* get) };
    yield* ctx.integration.transform((integrations) => {
      for (const provider of loaded.data) {
        if (provider.environment.length === 0) continue;
        const integrationID = provider.info.id;
        integrations.update(integrationID, (integration) => integration.name = provider.info.name);
        integrations.method.update({
          integrationID,
          method: { type: "key" }
        });
        integrations.method.update({
          integrationID,
          method: {
            type: "env",
            // Every listed variable is treated as a key; plugins override providers that also list setup values.
            names: [...provider.environment]
          }
        });
      }
    });
    yield* ctx.provider.transform((providers) => {
      for (const provider of loaded.data) {
        providers.add({
          info: { ...provider.info, integrationID: ID.make(provider.info.id) },
          models: provider.models
        });
      }
    });
    const apply = (data) => {
      const latest = snapshots(data);
      if (latest === loaded.data) return void_;
      loaded.data = latest;
      return ctx.integration.reload().pipe(andThen(ctx.provider.reload()));
    };
    yield* bus.subscribe(Event.Refreshed).pipe(
      runForEach(() => get.pipe(flatMap(apply))),
      forkScoped({ startImmediately: true })
    );
    yield* flags.changes().pipe(
      filter((keys) => keys.has("model_speeds")),
      runForEach(() => get.pipe(flatMap(apply))),
      forkScoped({ startImmediately: true })
    );
    yield* get.pipe(flatMap(apply));
  })
});
const prepared = /* @__PURE__ */ new WeakMap();
function snapshots(data) {
  const cached = prepared.get(data);
  if (cached) return cached;
  const result = data.filter(
    // These deprecated aliases are replaced by the canonical Azure and Google Vertex providers.
    (provider) => provider.info.id !== "azure-cognitive-services" && provider.info.id !== "google-vertex-anthropic"
  ).map((provider) => ({
    ...provider,
    models: provider.models.filter(
      (model) => model.status !== "deprecated" && // Non-chat models are kept for lookups; the Model service never offers them for sessions.
      ((model.type ?? "chat") !== "chat" || supportsText(model)) && !(provider.info.id === ID$1.amazonBedrock && BEDROCK_PROFILE_ONLY_IDS.includes(model.modelID ?? model.id))
    )
  }));
  prepared.set(data, result);
  return result;
}

export { ModelsDevPlugin };
