import { Service as Service$3, videoInput } from '../../../core/src/generate.mjs';
import { Service as Service$2 } from '../../../core/src/video-generation.mjs';
import '../../../core/src/location.mjs';
import '../../../util/src/effect/app-node.mjs';
import '../../../util/src/effect/layer-node.mjs';
import '../../../core/src/instance.mjs';
import '../../../core/src/location-lifecycle.mjs';
import { Service as Service$1 } from '../../../core/src/location-service-map.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { InvalidRequestError, VideoNotFoundError, ServiceUnavailableError, ProviderRequestError, UnsupportedModelError, ModelNotFoundError } from '../../../protocol/src/errors.mjs';
import { Service } from '../../../util/src/global.mjs';
import '../../../schema/src/model.mjs';
import { Api } from '../api.mjs';
import { locationErrors } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn, mapError, provide } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Ref } from '../../../schema/src/location.mjs';

const GenerateHandler = group(
  Api,
  "server.generate",
  (handlers) => gen(function* () {
    const global$1 = yield* Service;
    const locations = yield* Service$1;
    const videos = yield* Service$2;
    const services = locations.get(Ref.make({ directory: AbsolutePath.make(global$1.config) }));
    const text = fn("server.generate.text")(
      function* (request) {
        const generate = yield* Service$3;
        return { data: { text: yield* generate.text(request.payload).pipe(mapError(generateError)) } };
      },
      provide(services),
      locationErrors
    );
    const image = fn("server.generate.image")(
      function* (request) {
        const generate = yield* Service$3;
        return { data: yield* generate.image(request.payload).pipe(mapError(generateError)) };
      },
      provide(services),
      locationErrors
    );
    const decisions = fn("server.generate.decisions")(
      function* (request) {
        const names = new Set(request.payload.questions.map((question) => question.name));
        if (names.size !== request.payload.questions.length)
          return yield* new InvalidRequestError({
            message: "Decision question names must be unique",
            field: "questions"
          });
        const generate = yield* Service$3;
        return { data: yield* generate.decisions(request.payload).pipe(mapError(generateError)) };
      },
      provide(services),
      locationErrors
    );
    const videoCreate = fn("server.generate.video.create")(
      function* (request) {
        return {
          data: yield* videos.start(videoInput(request.payload)).pipe(mapError(generateError))
        };
      },
      provide(services),
      locationErrors
    );
    const videoGet = fn("server.generate.video.get")(
      function* (request) {
        const job = yield* videos.get(request.params.id).pipe(mapError((error) => new VideoNotFoundError({ videoID: error.id, message: error.message })));
        return { data: job };
      },
      provide(services),
      locationErrors
    );
    return handlers.handle("generate.text", text).handle("generate.textLegacy", text).handle("generate.image", image).handle("generate.decisions", decisions).handle("generate.video.create", videoCreate).handle("generate.video.get", videoGet);
  })
);
function generateError(error) {
  switch (error._tag) {
    case "Generate.ModelNotFoundError":
      return new ModelNotFoundError({ providerID: error.providerID, modelID: error.modelID, message: error.message });
    case "Generate.UnsupportedModelError":
      return new UnsupportedModelError({
        providerID: error.providerID,
        modelID: error.modelID,
        capability: error.capability,
        message: error.message
      });
    case "Generate.InvalidRequestError":
      return new InvalidRequestError({
        message: error.message,
        ...error.field === void 0 ? {} : { field: error.field }
      });
    case "Generate.ProviderRequestError":
      return new ProviderRequestError({
        providerID: error.providerID,
        reason: error.reason,
        message: error.message,
        ...error.status === void 0 ? {} : { status: error.status },
        ...error.retryAfterMs === void 0 ? {} : { retryAfterMs: error.retryAfterMs }
      });
    case "Generate.UnavailableError":
      return new ServiceUnavailableError({
        message: error.message,
        ...error.service === void 0 ? {} : { service: error.service }
      });
  }
}

export { GenerateHandler };
