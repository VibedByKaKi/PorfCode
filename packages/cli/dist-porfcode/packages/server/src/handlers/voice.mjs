import '../../../core/src/location.mjs';
import '../../../util/src/effect/app-node.mjs';
import '../../../util/src/effect/layer-node.mjs';
import '../../../core/src/instance.mjs';
import '../../../core/src/location-lifecycle.mjs';
import { Service as Service$1 } from '../../../core/src/location-service-map.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { Service as Service$2 } from '../../../core/src/voice.mjs';
import { InvalidRequestError, ServiceUnavailableError } from '../../../protocol/src/errors.mjs';
import { Service } from '../../../util/src/global.mjs';
import { Api } from '../api.mjs';
import { locationErrors } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn, provide, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Ref } from '../../../schema/src/location.mjs';

const VoiceHandler = group(
  Api,
  "server.voice",
  (handlers) => gen(function* () {
    const global$1 = yield* Service;
    const locations = yield* Service$1;
    const services = locations.get(Ref.make({ directory: AbsolutePath.make(global$1.config) }));
    return handlers.handle(
      "voice.models",
      fn("server.voice.models")(
        function* () {
          const voice = yield* Service$2;
          return { data: yield* voice.models() };
        },
        provide(services),
        locationErrors
      )
    ).handle(
      "voice.session",
      fn("server.voice.session")(
        function* (request) {
          const voice = yield* Service$2;
          const transport = yield* voice.session(request.payload).pipe(
            mapError(
              (error) => error._tag === "Voice.InvalidRequestError" ? new InvalidRequestError({ message: error.message }) : new ServiceUnavailableError({ message: error.message, service: error.service })
            )
          );
          return { data: { transport } };
        },
        provide(services),
        locationErrors
      )
    );
  })
);

export { VoiceHandler };
