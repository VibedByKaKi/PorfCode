import * as Generate from "./generate.mjs";
import { ai } from '../../ai/src/effect.mjs';
import { USD } from '../../schema/src/money.mjs';
import { SessionID } from '../../schema/src/session-id.mjs';
import { LLMClient } from '../../ai/src/route/client.mjs';
import '../../ai/src/route/executor.mjs';
import '../../ai/src/schema/ids.mjs';
import '../../ai/src/schema/options.mjs';
import { Message } from '../../ai/src/schema/messages.mjs';
import '../../ai/src/schema/events.mjs';
import '../../ai/src/schema/errors.mjs';
import '../../ai/src/route/media.mjs';
import { base64, image } from '../../ai/src/media.mjs';
import '../../ai/src/protocols/shared.mjs';
import '../../ai/src/route/transport/websocket.mjs';
import '../../ai/src/provider-error.mjs';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { llmClient, requestExecutor } from './effect/app-node-platform.mjs';
import './integration.mjs';
import { node as node$1, Service as Service$2 } from './model-resolver.mjs';
import { node as node$2, Service as Service$3 } from './model.mjs';
import { retryOneShot } from './model-retry.mjs';
import '../../ai/src/image.mjs';
import '../../ai/src/video.mjs';
import '../../ai/src/decision.mjs';
import '../../ai/src/embedding.mjs';
import { absurd } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Function.mjs';
import { TaggedError, String, optional, Int, Literals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect, provide } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, mapError, fnUntraced, provideService, forEach, flatMap, map, catchTag } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$4 } from '../../ai/src/route/executor-service.mjs';
import { Service as Service$5, layer as layer$1 } from '../../ai/src/ai.mjs';
import { provideService as provideService$1, mapError as mapError$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

function videoInput(input) {
  return {
    ...input,
    start: input.start && image(base64(input.start.data, input.start.mime)),
    end: input.end && image(base64(input.end.data, input.end.mime)),
    references: input.references?.map((file) => base64(file.data, file.mime))
  };
}
class UnavailableError extends TaggedError()("Generate.UnavailableError", {
  message: String,
  service: optional(String)
}) {
}
class ModelNotFoundError extends TaggedError()("Generate.ModelNotFoundError", {
  providerID: String,
  modelID: String,
  message: String
}) {
}
class UnsupportedModelError extends TaggedError()(
  "Generate.UnsupportedModelError",
  {
    providerID: String,
    modelID: String,
    capability: String,
    message: String
  }
) {
}
class InvalidRequestError extends TaggedError()("Generate.InvalidRequestError", {
  message: String,
  field: optional(String)
}) {
}
const ProviderFailure = Literals([
  "authentication",
  "rate_limit",
  "content_filter",
  "invalid_request",
  "overloaded",
  "provider"
]);
class ProviderRequestError extends TaggedError()("Generate.ProviderRequestError", {
  providerID: String,
  reason: ProviderFailure,
  message: String,
  status: optional(Int),
  retryAfterMs: optional(Int)
}) {
}
class Service extends Service$1()("@opencode/Generate") {
}
const layer = effect(
  Service,
  gen(function* () {
    const llm = yield* LLMClient.Service;
    const resolver = yield* Service$2;
    const models = yield* Service$3;
    const executor = yield* Service$4;
    const media = yield* Service$5;
    const runText = fn("Generate.text")(function* (input) {
      const resolved = yield* resolver.resolve(input.model).pipe(mapError((error) => resolutionError(input.model, "chat", error)));
      if (!resolved && input.model) return yield* missing(input.model, "chat");
      if (!resolved)
        return yield* new UnavailableError({ message: "No model specified and no supported model is available" });
      const response = yield* llm.generate(
        ai.request({
          model: resolved.model,
          prompt: input.prompt,
          // Gateways require session attribution even for a stateless call; no Session is stored.
          http: { headers: { "x-opencode-session": SessionID.create() } }
        })
      ).pipe(
        retryOneShot,
        mapError((error) => providerError(resolved.ref, error))
      );
      return Message.text(response.message);
    });
    const missing = fnUntraced(function* (ref, type) {
      const other = (yield* models.available(["chat", "image", "video", "decision"])).find(
        (model) => model.providerID === ref.providerID && model.id === ref.id
      );
      if (other)
        return yield* new UnsupportedModelError({
          providerID: ref.providerID,
          modelID: ref.id,
          capability: type,
          message: `${ref.providerID}/${ref.id} is a ${other.type ?? "chat"} model, not a ${type} model`
        });
      return yield* new ModelNotFoundError({
        providerID: ref.providerID,
        modelID: ref.id,
        message: `Model not found: ${ref.providerID}/${ref.id}`
      });
    });
    const image = fn("Generate.image")(function* (input) {
      const model = yield* resolver.resolveImage(input.model).pipe(mapError((error) => resolutionError(input.model, "image", error)));
      if (!model) return yield* missing(input.model, "image");
      const response = yield* ai.image.generate({
        model,
        prompt: input.prompt,
        images: input.images?.map((file) => base64(file.data, file.mime)),
        n: input.n,
        aspect: input.aspect,
        resolution: input.resolution
      }).pipe(
        provideService(Service$5, media),
        retryOneShot,
        mapError((error) => providerError(input.model, error))
      );
      const outputs = yield* forEach(
        response.images,
        (asset) => asset.materialize().pipe(
          flatMap(
            (image2) => image2.base64().pipe(map((data) => ({ type: "image", data, mime: image2.mediaType })))
          ),
          provideService(Service$4, executor),
          mapError((error) => providerError(input.model, error))
        )
      );
      const usage = response.usage?.type === "tokens" ? response.usage : void 0;
      return {
        images: outputs,
        ...usage?.input === void 0 && usage?.output === void 0 ? {} : { tokens: { input: usage.input, output: usage.output } },
        ...response.providerMetadata ? { native: plainJson(response.providerMetadata) } : {}
      };
    });
    const decisions = fn("Generate.decisions")(function* (input) {
      const model = yield* resolver.resolveDecision(input.model).pipe(mapError((error) => resolutionError(input.model, "decision", error)));
      if (!model) return yield* missing(input.model, "decision");
      const response = yield* ai.decision.generate({
        model,
        input: input.input.map(
          (part) => part.type === "file" ? { type: "media", media: base64(part.data, part.mime), filename: part.name } : part
        ),
        questions: input.questions
      }).pipe(
        provideService(Service$5, media),
        retryOneShot,
        mapError((error) => providerError(input.model, error))
      );
      const usage = response.usage;
      return {
        answers: response.answers,
        ...usage?.cost === void 0 ? {} : { cost: USD.make(usage.cost) },
        ...usage?.inputTokens === void 0 && usage?.outputTokens === void 0 ? {} : { tokens: { input: usage.inputTokens, output: usage.outputTokens } },
        ...response.providerMetadata ? { native: plainJson(response.providerMetadata) } : {}
      };
    });
    const video = fnUntraced(function* (ref, run) {
      const model = yield* resolver.resolveVideo(ref).pipe(mapError((error) => resolutionError(ref, "video", error)));
      if (!model) return yield* missing(ref, "video");
      return yield* run(model).pipe(
        provideService(Service$5, media),
        mapError((error) => providerError(ref, error))
      );
    });
    const videoResult = fnUntraced(function* (ref, id) {
      const response = yield* video(ref, (model) => ai.video.result(model, id));
      if (response.videos.length === 0)
        return yield* new ProviderRequestError({
          providerID: ref.providerID,
          reason: "provider",
          message: `${ref.providerID}/${ref.id} returned no video`
        });
      return response.videos.map(
        (file) => ({
          mime: file.mediaType,
          width: file.info?.width,
          height: file.info?.height,
          stream: file.stream().pipe(
            provideService$1(Service$4, executor),
            mapError$1((error) => providerError(ref, error))
          )
        })
      );
    });
    const credentials = (effect) => effect.pipe(
      catchTag(
        "Integration.Authorization",
        () => new UnavailableError({ message: "Generation credentials are unavailable" })
      )
    );
    return Service.of({
      text: (input) => credentials(runText(input)),
      image: (input) => credentials(image(input)),
      decisions: (input) => credentials(decisions(input)),
      video: {
        // Submitting is paid and not idempotent, so it is never retried.
        start: (input) => credentials(
          video(
            input.model,
            (model) => ai.video.start({
              ...input,
              model,
              duration: input.duration === void 0 ? void 0 : `${input.duration} seconds`
            })
          )
        ),
        status: (model, id) => credentials(video(model, (resolved) => ai.video.status(resolved, id))),
        result: (model, id) => credentials(videoResult(model, id)),
        cancel: (model, id) => credentials(video(model, (resolved) => ai.video.cancel(resolved, id)))
      }
    });
  })
).pipe(provide(layer$1));
function plainJson(value) {
  return JSON.parse(JSON.stringify(value));
}
function resolutionError(ref, type, error) {
  if (error._tag === "Integration.Authorization") return error;
  if (!ref) return new UnavailableError({ message: error.message, service: error.providerID });
  switch (error._tag) {
    case "SessionRunnerModel.VariantUnavailableError":
      return new InvalidRequestError({ message: error.message, field: "model.variant" });
    case "SessionRunnerModel.UnsupportedPackageError":
      return new UnsupportedModelError({
        providerID: ref.providerID,
        modelID: ref.id,
        capability: type,
        message: `${ref.providerID}/${ref.id} has no ${type} API opencode can call (package ${error.package})`
      });
    case "SessionRunnerModel.ModelConfigurationError":
    case "SessionRunnerModel.ModelInitializationError":
    case "SessionRunnerModel.UnresolvedProviderVariablesError":
    case "SessionRunnerModel.UnsupportedCompactionError":
      return new InvalidRequestError({ message: error.message, field: "model" });
    default:
      return absurd();
  }
}
const providerFailure = {
  InvalidRequest: "invalid_request",
  Authentication: "authentication",
  RateLimit: "rate_limit",
  QuotaExceeded: "rate_limit",
  ContentPolicy: "content_filter",
  ProviderInternal: "provider",
  Transport: "provider",
  InvalidProviderOutput: "provider",
  UnknownProvider: "provider",
  Timeout: "provider"
};
function providerError(ref, error) {
  const reason = error.reason;
  if (reason._tag === "InvalidRequest" && reason.http === void 0)
    return new InvalidRequestError({ message: reason.message });
  if (reason._tag === "UnsupportedOperation") return new InvalidRequestError({ message: reason.message });
  const status = "http" in reason ? reason.http?.status : void 0;
  const retryAfterMs = "retryAfterMs" in reason ? reason.retryAfterMs : void 0;
  return new ProviderRequestError({
    providerID: ref.providerID,
    reason: reason._tag === "ProviderInternal" && (status === 503 || status === 529) ? "overloaded" : providerFailure[reason._tag],
    message: reason.message,
    ...status === void 0 ? {} : { status },
    ...retryAfterMs === void 0 ? {} : { retryAfterMs }
  });
}
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, llmClient, requestExecutor]
});

export { InvalidRequestError, ModelNotFoundError, ProviderFailure, ProviderRequestError, Service, UnavailableError, UnsupportedModelError, layer, node, videoInput };
