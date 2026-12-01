import { Info, CreateInput, ID, Output, OutputInput } from '../../../schema/src/shell.mjs';
import { response } from '../../../schema/src/location.mjs';
import { ServiceUnavailableError, ShellNotFoundError } from '../errors.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, post, delete as del } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema, Struct } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const ShellGroup = make("server.shell").add(
  get("shell.list", "/api/shell", {
    query: LocationQuery,
    success: response(ArraySchema(Info))
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "shell.list",
      summary: "List running shell commands",
      description: "List currently running shell commands for a location. Exited commands are not included."
    })
  )
).add(
  post("shell.create", "/api/shell", {
    query: LocationQuery,
    payload: CreateInput,
    success: response(Info),
    error: ServiceUnavailableError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "shell.create",
      summary: "Run shell command",
      description: "Spawn one non-interactive shell command for a location. Combined stdout/stderr is captured to a file pageable via output."
    })
  )
).add(
  get("shell.get", "/api/shell/:id", {
    params: { id: ID },
    query: LocationQuery,
    success: response(Info),
    error: ShellNotFoundError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "shell.get",
      summary: "Get shell command",
      description: "Get one shell command, including its status and exit code once exited."
    })
  )
).add(
  get("shell.output", "/api/shell/:id/output", {
    params: { id: ID },
    query: Struct({ ...LocationQuery.fields, ...OutputInput.fields }),
    success: response(Output),
    error: ShellNotFoundError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "shell.output",
      summary: "Read shell output",
      description: "Page through captured combined output by absolute byte cursor."
    })
  )
).add(
  del("shell.remove", "/api/shell/:id", {
    params: { id: ID },
    query: LocationQuery,
    success: NoContent
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "shell.remove",
      summary: "Remove shell command",
      description: "Terminate and remove one shell command and its retained output."
    })
  )
).annotateMerge(annotations({ title: "shell", description: "Location-scoped shell command routes." }));

export { ShellGroup };
