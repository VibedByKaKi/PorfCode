import { response } from '../../../schema/src/location.mjs';
import { Info } from '../../../schema/src/usage-limits.mjs';
import { ServiceUnavailableError } from '../errors.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { NullOr } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const UsageGroup = make("server.usage").add(
  get("usage.limits", "/api/experimental/usage/limits", {
    query: LocationQuery,
    success: response(NullOr(Info)),
    error: ServiceUnavailableError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "experimental.usage.limits",
      summary: "Get usage limits",
      description: "Return the OpenCode Go allowance and Console budgets of the OpenCode Console workspace the location is signed in to, or null when it isn't signed in."
    })
  )
).annotateMerge(
  annotations({
    title: "usage",
    description: "Experimental usage limit routes."
  })
);

export { UsageGroup };
