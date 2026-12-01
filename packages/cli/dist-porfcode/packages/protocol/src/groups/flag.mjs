import { response } from '../../../schema/src/location.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Record, Boolean, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const FlagGroup = make("server.flag").add(
  get("experimental.flag.get", "/api/experimental/flag", {
    query: LocationQuery,
    success: response(Record(String, Boolean))
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "experimental.flag.get",
      summary: "Get feature flags",
      description: "Experimental. Return the resolved feature flags the location's clients may act on, keyed by flag name. Flags not listed are off."
    })
  )
).annotateMerge(
  annotations({
    title: "flag",
    description: "Experimental feature flag routes."
  })
);

export { FlagGroup };
