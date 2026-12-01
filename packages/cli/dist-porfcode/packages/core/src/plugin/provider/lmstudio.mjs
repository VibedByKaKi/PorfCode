import { createLocalProviderPlugin } from './local.mjs';
import { Struct, String, Boolean, optional, NullOr, Int, Array as ArraySchema } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { gen } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const RemoteModel = Struct({
  type: String,
  key: String,
  display_name: String,
  architecture: NullOr(String).pipe(optional),
  loaded_instances: ArraySchema(
    Struct({
      config: Struct({ context_length: Int })
    })
  ),
  // Null for decision models whose context is unknown.
  max_context_length: NullOr(Int),
  capabilities: Struct({
    vision: Boolean,
    trained_for_tool_use: Boolean
  }).pipe(optional),
  has_vision_adapter: Boolean.pipe(optional)
});
const Response = Struct({ models: ArraySchema(RemoteModel) });
const make = createLocalProviderPlugin({
  id: "opencode.provider.lmstudio",
  providerID: "lmstudio",
  name: "LM Studio",
  origin: "http://127.0.0.1:1234",
  stripPathSuffix: /\/(?:api\/)?v1$/,
  discover: (client) => gen(function* () {
    const response = yield* client.getJson("/api/v1/models", Response);
    return response.models.filter((model) => (model.type === "llm" || model.type === "decision") && model.key.length > 0).toSorted((a, b) => a.key.localeCompare(b.key));
  }),
  model: (item) => ({
    id: item.key,
    name: item.display_name || item.key,
    family: item.architecture,
    type: item.type === "decision" ? "decision" : "chat",
    tools: item.capabilities?.trained_for_tool_use,
    vision: item.capabilities?.vision ?? item.has_vision_adapter,
    context: item.loaded_instances.length === 0 ? item.max_context_length : Math.min(...item.loaded_instances.map((instance) => instance.config.context_length))
  })
});
const LMStudioPlugin = make();

export { LMStudioPlugin, make };
