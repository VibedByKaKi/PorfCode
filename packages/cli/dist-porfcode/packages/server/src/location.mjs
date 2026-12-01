import { DirectoryNotFoundError } from '../../core/src/filesystem.mjs';
import { Service as Service$2 } from '../../core/src/location.mjs';
import '../../util/src/effect/app-node.mjs';
import '../../util/src/effect/layer-node.mjs';
import '../../core/src/instance.mjs';
import '../../core/src/location-lifecycle.mjs';
import { Service } from '../../core/src/location-service-map.mjs';
import { AbsolutePath } from '../../schema/src/schema.mjs';
import '../../core/src/session.mjs';
import { LocationNotFoundError, InvalidRequestError } from '../../protocol/src/errors.mjs';
import { missingSession } from './handlers/session-error.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, provide, catchIf, fail, fnUntraced, mapError, catchTag } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpServerRequest } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerRequest.mjs';
import { Ref, Info } from '../../schema/src/location.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiMiddleware.mjs';
import { decodeUnknownEffect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { ID } from '../../core/src/session/schema.mjs';

class LocationMiddleware extends Service$1()(
  "@opencode/HttpApiLocation",
  { error: [LocationNotFoundError] }
) {
}
function locationErrors(effect) {
  return effect.pipe(
    catchIf(
      (error) => error instanceof DirectoryNotFoundError,
      (error) => fail(
        new LocationNotFoundError({
          location: { directory: error.directory },
          message: `Location not found: ${error.directory}`
        })
      )
    )
  );
}
function response(data) {
  return gen(function* () {
    const location$1 = yield* Service$2;
    return {
      location: new Info({
        directory: location$1.directory,
        project: location$1.project
      }),
      data: yield* data
    };
  });
}
const decodeSessionID = decodeUnknownEffect(ID);
const sessionInfo = fnUntraced(function* (sessions, sessionID) {
  const id = yield* decodeSessionID(sessionID).pipe(
    mapError(() => new InvalidRequestError({ message: "Invalid session ID", field: "sessionID" }))
  );
  return yield* sessions.get(id).pipe(catchTag("Session.NotFoundError", missingSession));
});
function requestRef(request) {
  const query = new URL(request.url, "http://localhost").searchParams;
  const directory = query.get("location[directory]") || (request.headers["x-opencode-directory"] ? decode(request.headers["x-opencode-directory"]) : process.cwd());
  return Ref.make({
    directory: AbsolutePath.make(directory)
  });
}
function decode(input) {
  try {
    return decodeURIComponent(input);
  } catch {
    return input;
  }
}
const layer = effect(
  LocationMiddleware,
  gen(function* () {
    const locations = yield* Service;
    return LocationMiddleware.of(
      (effect) => gen(function* () {
        const request = yield* HttpServerRequest;
        return yield* effect.pipe(provide(locations.get(requestRef(request))), locationErrors);
      })
    );
  })
);

export { LocationMiddleware, layer, locationErrors, requestRef, response, sessionInfo };
