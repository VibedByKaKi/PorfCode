import { Info, Status, Kind } from '../../../schema/src/job.mjs';
import { ID } from '../../../schema/src/session.mjs';
import { InvalidRequestError, SessionNotFoundError } from '../errors.mjs';
import { get, post } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Struct, Array as ArraySchema, String, optional, Literals, decodeTo, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';

const BooleanFromString = Literals(["true", "false"]).pipe(
  decodeTo(Boolean, {
    decode: transform((value) => value === "true"),
    encode: transform((value) => value ? "true" : "false")
  })
);
const ListQuery = Struct({
  sessionID: optional(ID).annotate({
    description: "Filter to background jobs owned by this session."
  }),
  kind: optional(Kind).annotate({
    description: "Filter by background job kind."
  }),
  status: optional(Status).annotate({
    description: "Filter by job status (running, completed, error, or cancelled)."
  }),
  descendants: optional(BooleanFromString).annotate({
    description: "When sessionID is set, also include background jobs owned by child and nested subagent sessions."
  })
}).annotate({ identifier: "Job.ListQuery" });
const JobEndpoints = [
  get("job.list", "/api/experimental/job", {
    query: ListQuery,
    success: Struct({ data: ArraySchema(Info) }),
    error: [InvalidRequestError, SessionNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "experimental.job.list",
      summary: "List background jobs",
      description: "List active and unconsumed background jobs, optionally filtered by owning session, descendants, or kind. Experimental: may change without compatibility guarantees.",
      transform: (operation) => ({ ...operation, tags: ["experimental"] })
    })
  ),
  post("job.cancel", "/api/experimental/job/:id/cancel", {
    params: { id: String },
    success: NoContent
  }).annotateMerge(
    annotations({
      identifier: "experimental.job.cancel",
      summary: "Cancel background job",
      description: "Cancel a running background job, interrupting the work it started. Cancelling a job that already finished does nothing. Experimental: may change without compatibility guarantees.",
      transform: (operation) => ({ ...operation, tags: ["experimental"] })
    })
  )
];

export { JobEndpoints, ListQuery };
