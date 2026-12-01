import { PublicInfo } from '../../../schema/src/location.mjs';
import { ServiceUnavailableError } from '../errors.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, post } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { Struct, optional, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const LocationQuery = Struct({
  location: optional(
    Struct({
      directory: optional(String).annotate({ description: "Absolute path of the directory." })
    })
  ).annotateKey({
    description: "Location to run the request in, sent as location[directory]. Omit to use the server's default location."
  })
}).annotate({ identifier: "LocationQuery" });
const locationQueryOpenApi = annotations({
  transform: (operation) => {
    const parameters = operation.parameters;
    if (!Array.isArray(parameters)) return operation;
    return {
      ...operation,
      parameters: parameters.map(
        (parameter) => parameter?.name === "location" && parameter?.in === "query" ? { ...parameter, style: "deepObject", explode: true } : parameter
      )
    };
  }
});
const makeLocationGroup = (locationMiddleware) => make("server.location").add(
  get("location.get", "/api/location", {
    query: LocationQuery,
    success: PublicInfo
  }).middleware(locationMiddleware).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "location.get",
      summary: "Get location",
      description: "Resolve the requested location or the server default location."
    })
  )
).add(
  post("location.reload", "/api/location/reload", {
    success: NoContent,
    error: ServiceUnavailableError
  }).annotateMerge(
    annotations({
      identifier: "location.reload",
      summary: "Reload configuration",
      description: "Shut down and rebuild every loaded location. Pending permissions and forms are cancelled; running sessions continue with fresh services at the next step boundary. Emits location.shutdown for client recovery and responds once all replacement builds settle."
    })
  )
).annotateMerge(annotations({ title: "location" }));

export { LocationQuery, locationQueryOpenApi, makeLocationGroup };
