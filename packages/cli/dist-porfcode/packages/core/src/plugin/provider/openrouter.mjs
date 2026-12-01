import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { useragent } from '../../app.mjs';
import { Service as Service$1 } from '../../config.mjs';
import { ID } from '../../integration.mjs';
import { key } from '../../integration/connection.mjs';
import { Service, ID as ID$1 } from '../../provider.mjs';
import { Service as Service$2, fingerprint } from '../../shared-cache.mjs';
import { foldSettings } from './configured.mjs';
import { activeCredential } from './credential-settings.mjs';
import { start } from './refresh.mjs';
import { Struct, Array as ArraySchema, Unknown, decodeUnknownOption, NonEmptyString } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, serviceOption, fnUntraced, orElseSucceed, gen, forkScoped, flatMap, map, timeout } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { filterStatusOk, HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { isSome, getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { runForEach } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { get, acceptJson, bearerToken, setHeaders } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { schemaBodyJson } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';

const integrationID = ID.make("openrouter");
const openrouterPackage = "@opencode/ai/providers/openrouter";
const defaultBaseURL = "https://openrouter.ai/api/v1";
const referer = { "HTTP-Referer": "https://opencode.ai/", "X-Title": "opencode" };
const UserModelsResponse = Struct({ data: ArraySchema(Unknown) });
const decodeUserModel = decodeUnknownOption(Struct({ id: NonEmptyString }));
const OpenRouterPlugin = define({
  id: "opencode.provider.openrouter",
  effect: fn(function* (ctx) {
    const providers = yield* Service;
    const config = yield* serviceOption(Service$1);
    const cache = yield* Service$2;
    const http = filterStatusOk(yield* HttpClient);
    const readSettings = fnUntraced(function* () {
      const current = (yield* providers.get(ID$1.openrouter))?.settings;
      const entries = isSome(config) ? yield* config.value.entries() : [];
      return foldSettings(entries, ID$1.openrouter, current);
    });
    const discovered = yield* start({
      integrationID,
      initial: void 0,
      active: ctx.integration.connection.active(integrationID),
      reload: ctx.model.reload(),
      load: fn("OpenRouterPlugin.load")(function* (_, options) {
        const { connection, credential } = yield* activeCredential(ctx, integrationID);
        const settings = yield* readSettings();
        const apiKey = credential?.type === "key" ? credential.key : configuredAPIKey(settings);
        if (!apiKey) return { connection, value: void 0, poll: false };
        const baseURL = resolveBaseURL(settings?.baseURL);
        if (!baseURL) return { connection, value: void 0, poll: false };
        const allowed = yield* cache.get({
          key: modelsKey(connection, apiKey, baseURL),
          ...options,
          load: fetchUserModels(http, baseURL, apiKey, ctx.app)
        }).pipe(orElseSucceed(() => void 0));
        return { connection, value: allowed, poll: true };
      })
    });
    const configState = { key: configKey(yield* readSettings()) };
    yield* ctx.event.subscribe({ types: ["config.updated"] }).pipe(
      runForEach(
        () => gen(function* () {
          const next = configKey(yield* readSettings());
          if (next === configState.key) return;
          configState.key = next;
          yield* discovered.refresh;
        })
      ),
      forkScoped({ startImmediately: true })
    );
    yield* ctx.provider.transform((evt) => {
      for (const item of evt.list()) {
        if (item.provider.package !== openrouterPackage) continue;
        evt.update(item.provider.id, (provider) => {
          provider.headers = { ...provider.headers, ...referer };
        });
      }
    });
    yield* ctx.model.transform((models) => {
      const allowed = discovered.current;
      if (!allowed) return;
      for (const model of models.provider.get(ID$1.openrouter)?.models.values() ?? []) {
        if (!allowed.has(model.modelID ?? model.id)) models.remove(ID$1.openrouter, model.id);
      }
    });
  })
});
function fetchUserModels(http, baseURL, apiKey, app) {
  return http.execute(
    get(`${baseURL}/models/user?output_modalities=all`).pipe(
      acceptJson,
      bearerToken(apiKey),
      setHeaders({
        ...referer,
        "User-Agent": useragent(app)
      })
    )
  ).pipe(
    flatMap(schemaBodyJson(UserModelsResponse)),
    // Decode each item tolerantly so one malformed entry cannot discard the whole list.
    map(
      (response) => new Set(
        response.data.flatMap((raw) => {
          const model = getOrUndefined(decodeUserModel(raw));
          return model ? [model.id] : [];
        })
      )
    ),
    timeout("10 seconds")
  );
}
function modelsKey(connection, apiKey, baseURL) {
  const access = key(connection) ?? "settings";
  return `openrouter:${access}:${fingerprint(apiKey)}:${baseURL}`;
}
function configuredAPIKey(settings) {
  return typeof settings?.apiKey === "string" && settings.apiKey !== "" ? settings.apiKey : void 0;
}
function resolveBaseURL(input) {
  if (typeof input !== "string" || input.trim() === "") return defaultBaseURL;
  const trimmed = input.trim().replace(/\/+$/, "");
  const parsed = URL.parse(trimmed);
  if (!parsed || parsed.protocol !== "http:" && parsed.protocol !== "https:") return void 0;
  return trimmed;
}
function configKey(settings) {
  const apiKey = configuredAPIKey(settings);
  return `${resolveBaseURL(settings?.baseURL) ?? ""}:${apiKey ? fingerprint(apiKey) : ""}`;
}

export { OpenRouterPlugin };
