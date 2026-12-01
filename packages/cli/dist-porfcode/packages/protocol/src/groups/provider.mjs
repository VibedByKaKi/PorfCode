import { Info, ID } from '../../../schema/src/provider.mjs';
import { response } from '../../../schema/src/location.mjs';
import { ServiceUnavailableError, ProviderNotFoundError } from '../errors.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const ProviderGroup = make("server.provider").add(
  get("provider.list", "/api/provider", {
    query: LocationQuery,
    success: response(ArraySchema(Info)),
    error: ServiceUnavailableError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "provider.list",
      summary: "List providers",
      description: "Retrieve active AI providers so clients can show provider availability and configuration."
    })
  )
).add(
  get("provider.get", "/api/provider/:providerID", {
    params: { providerID: ID },
    query: LocationQuery,
    success: response(Info),
    error: [ProviderNotFoundError, ServiceUnavailableError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "provider.get",
      summary: "Get provider",
      description: "Retrieve a single AI provider so clients can inspect its availability and endpoint settings."
    })
  )
).annotateMerge(
  annotations({
    title: "provider",
    description: "Experimental provider routes."
  })
);

export { ProviderGroup };
