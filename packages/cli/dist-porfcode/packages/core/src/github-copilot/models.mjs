import * as CopilotModels from "./models.mjs";
import { USDPerMillionTokens } from '../../../schema/src/money.mjs';
import { ID, Info, Family, VariantID } from '../model.mjs';
import { ID as ID$1 } from '../provider.mjs';
import { Struct, String, Boolean, optional, Array as ArraySchema, Number as Number$1, Unknown, decodeUnknownOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, flatMap, timeout } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { filterStatusOk } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { get, setHeaders } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { schemaBodyJson } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { mergeOverlay } from '../aisdk-native.mjs';

const RemoteModel = Struct({
  model_picker_enabled: Boolean,
  is_chat_fallback: optional(Boolean),
  id: String,
  name: String,
  version: String,
  supported_endpoints: optional(ArraySchema(String)),
  policy: optional(Struct({ state: optional(String) })),
  billing: optional(
    Struct({
      auto_discount: optional(Number$1),
      token_prices: optional(
        Struct({
          batch_size: Number$1,
          default: Struct({
            // API version 2026-08-01 renamed cache_price to cache_read_price.
            cache_price: optional(Number$1),
            cache_read_price: optional(Number$1),
            input_price: Number$1,
            output_price: Number$1
          })
        })
      )
    })
  ),
  capabilities: Struct({
    family: String,
    limits: optional(
      Struct({
        max_context_window_tokens: optional(Number$1),
        max_output_tokens: optional(Number$1),
        max_prompt_tokens: optional(Number$1),
        vision: optional(
          Struct({
            max_prompt_image_size: Number$1,
            max_prompt_images: Number$1,
            supported_media_types: ArraySchema(String)
          })
        )
      })
    ),
    supports: Struct({
      adaptive_thinking: optional(Boolean),
      max_thinking_budget: optional(Number$1),
      min_thinking_budget: optional(Number$1),
      reasoning_effort: optional(ArraySchema(String)),
      streaming: optional(Boolean),
      structured_outputs: optional(Boolean),
      tool_calls: optional(Boolean),
      vision: optional(Boolean)
    })
  })
});
const Response = Struct({ data: ArraySchema(Unknown) });
const decodeModel = decodeUnknownOption(RemoteModel);
const load = fn("CopilotModels.load")(function* (http, baseURL, headers) {
  const response = yield* filterStatusOk(http).execute(get(`${baseURL}/models`).pipe(setHeaders(headers))).pipe(flatMap(schemaBodyJson(Response)), timeout("5 seconds"));
  return new Map(
    response.data.flatMap((raw) => {
      const model = getOrUndefined(decodeModel(raw));
      return model && usable(model) ? [[model.id, model]] : [];
    })
  );
});
function derive(baseURL, remote, existing) {
  const result = new Map(existing.map((model) => [model.id, model]));
  for (const [id, model] of result) {
    const current = remote.get(model.modelID);
    if (!current) {
      result.delete(id);
      continue;
    }
    result.set(id, build(id, current, baseURL, model));
  }
  for (const [id, model] of remote) {
    const key = ID.make(id);
    if (result.has(key)) continue;
    result.set(key, build(key, model, baseURL));
  }
  return result;
}
const auto = ID.make("auto");
function autoModel(baseURL, remote) {
  const pool = Array.from(remote.values()).filter((model) => model.billing?.auto_discount !== void 0);
  if (pool.length === 0) return;
  const route = routeFor(auto, "chat", baseURL);
  const limits = pool.map((model) => model.capabilities.limits);
  return Info.make({
    ...Info.default(ID$1.githubCopilot, auto),
    name: "Auto",
    package: route.package,
    settings: { baseURL: route.baseURL },
    capabilities: { tools: true, input: ["text", "image"], output: ["text"] },
    // Any pool model may serve a Session, so show the smallest window.
    limit: {
      context: Math.min(...limits.map((limit) => limit.max_context_window_tokens ?? limit.max_prompt_tokens)),
      input: Math.min(...limits.map((limit) => limit.max_prompt_tokens)),
      output: Math.min(...limits.map((limit) => limit.max_output_tokens))
    }
  });
}
function usable(model) {
  return model.policy?.state !== "disabled" && model.capabilities.limits?.max_output_tokens !== void 0 && model.capabilities.limits.max_prompt_tokens !== void 0 && model.capabilities.supports.tool_calls !== void 0;
}
function build(id, remote, baseURL, previous) {
  const route = routeFor(remote.id, endpoint(remote.supported_endpoints), baseURL);
  const image = (remote.capabilities.supports.vision ?? false) || (remote.capabilities.limits.vision?.supported_media_types ?? []).some((item) => item.startsWith("image/"));
  const pdf = (remote.capabilities.supports.vision ?? false) && (remote.capabilities.limits.vision?.supported_media_types.includes("application/pdf") ?? false);
  const input = ["text"];
  if (image) input.push("image");
  if (pdf) input.push("pdf");
  const prices = remote.billing?.token_prices;
  const usdPerMillion = prices && prices.batch_size > 0 ? 1e4 / prices.batch_size : 0;
  const version = remote.version.startsWith(`${remote.id}-`) ? remote.version.slice(remote.id.length + 1) : remote.version;
  const released = previous?.time.released || Date.parse(version);
  return Info.make({
    ...Info.default(ID$1.githubCopilot, id),
    id,
    modelID: ID.make(remote.id),
    providerID: ID$1.githubCopilot,
    family: previous?.family ?? Family.make(remote.capabilities.family),
    name: previous?.name ?? remote.name,
    package: route.package,
    settings: mergeOverlay(previous?.settings, { baseURL: route.baseURL }),
    headers: previous?.headers,
    body: previous?.body,
    compatibility: previous?.compatibility,
    capabilities: {
      tools: remote.capabilities.supports.tool_calls,
      input,
      output: ["text"]
    },
    variants: variants(remote, route.endpoint === "messages"),
    time: { released: Number.isFinite(released) ? released : 0 },
    cost: [
      {
        input: USDPerMillionTokens.make((prices?.default.input_price ?? 0) * usdPerMillion),
        output: USDPerMillionTokens.make((prices?.default.output_price ?? 0) * usdPerMillion),
        cache: {
          read: USDPerMillionTokens.make(
            (prices?.default.cache_read_price ?? prices?.default.cache_price ?? 0) * usdPerMillion
          ),
          write: USDPerMillionTokens.zero
        }
      }
    ],
    status: "active",
    enabled: remote.model_picker_enabled,
    limit: {
      context: remote.capabilities.limits.max_context_window_tokens ?? remote.capabilities.limits.max_prompt_tokens,
      input: remote.capabilities.limits.max_prompt_tokens,
      output: remote.capabilities.limits.max_output_tokens
    }
  });
}
const PACKAGES = {
  messages: "@opencode/ai/providers/anthropic",
  responses: "@opencode/ai/providers/openai-compatible-responses",
  chat: "@opencode/ai/providers/openai-compatible"
};
function routeFor(modelID, advertised, root) {
  const selected = advertised ?? fallbackEndpoint(modelID);
  return {
    endpoint: selected,
    package: PACKAGES[selected],
    // Copilot serves Anthropic Messages under /v1 and its OpenAI APIs at the root.
    baseURL: selected === "messages" ? `${root}/v1` : root
  };
}
function endpoint(supported) {
  if (supported?.includes("/v1/messages")) return "messages";
  if (supported?.includes("/responses")) return "responses";
  if (supported?.includes("/chat/completions")) return "chat";
}
function fallbackEndpoint(modelID) {
  const gpt = /^gpt-(\d+)/.exec(modelID);
  if (gpt !== null && Number(gpt[1]) >= 5 && !modelID.startsWith("gpt-5-mini")) return "responses";
  if (modelID.startsWith("grok-") || modelID.startsWith("mai-code-")) return "responses";
  return "chat";
}
function variants(remote, messages) {
  const efforts = remote.capabilities.supports.reasoning_effort ?? [];
  if (!messages && efforts.length) {
    return efforts.map((effort) => ({
      id: VariantID.make(effort),
      settings: {
        reasoningEffort: effort,
        reasoningSummary: "auto",
        include: ["reasoning.encrypted_content"]
      }
    }));
  }
  if (efforts.length && remote.capabilities.supports.adaptive_thinking) {
    return efforts.map((effort) => ({
      id: VariantID.make(effort),
      settings: {
        thinking: {
          type: "adaptive",
          display: "summarized"
        },
        effort
      }
    }));
  }
  const max = remote.capabilities.supports.max_thinking_budget;
  if (max === void 0) return [];
  return [
    {
      id: VariantID.make("max"),
      settings: { thinking: { type: "enabled", budgetTokens: max - 1 } }
    },
    {
      id: VariantID.make("high"),
      settings: { thinking: { type: "enabled", budgetTokens: Math.floor(max / 2) } }
    }
  ];
}

export { auto, autoModel, derive, load, routeFor };
