import * as Voice from "./voice.mjs";
import '../../ai/src/decision.mjs';
import '../../ai/src/embedding.mjs';
import '../../ai/src/image.mjs';
import '../../ai/src/route/media.mjs';
import '../../ai/src/schema/ids.mjs';
import '../../ai/src/schema/options.mjs';
import '../../ai/src/schema/messages.mjs';
import '../../ai/src/schema/events.mjs';
import '../../ai/src/schema/errors.mjs';
import '../../ai/src/route/client.mjs';
import '../../ai/src/utils/json.mjs';
import '../../ai/src/protocols/shared.mjs';
import '../../ai/src/speech.mjs';
import '../../ai/src/transcription.mjs';
import '../../ai/src/video.mjs';
import '../../ai/src/ai.mjs';
import '../../ai/src/route/executor.mjs';
import '../../ai/src/media.mjs';
import '../../ai/src/generation.mjs';
import '../../ai/src/provider-error.mjs';
import '../../ai/src/experimental/extraction.mjs';
import { Realtime } from '../../ai/src/experimental/realtime.mjs';
import '../../ai/src/route/transport/websocket.mjs';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import './credential.mjs';
import { requestExecutor } from './effect/app-node-platform.mjs';
import { node as node$4, Service as Service$5 } from './flag.mjs';
import { node as node$1, Service as Service$2, ID } from './integration.mjs';
import { node as node$2, Service as Service$3 } from './model.mjs';
import { node as node$3, Service as Service$4 } from './models-dev.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, serviceOption, fnUntraced, forEach, map, fn, mapError, provideService } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$1 } from '../../ai/src/route/executor-service.mjs';
import { isSome } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { Service as Service$6 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { TaggedError, String, optional } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Redacted.mjs';

class InvalidRequestError extends TaggedError()("Voice.InvalidRequestError", {
  message: String
}) {
}
class UnavailableError extends TaggedError()("Voice.UnavailableError", {
  message: String,
  service: optional(String)
}) {
}
class Service extends Service$6()("@opencode/Voice") {
}
const layer = effect(
  Service,
  gen(function* () {
    const executor = yield* Service$1;
    const integrations = yield* Service$2;
    const modelService = yield* Service$3;
    const modelsDev = yield* Service$4;
    const flags = yield* serviceOption(Service$5);
    const findConnection = (provider, methods = ["key"]) => integrations.get(ID.make(provider)).pipe(
      map((info) => info?.connections.find((item) => item.type === "env" || methods.includes(item.method)))
    );
    const source = fnUntraced(function* (engine) {
      const connection = yield* findConnection(engine.provider);
      if (connection) return { provider: engine.provider, connection };
      if (engine.id !== "openai-live") return void 0;
      const hosted = yield* findConnection(openCodeLive.provider, ["key", "oauth"]);
      return hosted && { provider: openCodeLive.provider, connection: hosted };
    });
    const offered = fnUntraced(function* () {
      const catalog = yield* modelsDev.get(isSome(flags) && flags.value.current().model_speeds.enabled);
      const realtime = yield* modelService.available(["realtime"]);
      const lists = yield* forEach(
        Realtime.engines,
        (engine) => source(engine).pipe(
          map((found) => {
            const provider = found?.provider ?? engine.provider;
            const voices = (catalog.find((item) => item.info.id === provider)?.voices ?? []).filter(
              (voice) => voice.api === engine.api
            );
            const offer = (info, model) => ({
              engine,
              found,
              model,
              info: { ...info, engine: engine.id, provider, transports: engine.transports, available: !!found }
            });
            if (!found)
              return voices.toSorted((a, b) => b.releaseDate.localeCompare(a.releaseDate)).map((voice) => offer({ model: voice.id, name: voice.name }));
            return realtime.filter((model) => model.providerID === provider && voices.some((voice) => voice.id === model.modelID)).map((model) => offer({ model: model.id, name: model.name }, model));
          })
        )
      );
      return lists.flat();
    });
    const models = fn("Voice.models")(function* () {
      const list = (yield* offered()).map((item) => item.info);
      const first = list.find((item) => item.available)?.model;
      return first ? { models: list, default: first } : { models: list };
    });
    const session = fn("Voice.session")(function* (input) {
      const list = yield* offered();
      const offer = list.find((item) => item.info.model === input.model);
      if (!offer)
        return yield* new InvalidRequestError({
          message: `Unsupported voice model: ${input.model}. This server lists ${list.map((item) => item.info.model).join(", ") || "none"}.`
        });
      const engine = offer.engine;
      const found = offer.found;
      const credential = found ? yield* integrations.connection.resolve(found.connection).pipe(mapError((error) => new UnavailableError({ service: found.provider, message: error.message }))) : void 0;
      const access = found && credential && sessionAccess(found.provider, credential, offer.model);
      if (found === void 0 || access === void 0)
        return yield* new UnavailableError({
          service: engine.provider,
          message: engine.id === "openai-live" ? missingLiveKeyMessage : missingKeyMessage[engine.provider]
        });
      return yield* Realtime.connect({
        engine,
        model: offer.model?.modelID ?? input.model,
        session: input.session,
        transport: input.transport,
        ...access
      }).pipe(
        provideService(Service$1, executor),
        mapError(
          (error) => error.reason._tag === "InvalidRequest" || error.reason._tag === "UnsupportedOperation" ? new InvalidRequestError({ message: error.message }) : new UnavailableError({ message: error.message, service: found.provider })
        )
      );
    });
    return Service.of({ models, session });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4, requestExecutor]
});
const openCodeLive = { provider: "opencode" };
const sessionAccess = (provider, credential, model) => {
  if (provider !== openCodeLive.provider)
    return credential.type === "key" ? { apiKey: make(credential.key) } : void 0;
  const baseURL = model?.settings?.baseURL;
  if (credential.type === "external" || typeof baseURL !== "string") return void 0;
  const orgID = credential.metadata?.orgID;
  return {
    apiKey: make(credential.type === "oauth" ? credential.access : credential.key),
    baseURL,
    ...typeof orgID === "string" ? { headers: { "x-opencode-org-id": orgID } } : {}
  };
};
const missingLiveKeyMessage = "GPT-Live needs an OpenAI API key (a stored key or OPENAI_API_KEY) or an OpenCode Console connection on the server. ChatGPT sign-in can't start voice sessions.";
const missingKeyMessage = {
  openai: "Voice needs an OpenAI API key on the server (a stored key or OPENAI_API_KEY). ChatGPT sign-in can't start voice sessions.",
  xai: "Voice needs an xAI API key on the server (a stored key or XAI_API_KEY).",
  google: "Voice needs a Google API key on the server (a stored key, GEMINI_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY, or GOOGLE_API_KEY)."
};

export { InvalidRequestError, Service, UnavailableError, layer, node };
