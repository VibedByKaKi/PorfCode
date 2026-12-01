import { PublicRef } from '../../../schema/src/location.mjs';
import { InvalidRequestError, UnknownError } from '../errors.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { post, get, delete as del } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Struct, Int, String, Number, optional, annotate, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const DebugGroup = make("server.debug").add(
  post("debug.heapDump", "/api/debug/heap-dump", {
    query: Struct({
      directory: String.pipe(
        optional,
        annotate({
          description: "Absolute server-local directory to write the snapshot into, created when missing. Defaults to the server's log directory."
        })
      )
    }),
    success: Struct({
      path: String,
      pid: Int,
      memory: Struct({
        rss: Number,
        heapTotal: Number,
        heapUsed: Number,
        external: Number,
        arrayBuffers: Number
      }).annotate({
        description: "The server process's memory in bytes, read just before the snapshot (Node's process.memoryUsage()). rss covers native memory the snapshot cannot show."
      })
    }),
    error: [InvalidRequestError, UnknownError]
  }).annotateMerge(
    annotations({
      identifier: "debug.heapDump",
      summary: "Write a heap snapshot",
      description: "Write a JavaScript heap snapshot of the server process into its log directory, or the requested directory, and return the server-local path once the file is complete. Pauses the server while the heap serializes and can temporarily increase its memory use. The snapshot can contain credentials, prompts, and file contents."
    })
  )
).add(
  get("debug.location", "/api/debug/location", {
    success: ArraySchema(PublicRef)
  }).annotateMerge(
    annotations({
      identifier: "debug.location.list",
      summary: "List loaded locations",
      description: "List locations currently loaded by the server."
    })
  )
).add(
  del("debug.location.evict", "/api/debug/location", {
    query: LocationQuery,
    success: NoContent
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "debug.location.evict",
      summary: "Evict a loaded location",
      description: "Dispose the requested location's cached services so its next use boots them fresh."
    })
  )
).annotateMerge(annotations({ title: "debug" }));

export { DebugGroup };
