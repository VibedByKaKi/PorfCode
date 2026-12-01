import { InvalidRequestError } from '../../../protocol/src/errors.mjs';
import { SchemaErrorMiddleware } from '../../../protocol/src/middleware/schema-error.mjs';
import { layerSchemaErrorTransform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiMiddleware.mjs';
import { logError, annotateLogs, as, logWarning, andThen, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { jsonUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';

const REASON_LIMIT = 1024;
function truncateReason(reason) {
  if (reason.length <= REASON_LIMIT) return reason;
  return reason.slice(0, REASON_LIMIT) + `... (${reason.length - REASON_LIMIT} more chars)`;
}
const schemaErrorLayer = layerSchemaErrorTransform(
  SchemaErrorMiddleware,
  (error, context) => {
    const reason = truncateReason(error.cause.message);
    if (error.kind === "Body" || error.kind === "ResponseHeaders") {
      const ref = `err_${crypto.randomUUID().slice(0, 8)}`;
      return logError("failed to encode response").pipe(
        annotateLogs({
          ref,
          kind: error.kind,
          endpoint: `${context.group.identifier}.${context.endpoint.name}`,
          route: `${context.endpoint.method} ${context.endpoint.path}`,
          reason
        }),
        // Respond directly rather than failing with a declared error, so every endpoint's contract stays unchanged
        // and this 500 reads like any other unexpected server failure.
        as(
          jsonUnsafe(
            {
              _tag: "UnknownError",
              message: "Server failed to encode its response. Check server logs for details.",
              ref
            },
            { status: 500 }
          )
        )
      );
    }
    return logWarning("schema rejection").pipe(
      annotateLogs({ kind: error.kind, reason }),
      andThen(fail(new InvalidRequestError({ message: reason, kind: error.kind })))
    );
  }
);

export { SchemaErrorMiddleware, schemaErrorLayer };
