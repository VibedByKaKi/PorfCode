import { Info } from '../../../schema/src/form.mjs';
import { response } from '../../../schema/src/location.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const makeFormGroup = (locationMiddleware) => make("server.form").add(
  get("form.list", "/api/form", {
    query: LocationQuery,
    success: response(ArraySchema(Info))
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "form.list",
      summary: "List pending forms",
      description: "Retrieve pending forms for a location."
    })
  )
).middleware(locationMiddleware).annotateMerge(annotations({ title: "form", description: "Location form routes." }));

export { makeFormGroup };
