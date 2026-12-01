import * as ModalModels from "./models.mjs";
import { USDPerMillionTokens } from '../../../schema/src/money.mjs';
import { ID as ID$1, Info, compatibility, VariantID } from '../model.mjs';
import { ID } from '../provider.mjs';
import { Struct, Array as ArraySchema, NullOr, String, Literal, optional, Union, Boolean, Literals, Number as Number$1, Unknown, decodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, flatMap, timeout } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { filterStatusOk } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { get, bearerToken } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { schemaBodyJson } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { mergeOverlay } from '../aisdk-native.mjs';

const providerID = ID.make("modal");
const ReasoningOption = Struct({
  type: Literal("effort"),
  values: ArraySchema(NullOr(String))
});
const RemoteModel = Struct({
  id: String,
  base_model_id: optional(String),
  hugging_face_id: optional(String),
  name: optional(String),
  input_modalities: optional(ArraySchema(String)),
  output_modalities: optional(ArraySchema(String)),
  context_length: optional(Number$1),
  max_output_length: optional(Number$1),
  pricing: optional(
    Struct({
      prompt: optional(Union([String, Number$1])),
      completion: optional(Union([String, Number$1])),
      input_cache_read: optional(Union([String, Number$1]))
    })
  ),
  supported_sampling_parameters: optional(ArraySchema(String)),
  supported_features: optional(ArraySchema(String)),
  reasoning_options: optional(ArraySchema(ReasoningOption)),
  interleaved: optional(
    Union([
      Boolean,
      Struct({
        field: Literals(["reasoning", "reasoning_content", "reasoning_details"])
      })
    ])
  )
});
const Response = Struct({ data: ArraySchema(Unknown) });
const decodeModel = decodeUnknownOption(RemoteModel);
const load = fn("ModalModels.load")(function* (http, baseURL, apiKey) {
  const response = yield* filterStatusOk(http).execute(get(`${baseURL.replace(/\/+$/, "")}/models`).pipe(bearerToken(apiKey))).pipe(flatMap(schemaBodyJson(Response)), timeout("3 seconds"));
  return response.data.flatMap((raw) => {
    const model = getOrUndefined(decodeModel(raw));
    return model ? [model] : [];
  });
});
function derive(baseURL, remote, existing) {
  const templates = new Map(existing.map((model) => [model.id, model]));
  const result = /* @__PURE__ */ new Map();
  for (const item of remote) {
    const template = templates.get(ID$1.make(item.base_model_id ?? item.hugging_face_id ?? item.id));
    const id = ID$1.make(item.id);
    result.set(id, build(id, item, baseURL, template));
  }
  return result;
}
function price(value, fallback) {
  if (value === void 0) return fallback;
  const parsed = Number(value) * 1e6;
  return Number.isFinite(parsed) ? USDPerMillionTokens.make(parsed) : fallback;
}
function limit(value, fallback) {
  const parsed = value === void 0 ? fallback : Math.trunc(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}
function build(id, remote, baseURL, previous) {
  const cost = previous?.cost[0];
  const input = previous?.limit.input;
  return Info.make({
    ...Info.default(providerID, id),
    id,
    modelID: ID$1.make(remote.id),
    providerID,
    name: remote.name ?? previous?.name ?? remote.id,
    family: previous?.family,
    compatibility: remote.interleaved === void 0 ? previous?.compatibility : compatibility(remote.interleaved) ?? previous?.compatibility,
    package: "@opencode/ai/providers/openai-compatible",
    settings: mergeOverlay(previous?.settings, { baseURL, provider: providerID }),
    headers: previous?.headers,
    body: previous?.body,
    capabilities: {
      tools: remote.supported_features?.includes("tools") ?? previous?.capabilities.tools ?? true,
      input: remote.input_modalities ?? previous?.capabilities.input ?? ["text"],
      output: remote.output_modalities ?? previous?.capabilities.output ?? ["text"]
    },
    variants: remote.reasoning_options === void 0 ? previous?.variants ?? [] : variants(remote),
    time: previous?.time ?? { released: 0 },
    cost: [
      {
        input: price(remote.pricing?.prompt, cost?.input ?? USDPerMillionTokens.zero),
        output: price(remote.pricing?.completion, cost?.output ?? USDPerMillionTokens.zero),
        cache: {
          read: price(remote.pricing?.input_cache_read, cost?.cache.read ?? USDPerMillionTokens.zero),
          write: cost?.cache.write ?? USDPerMillionTokens.zero
        }
      }
    ],
    status: previous?.status ?? "active",
    enabled: previous?.enabled ?? true,
    limit: {
      context: limit(remote.context_length, previous?.limit.context ?? 0),
      ...input === void 0 ? {} : { input },
      output: limit(remote.max_output_length, previous?.limit.output ?? 0)
    }
  });
}
function variants(remote) {
  const seen = /* @__PURE__ */ new Map();
  for (const option of remote.reasoning_options ?? []) {
    for (const value of option.values) {
      const effort = value ?? "none";
      if (!seen.has(effort))
        seen.set(effort, { id: VariantID.make(effort), settings: { reasoningEffort: effort } });
    }
  }
  return [...seen.values()];
}

export { derive, load };
