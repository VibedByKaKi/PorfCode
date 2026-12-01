import { response } from '../../../schema/src/location.mjs';
import { Provider, Response, Input } from '../../../schema/src/websearch.mjs';
import { ServiceUnavailableError, InvalidRequestError } from '../errors.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, post } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema, Struct } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const WebSearchGroup = make("server.websearch").add(
  get("websearch.providers", "/api/websearch/provider", {
    query: LocationQuery,
    success: response(ArraySchema(Provider)),
    error: ServiceUnavailableError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "websearch.providers",
      summary: "List web search providers",
      description: "Return the registered web search providers."
    })
  )
).add(
  post("websearch.query", "/api/websearch", {
    query: LocationQuery,
    payload: Struct(Input.fields),
    success: response(Response),
    error: [InvalidRequestError, ServiceUnavailableError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "websearch.query",
      summary: "Search the web",
      description: "Run one web search through the selected provider. Specify a provider to override the configured default."
    })
  )
).annotateMerge(
  annotations({
    title: "websearch",
    description: "Location-scoped web search routes."
  })
);

export { WebSearchGroup };
