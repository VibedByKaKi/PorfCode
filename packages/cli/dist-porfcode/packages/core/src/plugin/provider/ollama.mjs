import { createLocalProviderPlugin } from './local.mjs';
import { Struct, String, Array as ArraySchema, optional, Int, Record, Unknown } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { gen, forEach, orElseSucceed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const Details = Struct({
  parent_model: String.pipe(optional),
  format: String,
  family: String,
  families: ArraySchema(String).pipe(optional),
  parameter_size: String,
  quantization_level: String
});
const RemoteModel = Struct({
  name: String,
  model: String,
  remote_model: String.pipe(optional),
  remote_host: String.pipe(optional),
  modified_at: String,
  size: Int,
  digest: String,
  details: Details
});
const TagsResponse = Struct({ models: ArraySchema(RemoteModel) });
const ShowRequest = Struct({ model: String });
const ShowResponse = Struct({
  parameters: String.pipe(optional),
  license: String.pipe(optional),
  modified_at: String.pipe(optional),
  details: Details.pipe(optional),
  template: String.pipe(optional),
  capabilities: ArraySchema(String).pipe(optional),
  model_info: Record(String, Unknown).pipe(optional)
});
const shows = /* @__PURE__ */ new Map();
const make = createLocalProviderPlugin({
  id: "opencode.provider.ollama",
  providerID: "ollama",
  name: "Ollama",
  origin: "http://127.0.0.1:11434",
  stripPathSuffix: /\/(?:v1|api)$/,
  discover: (client) => gen(function* () {
    const cached = shows.get(client.root);
    const previous = cached && cached.apiKey === client.apiKey ? cached.entries : /* @__PURE__ */ new Map();
    shows.set(client.root, { apiKey: client.apiKey, entries: previous });
    const response = yield* client.getJson("/api/tags", TagsResponse);
    const summaries = response.models.filter((model) => model.model.length > 0).toSorted((a, b) => a.model.localeCompare(b.model));
    const entries = /* @__PURE__ */ new Map();
    const models = yield* forEach(
      summaries,
      (model) => gen(function* () {
        const saved = previous.get(model.model);
        const info = saved?.digest === model.digest ? saved.info : yield* client.postJson("/api/show", ShowRequest, { model: model.model }, ShowResponse);
        entries.set(model.model, { digest: model.digest, info });
        return { ...model, show: info };
      }).pipe(orElseSucceed(() => void 0)),
      { concurrency: 4 }
    );
    shows.set(client.root, { apiKey: client.apiKey, entries });
    return models.filter(
      (model) => model !== void 0 && (model.show.capabilities?.includes("completion") ?? false)
    );
  }),
  model: (item) => ({
    id: item.model,
    name: item.name || item.model,
    family: item.show.details?.family || item.details.family,
    tools: item.show.capabilities?.includes("tools"),
    vision: item.show.capabilities?.includes("vision"),
    context: Object.entries(item.show.model_info ?? {}).flatMap(
      ([key, value]) => key.endsWith(".context_length") && typeof value === "number" && value > 0 ? [value] : []
    )[0]
  })
});
const OllamaPlugin = make();

export { OllamaPlugin, make };
