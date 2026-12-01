import * as WebSearch from "./websearch.mjs";
import { Result as Result$1, Event, Response as Response$1, ID as ID$1, Input as Input$1 } from '../../schema/src/websearch.mjs';
import { Deleted, Moved } from '../../schema/src/session-event.mjs';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { node as node$1, Service as Service$1 } from './bus.mjs';
import { node as node$2, Service as Service$2 } from './kv.mjs';
import { ToolError } from './plugin/websearch/mcp.mjs';
import { create, changes } from './state.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, addFinalizer, sync, forkScoped, asVoid, fn, flatMap, result, succeed, fail } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Array as ArraySchema, decodeUnknownOption, Union, Literal, TaggedError, Defect, is } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { runForEach } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { isNone, getOrUndefined } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { Service as Service$3 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { isHttpClientError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientError.mjs';

const ID = ID$1;
const Input = Input$1;
const Result = Result$1;
const Response = Response$1;
const ProviderKey = "websearch:provider";
const Selection = Union([ID, Literal("random"), Literal(false)]);
class ProviderRequiredError extends TaggedError()(
  "WebSearch.ProviderRequired",
  {}
) {
}
class ProviderNotFoundError extends TaggedError()("WebSearch.ProviderNotFound", {
  providerID: ID
}) {
}
class DisabledError extends TaggedError()("WebSearch.Disabled", {}) {
}
class RequestError extends TaggedError()("WebSearch.Request", {
  providerID: ID,
  cause: Defect()
}) {
}
class Service extends Service$3()("@opencode/WebSearch") {
}
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$1;
    const kv = yield* Service$2;
    const decodeResults = decodeUnknownEffect(ArraySchema(Result));
    const cooldowns = /* @__PURE__ */ new Map();
    const preferred = /* @__PURE__ */ new Map();
    yield* addFinalizer(() => sync(() => preferred.clear()));
    yield* bus.subscribe([Deleted, Moved]).pipe(
      runForEach(
        (event) => sync(() => {
          preferred.delete(event.data.sessionID);
        })
      ),
      forkScoped({ startImmediately: true })
    );
    const providers = (data) => Array.from(data.providers.values(), (provider) => ({
      id: provider.id,
      name: provider.name
    })).toSorted((a, b) => a.name.localeCompare(b.name));
    const state = create({
      initial: () => ({ providers: /* @__PURE__ */ new Map() }),
      editor: (editor) => ({
        add: (provider) => editor.providers.set(provider.id, provider),
        list: () => Array.from(editor.providers.values()),
        remove: (id) => editor.providers.delete(id),
        default: {
          get: () => editor.selection,
          set: (selection2) => editor.selection = selection2
        }
      }),
      notify: changes(providers, () => bus.publish(Event.Updated, {}).pipe(asVoid))
    });
    const requireProvider = (providers2, providerID) => {
      const provider = providers2.get(providerID);
      return provider ? succeed(provider) : fail(new ProviderNotFoundError({ providerID }));
    };
    const selection = fn("WebSearch.selection")(function* () {
      const data = state.get();
      if (data.selection === false || data.selection === "random" || data.selection && data.providers.has(data.selection))
        return data.selection;
      const stored = yield* kv.get(ProviderKey);
      const decoded = decodeUnknownOption(Selection)(stored);
      if (stored !== void 0 && isNone(decoded)) yield* kv.remove(ProviderKey);
      return getOrUndefined(decoded);
    });
    const randomProvider = (now, affinity, attempted) => {
      const providers2 = state.get().providers;
      cooldowns.forEach((cooldown, id) => {
        if (cooldown.until <= now || !providers2.has(id)) cooldowns.delete(id);
      });
      const current = affinity.provider === void 0 ? void 0 : providers2.get(affinity.provider);
      if (current && !cooldowns.has(current.id) && !attempted?.has(current.id)) return current;
      const available = Array.from(providers2.values()).filter(
        (provider2) => !cooldowns.has(provider2.id) && !attempted?.has(provider2.id)
      );
      const provider = available[Math.floor(Math.random() * available.length)];
      if (provider) affinity.provider = provider.id;
      return provider;
    };
    const defaultProvider = fn("WebSearch.default")(function* (choice) {
      if (choice === false) return yield* new DisabledError();
      if (choice === "random") {
        const active = preferred.get(void 0)?.provider;
        return (active === void 0 ? void 0 : state.get().providers.get(active)) ?? state.get().providers.values().next().value;
      }
      return choice ? state.get().providers.get(choice) : void 0;
    });
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      available: fn("WebSearch.available")(function* () {
        if (state.get().providers.size === 0) return false;
        return (yield* selection()) !== false;
      }),
      providers: fn("WebSearch.providers")(function* () {
        return providers(state.get());
      }),
      default: fn("WebSearch.defaultInfo")(function* () {
        const provider = yield* defaultProvider(yield* selection());
        return provider && { id: provider.id, name: provider.name };
      }),
      select: fn("WebSearch.select")(function* (selection2) {
        yield* kv.set(ProviderKey, selection2);
      }),
      query: fn("WebSearch.query")(function* (input, options) {
        const choice = input.providerID ? void 0 : yield* selection();
        let provider = input.providerID ? yield* requireProvider(state.get().providers, input.providerID) : yield* defaultProvider(choice);
        if (!provider) return yield* new ProviderRequiredError();
        const affinity = preferred.get(options?.sessionID) ?? { provider: void 0 };
        if (choice === "random") {
          preferred.set(options?.sessionID, affinity);
          provider = randomProvider(yield* currentTimeMillis, affinity) ?? provider;
        }
        const attempted = /* @__PURE__ */ new Set();
        while (true) {
          if (options?.onProvider) yield* options.onProvider({ id: provider.id, name: provider.name });
          let cooldown = choice === "random" ? cooldowns.get(provider.id) : void 0;
          if (!cooldown || cooldown.until <= (yield* currentTimeMillis)) {
            attempted.add(provider.id);
            const result$1 = yield* provider.execute({ query: input.query }).pipe(flatMap(decodeResults), result);
            if (result$1._tag === "Success") return new Response({ providerID: provider.id, results: result$1.success });
            const cause = result$1.failure;
            const error = new RequestError({ providerID: provider.id, cause });
            const now = yield* currentTimeMillis;
            const until = choice === "random" ? failoverUntil(cause, now) : void 0;
            if (until === void 0) return yield* error;
            cooldown = { until, error };
            cooldowns.set(provider.id, cooldown);
          }
          provider = randomProvider(yield* currentTimeMillis, affinity, attempted);
          if (!provider) return yield* cooldown.error;
        }
      })
    });
  })
);
const QUOTA_COOLDOWN = 15 * 6e4;
function failoverUntil(cause, now) {
  if (is(ToolError)(cause)) return now + QUOTA_COOLDOWN;
  if (!isHttpClientError(cause)) return;
  const status = cause.response?.status;
  if (status === 429) return now + cooldownMillis(cause.response?.headers["retry-after"], now);
  if (status === 402 || status === 432) return now + QUOTA_COOLDOWN;
}
function cooldownMillis(value, now) {
  if (!value?.trim()) return 6e4;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return seconds >= 0 ? seconds * 1e3 : 6e4;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - now) : 6e4;
}
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2]
});

export { DisabledError, Event, ID, Input, ProviderKey, ProviderNotFoundError, ProviderRequiredError, RequestError, Response, Result, Selection, Service, node };
