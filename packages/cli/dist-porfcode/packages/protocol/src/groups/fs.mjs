import { Entry, Write, FindInput } from '../../../schema/src/filesystem.mjs';
import { response } from '../../../schema/src/location.mjs';
import { PositiveInt } from '../../../schema/src/schema.mjs';
import { FileNotFoundError, ServiceUnavailableError } from '../errors.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, post, delete as del } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Uint8Array, Array as ArraySchema, Struct, String, optional, NumberFromString, decodeTo } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { asUint8Array, NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const ListQuery = Struct({
  ...LocationQuery.fields,
  path: String.pipe(optional).annotate({
    description: "An absolute path or a path relative to the requested location. Defaults to the location directory."
  })
});
const WriteQuery = Struct({
  ...LocationQuery.fields,
  path: String.annotate({
    description: "An absolute path or a path relative to the requested location. Missing parent directories are created."
  })
});
const WatchPayload = Struct({
  path: String.annotate({ description: "A file path relative to the requested location." })
});
const FindQuery = Struct({
  ...LocationQuery.fields,
  query: FindInput.fields.query,
  type: FindInput.fields.type,
  limit: NumberFromString.pipe(decodeTo(PositiveInt), optional)
});
const FileSystemGroup = make("server.fs").add(
  get("fs.read", "/api/fs/read/*", {
    query: LocationQuery,
    success: Uint8Array.pipe(asUint8Array()),
    error: [FileNotFoundError, ServiceUnavailableError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "fs.read",
      summary: "Read file",
      description: "Stream one file relative to the requested location with ETag, Last-Modified, and single-range HTTP Range support (206 Partial Content, 416 Range Not Satisfiable, and 304 Not Modified; multi-range and malformed Range headers fall back to 200)."
    })
  )
).add(
  get("fs.list", "/api/fs/list", {
    query: ListQuery,
    success: response(ArraySchema(Entry)),
    error: [FileNotFoundError, ServiceUnavailableError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "fs.list",
      summary: "List directory",
      description: "List direct children using an absolute path or a path relative to the requested location, including parents and siblings outside its directory. Entry paths remain relative to the requested location; listing does not switch locations."
    })
  )
).add(
  get("fs.find", "/api/fs/find", {
    query: FindQuery,
    success: response(ArraySchema(Entry)),
    error: ServiceUnavailableError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "fs.find",
      summary: "Find files",
      description: "Find recursively ranked filesystem entries relative to the requested location."
    })
  )
).add(
  post("fs.write", "/api/experimental/fs/write", {
    query: WriteQuery,
    payload: Uint8Array.pipe(asUint8Array()),
    success: response(Write),
    error: ServiceUnavailableError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "experimental.fs.write",
      summary: "Write file",
      description: "Write the raw request body to an absolute path or a path relative to the requested location, creating parent directories, and return the resolved absolute path. Unlike read, the target is not confined to the location. Experimental: may change without compatibility guarantees."
    })
  )
).add(
  post("fs.watch", "/api/experimental/fs/watch", {
    query: LocationQuery,
    payload: WatchPayload,
    success: NoContent,
    error: [FileNotFoundError, ServiceUnavailableError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "experimental.fs.watch",
      summary: "Watch file",
      description: "Watch one file relative to the requested location for 24 hours, publishing filesystem.changed on that location when it changes. Watching an already watched file resets its expiry. Paths follow read confinement. Experimental: may change without compatibility guarantees."
    })
  )
).add(
  del("fs.unwatch", "/api/experimental/fs/watch", {
    query: LocationQuery,
    payload: WatchPayload,
    success: NoContent
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "experimental.fs.unwatch",
      summary: "Unwatch file",
      description: "Stop watching one file relative to the requested location. Experimental: may change without compatibility guarantees."
    })
  )
).annotateMerge(
  annotations({
    title: "filesystem",
    description: "Experimental location-scoped filesystem routes."
  })
);

export { FileSystemGroup };
