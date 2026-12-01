import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { Fields } from '../../../../schema/src/form.mjs';
import { Service, requireSuccess } from '../../../../util/src/process.mjs';
import { useragent } from '../../app.mjs';
import { Service as Service$1, ID as ID$1 } from '../../credential.mjs';
import { MethodID } from '../../integration.mjs';
import { key } from '../../integration/connection.mjs';
import { ID as ID$2 } from '../../model.mjs';
import { ID, Service as Service$2 } from '../../provider.mjs';
import { Service as Service$3, interval, fingerprint } from '../../shared-cache.mjs';
import { which } from '../../util/which.mjs';
import { configuredSettings } from './configured.mjs';
import { activeCredential } from './credential-settings.mjs';
import { onSwitch, switched } from './refresh.mjs';
import { decodeUnknownEffect, fromJsonString, Unknown, Struct, NonEmptyString, optional, Number as Number$1, Array as ArraySchema, decodeUnknownOption, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, flatMap, fail, timeout, succeed, tapError, sync, map, orElseSucceed, logWarning, void as void_, andThen, forkScoped, orDie, gen, catch as catch_, mapError, uninterruptible, suspend, sleep, forever } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { filterStatusOk, HttpClient } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { make as make$1, run, clear } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberHandle.mjs';
import { currentTimeMillis } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { post, schemaBodyJson, get, acceptJson, setHeader, bearerToken } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { schemaBodyJson as schemaBodyJson$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';
import { paginate, runCollect } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { getOrUndefined, fromNullishOr } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { equals } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Equal.mjs';
import { makeUnsafe } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { make as make$2 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';

const cognitiveScope = "https://cognitiveservices.azure.com/.default";
const foundryScope = "https://ai.azure.com/.default";
const managementScope = "https://management.azure.com/.default";
const methodID = MethodID.make("azure-cli");
const resourcePattern = /^[a-zA-Z0-9][a-zA-Z0-9-]*$/;
const decodeJSON = decodeUnknownEffect(fromJsonString(Unknown));
const decodeToken = decodeUnknownEffect(
  Struct({
    accessToken: NonEmptyString,
    expires_on: optional(Number$1),
    expiresOn: optional(NonEmptyString)
  })
);
const ResourceDeployments = Struct({ data: ArraySchema(Unknown) });
const decodeResourceDeployment = decodeUnknownOption(
  Struct({ id: NonEmptyString, model: NonEmptyString, status: String })
);
const ManagementDeployments = Struct({
  value: ArraySchema(Unknown),
  nextLink: optional(NonEmptyString)
});
const decodeManagementDeployment = decodeUnknownOption(
  Struct({
    name: NonEmptyString,
    properties: Struct({
      model: Struct({ name: NonEmptyString }),
      provisioningState: String
    })
  })
);
const ResourceQuery = Struct({ query: String });
const Resources = Struct({ data: ArraySchema(Struct({ id: NonEmptyString })) });
function make(endpoints = {
  resource: (name) => `https://${name}.openai.azure.com/openai`,
  management: "https://management.azure.com"
}) {
  return define({
    id: "opencode.provider.azure",
    effect: fn(function* (ctx) {
      const configured = yield* configuredSettings(ID.azure);
      const processes = yield* Service;
      const credentials = yield* Service$1;
      const providers = yield* Service$2;
      const cache = yield* Service$3;
      const http = filterStatusOk(yield* HttpClient);
      const tokens = /* @__PURE__ */ new Map();
      const resourceIDs = /* @__PURE__ */ new Map();
      const loading = makeUnsafe(1);
      const discovery = yield* make$1();
      const loaded = {};
      const command = (args) => processes.run(make$2("az", args, { extendEnv: true, stdin: "ignore" }), { timeout: "10 seconds" }).pipe(
        flatMap(requireSuccess),
        flatMap((result) => decodeJSON(result.stdout.toString("utf8")))
      );
      const token = fn("AzurePlugin.token")(function* (scope) {
        const now = yield* currentTimeMillis;
        const cached = tokens.get(scope);
        if (cached && cached.expires - now > 5 * 6e4) return cached;
        const result = yield* command(["account", "get-access-token", "--scope", scope, "--output", "json"]).pipe(
          flatMap(decodeToken)
        );
        const expires = result.expires_on !== void 0 ? result.expires_on * 1e3 : Date.parse(result.expiresOn ?? "");
        if (!Number.isFinite(expires))
          return yield* fail(new Error("Azure CLI returned an invalid token expiration"));
        const refreshed = { access: result.accessToken, expires };
        tokens.set(scope, refreshed);
        return refreshed;
      });
      const management = (request) => token(managementScope).pipe(
        flatMap(
          (current) => http.execute(
            request.pipe(
              bearerToken(current.access),
              acceptJson,
              setHeader("User-Agent", useragent(ctx.app))
            )
          )
        )
      );
      const available = Boolean(which("az"));
      const configuredResource = Boolean(resolveResourceName(configured) || typeof configured?.baseURL === "string");
      yield* ctx.integration.transform((editor) => {
        editor.method.update({
          integrationID: ID.azure,
          method: { type: "env", names: ["AZURE_API_KEY", "AZURE_COGNITIVE_SERVICES_API_KEY"] }
        });
        editor.method.update({
          integrationID: ID.azure,
          method: {
            type: "key",
            label: "API key",
            form: configuredResource ? void 0 : Fields.make([
              {
                type: "string",
                key: "resourceName",
                title: "Enter Azure Resource Name",
                placeholder: "e.g. my-models",
                required: true
              }
            ])
          }
        });
        if (!available) return;
        editor.method.update({
          integrationID: ID.azure,
          method: {
            id: methodID,
            type: "external",
            label: "Microsoft Entra ID (Azure CLI)",
            form: configuredResource ? void 0 : Fields.make([
              {
                type: "string",
                key: "resourceName",
                title: "Azure resource",
                placeholder: "e.g. my-models",
                required: true,
                pattern: resourcePattern.source,
                description: "Enter the name of your Azure OpenAI or AI Services resource."
              }
            ])
          }
        });
      });
      const load = fn("AzurePlugin.load")(function* () {
        const connection = yield* ctx.integration.connection.active(ID.azure);
        const stored = connection?.type === "credential" ? yield* credentials.get(ID$1.make(connection.id)) : void 0;
        return { connection, resource: credentialResource(stored?.value) };
      });
      const findResource = fn("AzurePlugin.findResource")(function* (resource) {
        const response = yield* post(
          `${endpoints.management}/providers/Microsoft.ResourceGraph/resources?api-version=2022-10-01`
        ).pipe(
          schemaBodyJson(ResourceQuery)({ query: resourceQuery(resource) }),
          flatMap(management),
          flatMap(schemaBodyJson$1(Resources)),
          timeout("10 seconds")
        );
        const id = response.data[0]?.id;
        if (!id) return yield* fail(new Error(`Azure resource "${resource}" was not found`));
        return id;
      });
      const managementDeployments = fn("AzurePlugin.managementDeployments")(function* (resource) {
        const key = resource.toLowerCase();
        const id = resourceIDs.get(key) ?? (yield* findResource(resource));
        resourceIDs.set(key, id);
        const origin = new URL(endpoints.management).origin;
        return yield* paginate(
          `${endpoints.management}${id}/deployments?api-version=2024-10-01`,
          (url) => management(get(url)).pipe(
            flatMap(schemaBodyJson$1(ManagementDeployments)),
            timeout("10 seconds"),
            flatMap(
              (response) => (
                // Every page carries the management token, so a page link must stay on the management endpoint.
                // https://learn.microsoft.com/rest/api/aiservices/accountmanagement/deployments/list
                response.nextLink !== void 0 && URL.parse(response.nextLink)?.origin !== origin ? fail(new Error("Azure returned a deployment page outside the management endpoint")) : succeed([
                  response.value.flatMap((raw) => {
                    const item = getOrUndefined(decodeManagementDeployment(raw));
                    return item?.properties.provisioningState === "Succeeded" ? [{ name: item.name, model: item.properties.model.name }] : [];
                  }),
                  fromNullishOr(response.nextLink)
                ])
              )
            )
          )
        ).pipe(
          runCollect,
          // A moved or recreated resource has a new ID, so the next discovery looks it up again.
          tapError(() => sync(() => resourceIDs.delete(key)))
        );
      });
      const resourceDeployments = fn("AzurePlugin.resourceDeployments")(function* (url, credential) {
        return yield* http.execute(
          get(url).pipe(
            acceptJson,
            setHeader("User-Agent", useragent(ctx.app)),
            credential.type === "key" ? setHeader("api-key", credential.key) : bearerToken((yield* token(cognitiveScope)).access)
          )
        ).pipe(
          flatMap(schemaBodyJson$1(ResourceDeployments)),
          timeout("10 seconds"),
          map(
            (response) => response.data.flatMap((raw) => {
              const item = getOrUndefined(decodeResourceDeployment(raw));
              return item?.status === "succeeded" ? [{ name: item.id, model: item.model }] : [];
            })
          )
        );
      });
      const deployments = (url, resource, credential) => credential.type === "external" ? managementDeployments(resource).pipe(
        catch_((error) => resourceDeployments(url, credential).pipe(mapError(() => error)))
      ) : resourceDeployments(url, credential);
      const discover = fn("AzurePlugin.discover")(function* (options) {
        const connection = loaded.connection;
        const settings = (yield* providers.get(ID.azure))?.settings;
        const name = loaded.resource ?? resolveResourceName(settings);
        const url = connection && name !== void 0 && resourcePattern.test(name) && typeof settings?.baseURL !== "string" ? `${endpoints.resource(name)}/deployments?api-version=2022-12-01` : void 0;
        if (loaded.connection !== connection) return;
        if (loaded.url !== url) {
          loaded.url = url;
          if (loaded.deployments) {
            loaded.deployments = void 0;
            yield* ctx.model.reload();
          }
        }
        if (!connection || !name || !url) return;
        const credential = yield* ctx.integration.connection.resolve(connection).pipe(orElseSucceed(() => void 0));
        if (!usable(credential)) return;
        const found = yield* cache.get({
          key: deploymentsKey(connection, credential, url),
          ...options,
          load: ctx.integration.connection.resolve(connection).pipe(
            flatMap(
              (current) => usable(current) ? deployments(url, name, current) : fail(new Error("Azure connection has no usable credential"))
            ),
            // Azure promises no order; normalize it so a reordered response does not rebuild the model list.
            map((list) => list.toSorted((a, b) => a.name.localeCompare(b.name)))
          )
        }).pipe(orElseSucceed(() => void 0));
        return found && { connection, found };
      });
      const apply = (next) => next ? loading.withPermit(publish(next.connection, next.found)).pipe(uninterruptible) : void_;
      const publish = fn("AzurePlugin.publish")(function* (connection, found) {
        if (loaded.connection !== connection || key(connection) !== key(yield* ctx.integration.connection.active(ID.azure)))
          return;
        if (equals(found, loaded.deployments)) return;
        const catalog = new Map(
          Array.from((yield* providers.snapshot()).records.get(ID.azure)?.models.keys() ?? [], (id) => [
            id.toLowerCase(),
            id
          ])
        );
        const unmatched = found.filter((deployment) => !catalogModel(catalog, deployment));
        if (unmatched.length > 0)
          yield* logWarning("Azure deployments of models outside the catalog need explicit configuration", {
            deployments: unmatched.map((deployment) => deployment.name)
          });
        loaded.deployments = found;
        yield* ctx.model.reload();
      });
      const refresh = discover({}).pipe(flatMap(apply));
      const resourceFor = (provider) => provider.id === ID.azure ? loaded.resource ?? resolveResourceName(provider.settings) : resolveResourceName(provider.settings, loaded.resource);
      Object.assign(loaded, yield* load());
      yield* ctx.provider.transform((evt) => {
        for (const item2 of evt.list()) {
          if (!azureProvider(item2.provider)) continue;
          const resourceName = resourceFor(item2.provider);
          const websocket = responsesWebSocketCapable(item2.provider);
          if (!resourceName && !websocket) continue;
          evt.update(item2.provider.id, (provider) => {
            provider.settings = {
              ...provider.settings,
              ...resourceName === void 0 ? {} : { resourceName },
              ...websocket ? { transport: provider.settings?.transport ?? "websocket" } : {},
              ...resourceName !== void 0 && typeof provider.settings?.baseURL === "string" ? { baseURL: expandResourceName(provider.settings.baseURL, resourceName) } : {}
            };
          });
        }
        const item = evt.get(ID.azure);
        if (!item) return;
        evt.add({
          info: item.provider,
          models: Array.from(item.models.values()),
          sourceConnection: loaded.connection
        });
      });
      yield* ctx.model.transform((models) => {
        for (const item of models.provider.list()) {
          if (!azureProvider(item.provider)) continue;
          const resourceName = resourceFor(item.provider);
          if (!resourceName) continue;
          for (const model of item.models.values()) {
            if (typeof model.settings?.baseURL !== "string") continue;
            const baseURL = expandResourceName(
              model.settings.baseURL,
              resolveResourceName(model.settings, resourceName) ?? resourceName
            );
            if (baseURL === model.settings.baseURL) continue;
            models.update(item.provider.id, model.id, (draft) => {
              if (typeof draft.settings?.baseURL === "string") draft.settings.baseURL = baseURL;
            });
          }
        }
        if (!loaded.deployments) return;
        const catalog = models.list(ID.azure);
        const deployed = deployedModels(loaded.deployments, catalog);
        for (const model of catalog) {
          if (!deployed.has(model.id)) models.remove(ID.azure, model.id);
        }
        for (const [id, model] of deployed) {
          models.update(ID.azure, id, (draft) => Object.assign(draft, model));
        }
      });
      const polling = yield* make$1();
      const syncPolling = suspend(
        () => loaded.connection ? run(
          polling,
          sleep(interval).pipe(
            andThen(run(discovery, refresh, { onlyIfMissing: true })),
            forever
          ),
          { onlyIfMissing: true }
        ) : clear(polling)
      );
      const rebind = () => loading.withPermit(
        gen(function* () {
          const current = yield* load();
          const unchanged = key(current.connection) === key(loaded.connection) && current.resource === loaded.resource;
          if (!unchanged) {
            Object.assign(loaded, current, { url: void 0, deployments: void 0 });
            yield* ctx.provider.reload();
          }
          yield* syncPolling;
        })
      );
      yield* onSwitch(
        "azure",
        rebind().pipe(andThen(run(discovery, switched(discover, apply))))
      );
      yield* loading.withPermit(syncPolling);
      yield* rebind().pipe(andThen(run(discovery, refresh)), forkScoped);
      const bearer = fn("AzurePlugin.bearer")(function* (url) {
        const { credential } = yield* activeCredential(ctx, ID.azure);
        if (credential?.type !== "external" || credential.methodID !== methodID) return;
        const target = new URL(url);
        const scope = target.hostname.endsWith(".services.ai.azure.com") && !target.pathname.startsWith("/models") ? foundryScope : cognitiveScope;
        const current = yield* token(scope).pipe(orDie);
        return `Bearer ${current.access}`;
      });
      yield* ctx.session.hook(
        "http.request",
        (evt) => gen(function* () {
          const authorization = yield* bearer(evt.request.url);
          if (!authorization) return;
          evt.request.headers.delete("api-key");
          evt.request.headers.delete("x-api-key");
          evt.request.headers.set("authorization", authorization);
          evt.request.headers.set("user-agent", useragent(ctx.app));
        }),
        { providerID: ID.azure }
      );
      yield* ctx.session.hook(
        "experimental.ws.handshake",
        (evt) => gen(function* () {
          const authorization = yield* bearer(evt.url);
          if (!authorization) return;
          delete evt.headers["api-key"];
          delete evt.headers["x-api-key"];
          evt.headers.authorization = authorization;
          evt.headers["user-agent"] = useragent(ctx.app);
        }),
        { providerID: ID.azure }
      );
    })
  });
}
const AzurePlugin = make();
function deploymentsKey(connection, credential, url) {
  const access = credential.type === "key" ? `:${fingerprint(credential.key)}` : "";
  return `azure:${key(connection)}${access}:${url}`;
}
function resolveResourceName(settings, fallback) {
  const configured = settings?.resourceName;
  if (typeof configured === "string" && configured.trim() !== "") return configured;
  return fallback ?? process.env.AZURE_RESOURCE_NAME ?? process.env.AZURE_COGNITIVE_SERVICES_RESOURCE_NAME;
}
function expandResourceName(baseURL, resourceName) {
  return baseURL.replaceAll("${AZURE_RESOURCE_NAME}", resourceName).replaceAll("${AZURE_COGNITIVE_SERVICES_RESOURCE_NAME}", resourceName);
}
function azureProvider(provider) {
  return provider.id === ID.azure || provider.package.startsWith("@opencode/ai/providers/azure/");
}
function usable(credential) {
  return credential?.type === "key" || credential?.type === "external" && credential.methodID === methodID;
}
function credentialResource(credential) {
  const resource = credential?.type === "key" || credential?.type === "external" && credential.methodID === methodID ? credential.metadata?.resourceName : void 0;
  return typeof resource === "string" && resource.trim() !== "" ? resource : void 0;
}
function resourceQuery(resource) {
  return [
    "resources",
    "| where type =~ 'microsoft.cognitiveservices/accounts' and kind in~ ('AIServices', 'OpenAI')",
    // The custom subdomain is the resource name of every endpoint, and Entra ID authentication requires one.
    // Subdomains are globally unique, so a name matches at most one resource.
    // https://learn.microsoft.com/azure/ai-services/cognitive-services-custom-subdomains
    "| extend resourceName = tostring(properties.customSubDomainName)",
    `| where resourceName =~ '${resource}'`,
    "| project id",
    "| take 1"
  ].join(" ");
}
function deployedModels(deployments, catalog) {
  const models = new Map(catalog.map((model) => [model.id.toLowerCase(), model]));
  return new Map(
    deployments.flatMap((deployment) => {
      const model = catalogModel(models, deployment);
      if (!model) return [];
      const id = ID$2.make(deployment.name.toLowerCase());
      const info = {
        ...structuredClone(model),
        id,
        modelID: ID$2.make(deployment.name),
        name: id === model.id.toLowerCase() ? model.name : `${model.name} (${deployment.name})`
      };
      return [[id, info]];
    })
  );
}
function catalogModel(models, deployment) {
  return models.get(deployment.model.toLowerCase()) ?? models.get(deployment.name.toLowerCase());
}
function responsesWebSocketCapable(provider) {
  if (provider.package !== "@opencode/ai/providers/azure/responses") return false;
  const settings = provider.settings;
  if (settings?.useDeploymentBasedUrls === true) return false;
  if (settings?.apiVersion !== void 0 && settings.apiVersion !== "v1") return false;
  if (typeof settings?.baseURL !== "string") return true;
  return /^https:\/\/[^/]+\.openai\.azure\.com(?:\/|$)/i.test(settings.baseURL);
}

export { AzurePlugin, make };
