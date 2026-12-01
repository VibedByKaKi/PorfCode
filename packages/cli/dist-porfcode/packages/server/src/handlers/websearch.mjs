import { Service } from '../../../core/src/websearch.mjs';
import { ServiceUnavailableError, InvalidRequestError } from '../../../protocol/src/errors.mjs';
import { Api } from '../api.mjs';
import { response } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn, catchTags } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const WebSearchHandler = group(
  Api,
  "server.websearch",
  (handlers) => gen(function* () {
    return handlers.handle(
      "websearch.providers",
      fn("server.websearch.providers")(function* () {
        const websearch = yield* Service;
        return yield* response(websearch.providers());
      })
    ).handle(
      "websearch.query",
      fn("server.websearch.query")(function* (request) {
        const websearch = yield* Service;
        return yield* response(
          websearch.query(request.payload).pipe(
            catchTags({
              "WebSearch.ProviderRequired": () => new InvalidRequestError({
                message: "Web search provider is required",
                kind: "websearch_provider_required",
                field: "providerID"
              }),
              "WebSearch.ProviderNotFound": (error) => new InvalidRequestError({
                message: `Web search provider not found: ${error.providerID}`,
                kind: "websearch_provider_not_found",
                field: "providerID"
              }),
              "WebSearch.Disabled": () => new InvalidRequestError({ message: "Web search is disabled", kind: "websearch_disabled" }),
              "WebSearch.Request": (error) => new ServiceUnavailableError({
                message: `Web search request failed: ${error.providerID}`,
                service: error.providerID
              })
            })
          )
        );
      })
    );
  })
);

export { WebSearchHandler };
