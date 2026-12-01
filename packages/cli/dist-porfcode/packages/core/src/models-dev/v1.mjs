import { isSome, getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, Struct, String, Record, Unknown, optional, Array as ArraySchema, Finite, Union, Boolean, NullOr } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Price = Finite;
const Cost = Struct({
  input: optional(Price),
  output: optional(Price),
  cache_read: optional(Price),
  cache_write: optional(Price),
  tiers: optional(
    ArraySchema(
      Struct({
        tier: Struct({ size: Finite }),
        input: optional(Price),
        output: optional(Price),
        cache_read: optional(Price),
        cache_write: optional(Price)
      })
    )
  )
});
const Model = Struct({
  id: String,
  name: String,
  type: optional(String),
  family: optional(String),
  release_date: String,
  status: optional(String),
  reasoning: optional(Boolean),
  reasoning_options: optional(
    ArraySchema(
      Struct({
        type: String,
        values: optional(ArraySchema(NullOr(String))),
        min: optional(Finite),
        max: optional(Finite)
      })
    )
  ),
  temperature: optional(Boolean),
  tool_call: optional(Boolean),
  interleaved: optional(Union([Boolean, String, Struct({ field: String })])),
  cost: optional(Cost),
  limit: optional(Record(String, Finite)),
  modalities: optional(
    Struct({ input: ArraySchema(String), output: ArraySchema(String) })
  ),
  experimental: optional(
    Struct({
      modes: optional(
        Record(
          String,
          Struct({
            cost: optional(Cost),
            provider: optional(
              Struct({
                body: optional(Record(String, Unknown)),
                headers: optional(Record(String, String))
              })
            )
          })
        )
      )
    })
  ),
  provider: optional(
    Struct({
      npm: optional(String),
      api: optional(String),
      shape: optional(String)
    })
  )
});
const Provider = Struct({
  id: String,
  name: String,
  env: ArraySchema(String),
  npm: String,
  api: optional(String),
  models: Record(String, Unknown)
});
const decodeProvider = decodeUnknownOption(Provider);
const decodeModel = decodeUnknownOption(Model);
const HasNpm = decodeUnknownOption(Struct({ npm: String }));
function isV1(catalog) {
  return Object.values(catalog).some((provider) => isSome(HasNpm(provider)));
}
function toV2(catalog) {
  return Object.fromEntries(
    Object.entries(catalog).flatMap(([key, value]) => {
      const provider = getOrUndefined(decodeProvider(value));
      if (!provider) return [];
      const models = Object.entries(provider.models).flatMap(([id, value2]) => {
        const model = getOrUndefined(decodeModel(value2));
        return model ? [[id, convertModel(model, provider)]] : [];
      });
      return [[key, { id: provider.id, name: provider.name, env: provider.env, models: Object.fromEntries(models) }]];
    })
  );
}
const RESPONSES_BY_DEFAULT = /* @__PURE__ */ new Set(["@ai-sdk/openai", "@ai-sdk/azure", "@ai-sdk/xai"]);
function convertModel(model, provider) {
  const npm = model.provider?.npm ?? provider.npm;
  const shape = model.provider?.shape;
  const protocol = shape === "responses" || shape === void 0 && RESPONSES_BY_DEFAULT.has(npm) ? "responses" : "chat-completions";
  const field = typeof model.interleaved === "string" ? model.interleaved : typeof model.interleaved === "object" ? model.interleaved.field : void 0;
  return {
    id: model.id,
    type: model.type ?? "chat",
    name: model.name,
    family: model.family,
    release_date: model.release_date,
    status: model.status,
    modalities: model.modalities ?? { input: ["text"], output: ["text"] },
    capabilities: {
      tools: { supported: model.tool_call ?? false },
      reasoning: reasoning(model),
      temperature: model.temperature
    },
    limit: model.limit,
    cost: model.cost && cost(model.cost),
    api: {
      [protocol]: {
        base_url: model.provider?.api ?? provider.api ?? "",
        sdk: { aisdk: npm },
        ...field ? { compatibility: { reasoning_field: field } } : {}
      }
    },
    experimental: model.experimental?.modes && {
      modes: Object.fromEntries(
        Object.entries(model.experimental.modes).map(([name, mode]) => [
          name,
          { cost: mode.cost && cost(mode.cost), body: mode.provider?.body, headers: mode.provider?.headers }
        ])
      )
    }
  };
}
function reasoning(model) {
  if (!model.reasoning) return { supported: false };
  const options = model.reasoning_options ?? [];
  const effort = options.find((option) => option.type === "effort");
  const budget = options.find((option) => option.type === "budget_tokens");
  return {
    supported: true,
    ...options.some((option) => option.type === "toggle") ? { toggle: true } : {},
    ...effort ? { effort: (effort.values ?? []).filter((value) => value !== null && value !== "null") } : {},
    ...budget ? {
      budget: {
        ...budget.min !== void 0 ? { min: budget.min } : {},
        ...budget.max !== void 0 ? { max: budget.max } : {}
      }
    } : {}
  };
}
function cost(input) {
  const tiers = input.tiers ?? [];
  return {
    text: {
      input: {
        price: input.input ?? 0,
        cache: { read: input.cache_read, write: input.cache_write },
        overrides: tiers.map((tier) => ({
          when: { context: { gt: tier.tier.size } },
          price: tier.input,
          cache: { read: tier.cache_read, write: tier.cache_write }
        }))
      },
      output: {
        price: input.output ?? 0,
        overrides: tiers.map((tier) => ({ when: { context: { gt: tier.tier.size } }, price: tier.output }))
      }
    }
  };
}

export { isV1, toV2 };
