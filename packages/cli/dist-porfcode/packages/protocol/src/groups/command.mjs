import { Info } from '../../../schema/src/command.mjs';
import { response } from '../../../schema/src/location.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const CommandGroup = make("server.command").add(
  get("command.list", "/api/command", {
    query: LocationQuery,
    success: response(ArraySchema(Info))
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "command.list",
      summary: "List commands",
      description: "Retrieve currently registered commands."
    })
  )
).annotateMerge(
  annotations({
    title: "command",
    description: "Experimental command routes."
  })
);

export { CommandGroup };
