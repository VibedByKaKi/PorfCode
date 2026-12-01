import { Entry, Patch } from '../../../schema/src/config.mjs';
import { Option } from '../../../schema/src/config/shell.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, patch } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const ConfigGroup = make("server.config").add(
  get("config.get", "/api/config", {
    query: LocationQuery,
    success: ArraySchema(Entry)
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "config.get",
      summary: "Get configuration",
      description: "Return configuration documents and discovery sources for the requested location, from lowest to highest priority."
    })
  )
).add(
  get("config.shells", "/api/config/shell", {
    success: ArraySchema(Option)
  }).annotateMerge(
    annotations({
      identifier: "config.shells",
      summary: "List available shells",
      description: "Return shells available to terminal and agent execution."
    })
  )
).add(
  patch("config.update", "/api/experimental/config", {
    payload: Patch,
    success: NoContent
  }).annotateMerge(
    annotations({
      identifier: "experimental.config.update",
      summary: "Update global configuration",
      description: "Patch supported fields in the highest-precedence global configuration document."
    })
  )
).annotateMerge(annotations({ title: "config", description: "Location-scoped configuration routes." }));

export { ConfigGroup };
