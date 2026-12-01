import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { key } from '../../integration/connection.mjs';
import { load, derive } from '../../modal/models.mjs';
import { ID, Service } from '../../provider.mjs';
import { Service as Service$1, fingerprint } from '../../shared-cache.mjs';
import { activeCredential } from './credential-settings.mjs';
import { start } from './refresh.mjs';
import { fn, undefined as undefined_, map, flatMap, fail, orElseSucceed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';

const providerID = ID.make("modal");
const ModalPlugin = define({
  id: "opencode.provider.modal",
  effect: fn(function* (ctx) {
    const providers = yield* Service;
    const cache = yield* Service$1;
    const http = yield* HttpClient;
    const discovered = yield* start({
      integrationID: "modal",
      initial: {},
      active: ctx.integration.connection.active("modal"),
      reload: ctx.provider.reload(),
      load: fn("ModalPlugin.load")(function* (_, options) {
        const { connection, credential } = yield* activeCredential(ctx, "modal");
        const apiKey = credential?.type === "key" ? credential.key : process.env.MODAL_PROXY_TOKEN;
        const provider = yield* providers.get(providerID);
        const baseURL = typeof provider?.settings?.baseURL === "string" ? provider.settings.baseURL : void 0;
        if (!apiKey || !baseURL) return { connection, value: {}, poll: Boolean(apiKey) };
        const models = yield* cache.get({
          key: modelsKey(connection, apiKey, baseURL),
          ...options,
          load: (connection ? ctx.integration.connection.resolve(connection) : undefined_).pipe(
            map(
              (current) => current?.type === "key" ? current.key : connection ? void 0 : process.env.MODAL_PROXY_TOKEN
            ),
            flatMap(
              (key) => key ? load(http, baseURL, key) : fail(new Error("Modal connection has no API key"))
            ),
            map((models2) => models2.toSorted((a, b) => a.id.localeCompare(b.id)))
          )
        }).pipe(orElseSucceed(() => void 0));
        return { connection, value: { baseURL, models, connection }, poll: true };
      })
    });
    yield* ctx.provider.transform((evt) => {
      const item = evt.get(providerID);
      const loaded = discovered.current;
      if (!item || !loaded.models || !loaded.baseURL) return;
      evt.add({
        info: item.provider,
        models: Array.from(
          derive(loaded.baseURL, loaded.models, Array.from(item.models.values())).values()
        ),
        sourceConnection: loaded.connection
      });
    });
  })
});
function modelsKey(connection, apiKey, baseURL) {
  const access = key(connection) ?? "env:MODAL_PROXY_TOKEN";
  return `modal:${access}:${fingerprint(apiKey)}:${baseURL.replace(/\/+$/, "")}`;
}

export { ModalPlugin };
