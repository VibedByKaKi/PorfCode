import path__default from 'node:path';
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { FSUtil } from '../../../../util/src/fs-util.mjs';
import { Path } from '../../../../util/src/global.mjs';
import { Service as Service$1 } from '../../bus.mjs';
import { Service, ID as ID$1, Event } from '../../credential.mjs';
import { ID } from '../../provider.mjs';
import { configuredSettings } from './configured.mjs';
import { decodeUnknownOption, fromJsonString, Struct, optional, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, orElseSucceed, forEach, gen, forkScoped } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { runForEach } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const ADC_METHOD = "google-adc";
const decodeADCFile = decodeUnknownOption(
  fromJsonString(Struct({ quota_project_id: optional(String) }))
);
function resolveProject(options) {
  const project = options.project ?? process.env.GOOGLE_VERTEX_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT ?? process.env.GCP_PROJECT ?? process.env.GCLOUD_PROJECT;
  return typeof project === "string" ? project : void 0;
}
function resolveLocation(options) {
  const location = options.location ?? process.env.GOOGLE_VERTEX_LOCATION ?? process.env.GOOGLE_CLOUD_LOCATION ?? process.env.VERTEX_LOCATION;
  return typeof location === "string" ? location : void 0;
}
function vertexEndpoint(location) {
  if (location === "global") return "aiplatform.googleapis.com";
  if (location === "eu" || location === "us") return `aiplatform.${location}.rep.googleapis.com`;
  return `${location}-aiplatform.googleapis.com`;
}
function replaceVertexVars(value, project, location) {
  return value.replaceAll("${GOOGLE_VERTEX_PROJECT}", project ?? "${GOOGLE_VERTEX_PROJECT}").replaceAll("${GOOGLE_VERTEX_LOCATION}", location).replaceAll("${GOOGLE_VERTEX_ENDPOINT}", vertexEndpoint(location));
}
const GoogleVertexPlugin = define({
  id: "opencode.provider.google.vertex",
  effect: fn(function* (ctx) {
    const fs = yield* FSUtil.Service;
    const credentials = yield* Service;
    const bus = yield* Service$1;
    const read = (file) => fs.readFileStringSafe(file).pipe(orElseSucceed(() => void 0));
    const gcloud = (process.env.CLOUDSDK_CONFIG ? process.env.CLOUDSDK_CONFIG === "~" ? Path.home : process.env.CLOUDSDK_CONFIG.startsWith("~/") ? path__default.join(Path.home, process.env.CLOUDSDK_CONFIG.slice(2)) : process.env.CLOUDSDK_CONFIG : void 0) ?? (process.platform === "win32" && process.env.APPDATA ? path__default.join(process.env.APPDATA, "gcloud") : path__default.join(Path.home, ".config", "gcloud"));
    const active = `config_${(yield* read(path__default.join(gcloud, "active_config")))?.trim() || "default"}`;
    const configs = (yield* fs.readDirectory(path__default.join(gcloud, "configurations")).pipe(orElseSucceed(() => []))).filter((name) => name.startsWith("config_")).toSorted((a, b) => Number(b === active) - Number(a === active) || a.localeCompare(b));
    const contents = yield* forEach(configs, (name) => read(path__default.join(gcloud, "configurations", name)));
    const adcFile = yield* read(path__default.join(gcloud, "application_default_credentials.json"));
    const configured = (yield* configuredSettings(ID.googleVertex)) ?? {};
    const projects = Array.from(
      new Set(
        [
          resolveProject(configured),
          ...contents.map((content) => content?.match(/^project\s*=\s*(\S+)/m)?.[1]),
          getOrUndefined(decodeADCFile(adcFile ?? ""))?.quota_project_id
        ].filter((project) => Boolean(project))
      )
    );
    const locations = Array.from(
      /* @__PURE__ */ new Set([
        resolveLocation(configured) ?? "global",
        "global",
        "us",
        "eu",
        ...contents.flatMap(
          (content) => Array.from((content ?? "").matchAll(/^region\s*=\s*(\S+)/gm), (match) => match[1])
        )
      ])
    );
    const load = fn("GoogleVertexPlugin.load")(function* () {
      const connection = yield* ctx.integration.connection.active(ID.googleVertex);
      const stored = connection?.type === "credential" ? yield* credentials.get(ID$1.make(connection.id)) : void 0;
      if (stored?.value.type !== "external" || stored.value.methodID !== ADC_METHOD) return {};
      return { project: stored.value.metadata?.project, location: stored.value.metadata?.location };
    });
    const selected = { settings: yield* load() };
    const settingsFor = (provider) => ({
      ...provider.settings,
      ...(provider.integrationID ?? provider.id) === ID.googleVertex ? selected.settings : {}
    });
    yield* ctx.integration.transform((editor) => {
      editor.method.update({
        integrationID: ID.googleVertex,
        method: { type: "env", names: ["GOOGLE_VERTEX_API_KEY"] }
      });
      editor.method.update({
        integrationID: ID.googleVertex,
        method: {
          id: ADC_METHOD,
          type: "external",
          label: "Google Cloud credentials (gcloud auth or environment)",
          form: [
            {
              key: "project",
              type: "string",
              title: "Google Cloud project",
              description: projects.length ? `Found ${projects.length} project${projects.length === 1 ? "" : "s"} in your gcloud configuration.` : "No projects found in your gcloud configuration.",
              required: true,
              minLength: 1,
              pattern: "\\S",
              placeholder: "Project ID",
              custom: true,
              default: projects[0],
              options: projects.map((project) => ({ value: project, label: project }))
            },
            {
              key: "location",
              type: "string",
              title: "Location",
              description: "global serves the most models. Use us, eu, or a single region for data residency or regional quota.",
              required: true,
              minLength: 1,
              pattern: "\\S",
              placeholder: "Location",
              custom: true,
              default: locations[0],
              options: locations.map((location) => ({ value: location, label: location }))
            }
          ]
        }
      });
    });
    yield* ctx.provider.transform((evt) => {
      for (const item of evt.list()) {
        if (!item.provider.package.startsWith("@opencode/ai/providers/google-vertex") && !(item.provider.id === ID.googleVertex && item.provider.package === "@opencode/ai/providers/openai-compatible"))
          continue;
        const settings = settingsFor(item.provider);
        const project = resolveProject(settings);
        const location = resolveLocation(settings) ?? "global";
        evt.update(item.provider.id, (provider) => {
          if (project && provider.activation === "auto") provider.activation = "enabled";
          provider.settings = {
            ...settingsFor(provider),
            ...project ? { project } : {},
            location,
            ...typeof provider.settings?.baseURL === "string" ? { baseURL: replaceVertexVars(provider.settings.baseURL, project, location) } : {}
          };
        });
      }
    });
    yield* ctx.model.transform((models) => {
      for (const item of models.provider.list()) {
        if (!item.provider.package.startsWith("@opencode/ai/providers/google-vertex") && !(item.provider.id === ID.googleVertex && item.provider.package === "@opencode/ai/providers/openai-compatible"))
          continue;
        const settings = settingsFor(item.provider);
        const project = resolveProject(settings);
        const location = resolveLocation(settings) ?? "global";
        for (const model of models.list(item.provider.id)) {
          if (typeof model.settings?.baseURL !== "string") continue;
          const baseURL = replaceVertexVars(model.settings.baseURL, project, location);
          models.update(item.provider.id, model.id, (draft) => {
            draft.settings = {
              ...draft.settings,
              baseURL
            };
          });
        }
      }
    });
    yield* bus.subscribe([Event.Updated, Event.Switched]).pipe(
      runForEach(
        () => gen(function* () {
          const next = yield* load();
          if (JSON.stringify(next) === JSON.stringify(selected.settings)) return;
          selected.settings = next;
          yield* ctx.provider.reload();
          yield* ctx.model.reload();
        })
      ),
      forkScoped({ startImmediately: true })
    );
  })
});

export { GoogleVertexPlugin };
