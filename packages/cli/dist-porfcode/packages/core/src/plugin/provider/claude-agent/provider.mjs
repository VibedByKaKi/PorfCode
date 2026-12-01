import * as ClaudeProvider from "./provider.mjs";
import { Info, ID as ID$2, VariantID, Family } from '../../../model.mjs';
import { ID as ID$1 } from '../../../provider.mjs';
import { connectionEnv, configDirs as configDirs$1 } from './claude/query-options.mjs';
import { Struct, String, optionalKey, Boolean, Number, Array as ArraySchema, decodeUnknownOption } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, forkScoped, option } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrElse, isNone } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { aisdk } from '../../../aisdk-native.mjs';
import { changes } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SubscriptionRef.mjs';
import { runForEach } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const ID = ID$1.claudeAgent;
const PACKAGE = "@opencode/claude-agent";
const CatalogModel = Struct({
  id: String,
  name: String,
  efforts: ArraySchema(String),
  contextWindow: optionalKey(Number),
  resolvedModel: optionalKey(String),
  hidden: optionalKey(Boolean)
});
const Catalog = Struct({
  priceSource: optionalKey(ID$1),
  models: ArraySchema(CatalogModel)
});
const CATALOG_KEY = "models";
const PRICE_SOURCES = {
  firstParty: ID$1.anthropic,
  anthropicAws: ID$1.anthropic,
  anthropicGoogleCloud: ID$1.anthropic,
  mantle: ID$1.anthropic,
  bedrock: ID$1.amazonBedrock,
  vertex: ID$1.googleVertex,
  foundry: ID$1.azure
};
const register = fn("ClaudeProvider.register")(function* (ctx, status, io) {
  const saved = decodeUnknownOption(Catalog)(yield* ctx.storage.get(CATALOG_KEY));
  const current = { catalog: getOrElse(saved, () => ({ models: [] })) };
  yield* ctx.provider.transform((editor) => {
    const source = current.catalog.priceSource;
    const prices = source ? editor.get(source)?.models : void 0;
    editor.add({
      info: {
        id: ID,
        name: "Claude Agent",
        activation: "auto",
        package: aisdk(PACKAGE)
      },
      models: current.catalog.models.map((model) => toModel(model, prices))
    });
  });
  const checked = /* @__PURE__ */ new Set();
  yield* changes(status.state).pipe(
    runForEach(
      (state) => gen(function* () {
        if (state.type !== "ready") return;
        const baseURL = (yield* connection(ctx)).ANTHROPIC_BASE_URL ?? io.env().ANTHROPIC_BASE_URL;
        const stored = decodeUnknownOption(Catalog)(yield* ctx.storage.get(CATALOG_KEY));
        const next = {
          priceSource: priceSource(state.probe.account, baseURL),
          models: fromClaude(state.probe.models, getOrElse(stored, () => current.catalog).models)
        };
        const unknown = next.models.filter(
          (model) => !model.hidden && model.contextWindow === void 0 && !checked.has(model.id)
        );
        if (state.fromChat && unknown.length > 0) {
          for (const model of unknown) checked.add(model.id);
          yield* status.refresh().pipe(forkScoped);
        }
        if (JSON.stringify(next) === JSON.stringify(current.catalog)) return;
        current.catalog = next;
        yield* ctx.storage.set(CATALOG_KEY, current.catalog);
        yield* ctx.provider.reload();
      })
    ),
    forkScoped
  );
  if (current.catalog.models.length === 0 && (yield* ctx.integration.connection.active(ID))) {
    yield* status.refresh().pipe(forkScoped);
  }
});
const connection = fn("ClaudeProvider.connection")(function* (ctx) {
  const provider = yield* ctx.provider.get({ providerID: ID }).pipe(option);
  if (isNone(provider)) return {};
  const info = provider.value.data;
  return connectionEnv({ settings: info.settings, headers: info.headers, body: info.body });
});
const configDirs = fn("ClaudeProvider.configDirs")(function* (ctx) {
  const provider = yield* ctx.provider.get({ providerID: ID }).pipe(option);
  if (isNone(provider)) return [];
  return configDirs$1(provider.value.data.settings?.configDir);
});
function fromClaude(models, saved) {
  const listed = models.filter((model) => model.value !== "default");
  const result = /* @__PURE__ */ new Map();
  for (const model of listed) {
    const own = saved.find((item) => item.id === model.value);
    const offered = own && !own.hidden ? void 0 : saved.find(
      (item) => !item.hidden && item.resolvedModel !== void 0 && item.resolvedModel === model.resolvedModel && // An alias that is still listed has moved to another version, and this row is the old one
      !listed.some((other) => other.value === item.id)
    );
    const entry = {
      id: model.value,
      name: model.displayName,
      efforts: model.supportedEffortLevels ?? [],
      contextWindow: model.contextWindow ?? (offered ?? own)?.contextWindow,
      resolvedModel: model.resolvedModel
    };
    if (offered) result.set(offered.id, { ...entry, id: offered.id });
    result.set(entry.id, offered ? { ...entry, hidden: true } : entry);
  }
  for (const model of saved) {
    if (!result.has(model.id)) result.set(model.id, { ...model, hidden: true });
  }
  return [...result.values()];
}
function priceSource(account, baseURL) {
  if (baseURL) return;
  if (account.apiProvider === void 0) return;
  if (account.apiProvider === "firstParty" && account.apiKeySource === void 0) return;
  return PRICE_SOURCES[account.apiProvider];
}
function toModel(model, prices) {
  const defaults = Info.default(ID, ID$2.make(model.id));
  const id = (model.resolvedModel ?? model.id).replace(/\[1m\]$/, "");
  const priced = prices?.get(id) ?? prices?.get(id.replace(/^anthropic\./, "")) ?? prices?.get(`${id}@default`);
  return {
    ...defaults,
    name: model.name,
    // The SDK reports context windows before a prompt, but not output limits. 0 means unknown in OpenCode.
    limit: { context: model.contextWindow ?? defaults.limit.context, output: 0 },
    // OpenCode picks the title model by family (Model.small).
    family: model.id.includes("haiku") ? Family.make("claude-haiku") : void 0,
    capabilities: { tools: true, input: ["text", "image", "pdf"], output: ["text"] },
    variants: model.efforts.map((effort) => ({ id: VariantID.make(effort), settings: { effort } })),
    cost: priced?.cost ?? [],
    // opencode keeps a deprecated model out of its pickers and still runs chats on it
    status: model.hidden ? "deprecated" : defaults.status
  };
}

export { ID, PACKAGE, configDirs, connection, register };
