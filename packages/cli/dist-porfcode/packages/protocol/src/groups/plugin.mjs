import { response } from '../../../schema/src/location.mjs';
import { Info, GuiBundle, ID } from '../../../schema/src/plugin.mjs';
import { PluginNotFoundError, InvalidRequestError, ServiceUnavailableError } from '../errors.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, post } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema, Struct, String, optional } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const PluginGroup = make("server.plugin").add(
  get("plugin.list", "/api/plugin", {
    query: LocationQuery,
    success: response(ArraySchema(Info))
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "plugin.list",
      summary: "List plugins",
      description: "Retrieve enabled server plugins and their current status."
    })
  )
).add(
  get("plugin.gui", "/api/plugin/gui", {
    query: Struct({
      ...LocationQuery.fields,
      id: ID
    }),
    success: response(GuiBundle),
    error: PluginNotFoundError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "plugin.gui",
      summary: "Read plugin GUI bundle",
      description: "Read an active plugin's prebuilt CommonJS `./gui-experimental` bundle. Desktop app windows run its default export; the desktop app's main process runs its `main` export. Fails with not found when no active plugin has the id or the plugin exports no `./gui-experimental`."
    })
  )
).add(
  post("plugin.check", "/api/plugin/check", {
    query: LocationQuery,
    payload: Struct({ target: String.pipe(optional) }),
    success: response(ArraySchema(Info)),
    error: InvalidRequestError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "plugin.check",
      summary: "Check plugin updates",
      description: "Check one or all package plugins for available updates."
    })
  )
).add(
  post("plugin.update", "/api/plugin/update", {
    query: LocationQuery,
    payload: Struct({ targets: ArraySchema(String) }),
    success: NoContent,
    error: [InvalidRequestError, ServiceUnavailableError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "plugin.update",
      summary: "Update plugins",
      description: "Update package plugins concurrently and notify active locations to reload them. Responds once every update has finished; fails when any update fails."
    })
  )
).annotateMerge(
  annotations({
    title: "plugin",
    description: "Experimental plugin routes."
  })
);

export { PluginGroup };
