import * as OpenCode from "./client.mjs";
import { make as make$3 } from '../shared-events.mjs';
import { ClientError } from './generated/client-error.mjs';
import { make as make$1 } from './generated/client.mjs';
import { make as make$2, aborted } from './rpc.mjs';
import { fn, provideService, map, context } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { HttpClient, mapRequestEffect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { setHeaders } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { Reference } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { fromAsyncIterable, catch as catch_, failCause, toAsyncIterableWith, interruptWhen, catchCause, fail as fail$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const CurrentHeaders = Reference("@opencode/client/effect/rpc/headers", {
  defaultValue: () => void 0
});
const make = fn("OpenCode.make")(function* (options) {
  const httpClient = yield* HttpClient;
  const raw = yield* make$1(options).pipe(
    provideService(
      HttpClient,
      mapRequestEffect(
        httpClient,
        (request) => map(
          CurrentHeaders,
          (headers) => headers ? setHeaders(request, new Headers(headers)) : request
        )
      )
    )
  );
  const context$1 = yield* context();
  const native = raw.event.subscribe();
  class EventFailure {
    constructor(cause) {
      this.cause = cause;
    }
  }
  const shared = make$3(
    (signal) => toAsyncIterableWith(
      native.pipe(
        interruptWhen(aborted(signal)),
        catchCause((cause) => fail$1(new EventFailure(cause)))
      ),
      context$1
    )
  );
  const subscribe = (input) => fromAsyncIterable(shared.subscribe({ types: input?.types }), (error) => error).pipe(
    catch_(
      (error) => failCause(error instanceof EventFailure ? error.cause : fail(new ClientError({ cause: error })))
    )
  );
  return {
    ...raw,
    event: { ...raw.event, subscribe },
    rpc: Object.assign(
      make$2(
        (input, options2) => raw.rpc.call(input).pipe(provideService(CurrentHeaders, options2?.headers)),
        subscribe
      ),
      raw.rpc
    )
  };
});

export { make };
