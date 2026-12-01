import { createLocalProviderPlugin } from './local.mjs';
import { Struct, String, NullOr, Int, Array as ArraySchema } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { gen } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const providerID = "vllm";
const RemoteModel = Struct({
  id: String,
  owned_by: String,
  max_model_len: NullOr(Int)
});
const Response = Struct({ data: ArraySchema(RemoteModel) });
const make = createLocalProviderPlugin({
  id: "opencode.provider.vllm",
  providerID,
  name: "vLLM",
  origin: "http://127.0.0.1:8000",
  discover: (client) => gen(function* () {
    yield* client.get("/health");
    const response = yield* client.getJson("/v1/models", Response);
    return response.data.filter((model) => model.owned_by === providerID && model.id.length > 0).toSorted((a, b) => a.id.localeCompare(b.id));
  }),
  // Tool calling depends on vLLM server flags and parsers that model discovery does not report.
  model: (item) => ({
    id: item.id,
    context: item.max_model_len
  })
});
const VLLMPlugin = make();

export { VLLMPlugin, make };
