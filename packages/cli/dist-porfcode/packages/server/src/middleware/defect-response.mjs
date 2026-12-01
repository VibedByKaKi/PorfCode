import { message } from '../../../core/src/database/storage-failure.mjs';
import { UnknownError } from '../../../protocol/src/errors.mjs';
import { middleware } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpRouter.mjs';
import { schemaJson } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';
import { catchCause, gen, failCause, logError, annotateLogs, orDie } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { causeResponse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerError.mjs';
import { HttpServerRequest } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerRequest.mjs';
import { combine, die } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const respond = schemaJson(UnknownError);
const defectResponseLayer = middleware(
  (effect) => effect.pipe(
    catchCause(
      (cause) => gen(function* () {
        const [response] = yield* causeResponse(cause);
        if (response.status !== 500 || response.body._tag !== "Empty") return yield* failCause(cause);
        const request = yield* HttpServerRequest;
        const ref = `err_${crypto.randomUUID().slice(0, 8)}`;
        yield* logError("request failed", cause).pipe(
          annotateLogs({ ref, route: `${request.method} ${request.url}` })
        );
        const body = yield* respond(
          new UnknownError({
            message: message(cause) ?? "Server failed to handle the request. Check server logs for details.",
            ref
          }),
          { status: 500 }
        ).pipe(orDie);
        return yield* failCause(combine(cause, die(body)));
      })
    )
  ),
  { global: true }
);

export { defectResponseLayer };
