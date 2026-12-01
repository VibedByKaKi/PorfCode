import { Service as Service$3, locate } from '../../../core/src/artifact.mjs';
import { Service as Service$2 } from '../../../core/src/kv.mjs';
import '../../../core/src/location.mjs';
import { Service } from '../../../core/src/location-service-map.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { Service as Service$1 } from '../../../core/src/session.mjs';
import { FileNotFoundError, ServiceUnavailableError, InvalidRequestError, ProviderNotFoundError, ArtifactNotFoundError, ForbiddenError } from '../../../protocol/src/errors.mjs';
import { response, locationErrors, requestRef } from '../location.mjs';
import { missingSession } from './session-error.mjs';
import { gen, catchTag, fail, provide, catchTags, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { empty, uint8Array } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { Ref } from '../../../schema/src/location.mjs';

const makeArtifact = gen(function* () {
  const locations = yield* Service;
  const sessions = yield* Service$1;
  const kv = yield* Service$2;
  const explicitDirectory = (request, location) => {
    if (location?.directory !== void 0) return location.directory;
    const query = new URL(request.url, "http://localhost").searchParams.get("location[directory]");
    if (query) return query;
    const header = request.headers["x-opencode-directory"];
    if (!header) return void 0;
    try {
      return decodeURIComponent(header);
    } catch {
      return header;
    }
  };
  const resolveLocation = (request, options) => gen(function* () {
    const requestedDir = explicitDirectory(request, options.location);
    if (requestedDir !== void 0) {
      return Ref.make({ directory: AbsolutePath.make(requestedDir) });
    }
    if (options.sessionID !== void 0) {
      const session = yield* sessions.get(options.sessionID).pipe(mapError(missingSession));
      return session.location;
    }
    if (options.artifactID !== void 0) {
      const directory = yield* locate(kv, options.artifactID);
      if (directory !== void 0) {
        return Ref.make({ directory: AbsolutePath.make(directory) });
      }
    }
    return requestRef(request);
  });
  const inLocation = (request, options, effect) => gen(function* () {
    const ref = yield* resolveLocation(request, options);
    return yield* effect.pipe(provide(locations.get(ref)), locationErrors);
  });
  const mapCommon = (effect) => effect.pipe(
    catchTags({
      "Artifact.DisabledError": (error) => fail(new ForbiddenError({ message: error.message })),
      "Artifact.NotFoundError": (error) => fail(new ArtifactNotFoundError({ artifactID: error.artifactID, message: error.message })),
      "Artifact.ProviderNotFoundError": (error) => fail(new ProviderNotFoundError({ providerID: error.providerID, message: error.message })),
      "Artifact.InvalidError": (error) => fail(
        new InvalidRequestError({ message: error.message, kind: "artifact_invalid", field: error.field })
      ),
      "Artifact.ProviderError": (error) => fail(new ServiceUnavailableError({ message: error.message, service: error.providerID })),
      "Session.NotFoundError": (error) => fail(missingSession(error))
    })
  );
  return {
    providers: (query, request) => inLocation(
      request,
      { location: query.location },
      gen(function* () {
        const artifacts = yield* Service$3;
        return yield* response(artifacts.providers());
      })
    ).pipe(mapCommon),
    list: (query, request) => inLocation(
      request,
      { location: query.location, sessionID: query.sessionID },
      gen(function* () {
        const artifacts = yield* Service$3;
        return yield* response(artifacts.list({ sessionID: query.sessionID, provider: query.provider }));
      })
    ).pipe(mapCommon),
    create: (query, payload, request) => inLocation(
      request,
      { location: query.location, sessionID: payload.sessionID },
      gen(function* () {
        const artifacts = yield* Service$3;
        return yield* response(artifacts.create(payload));
      })
    ).pipe(mapCommon),
    get: (artifactID, query, request) => inLocation(
      request,
      { location: query.location, artifactID },
      gen(function* () {
        const artifacts = yield* Service$3;
        return yield* response(artifacts.get(artifactID));
      })
    ).pipe(mapCommon),
    update: (artifactID, query, payload, request) => inLocation(
      request,
      { location: query.location, sessionID: payload.sessionID, artifactID },
      gen(function* () {
        const artifacts = yield* Service$3;
        return yield* response(artifacts.update(artifactID, payload));
      })
    ).pipe(mapCommon),
    remove: (artifactID, query, request) => inLocation(
      request,
      { location: query.location, artifactID },
      gen(function* () {
        const artifacts = yield* Service$3;
        yield* artifacts.remove(artifactID);
        return NoContent.make();
      })
    ).pipe(mapCommon),
    view: (artifactID, query, request) => inLocation(
      request,
      { location: query.location, artifactID },
      gen(function* () {
        const artifacts = yield* Service$3;
        const parsed = new URL(request.url, "http://localhost");
        const prefix = `/api/experimental/artifacts/${encodeURIComponent(artifactID)}/view`;
        if (parsed.pathname === prefix) {
          yield* artifacts.info(artifactID);
          return empty({
            status: 308,
            headers: { location: `${prefix}/${parsed.search}` }
          });
        }
        const subpath = extractViewSubpath(request.url, artifactID);
        const file = yield* artifacts.readLocalFile(artifactID, subpath).pipe(
          catchTag(
            "Artifact.FileMissingError",
            (error) => fail(new FileNotFoundError({ path: error.path, message: error.message }))
          )
        );
        return uint8Array(file.bytes, {
          status: 200,
          contentType: file.mime,
          headers: {
            "access-control-allow-origin": "*",
            "cache-control": "private, no-cache",
            "content-security-policy": "sandbox allow-scripts",
            "x-content-type-options": "nosniff"
          }
        });
      })
    ).pipe(mapCommon)
  };
});
function extractViewSubpath(url, artifactID) {
  const pathname = new URL(url, "http://localhost").pathname;
  const prefix = `/api/experimental/artifacts/${encodeURIComponent(artifactID)}/view/`;
  if (!pathname.startsWith(prefix)) return void 0;
  const raw = pathname.slice(prefix.length);
  if (!raw) return void 0;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export { makeArtifact };
