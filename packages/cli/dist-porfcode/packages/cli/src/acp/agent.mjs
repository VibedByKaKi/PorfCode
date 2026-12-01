import * as ACP from "./agent.mjs";
import { agent } from '../../../../node_modules/.bun/@agentclientprotocol_sdk@1.6.0_969a6d035afea0f4/node_modules/@agentclientprotocol/sdk/dist/acp.mjs';
import { parse } from './capabilities.mjs';
import { make } from './catalog.mjs';
import { classify } from './client.mjs';
import { make as make$2, Responded } from './connection.mjs';
import { ServiceFailureError, toRequestError, fromUnknown } from './error.mjs';
import { make as make$6 } from './service.mjs';
import { make as make$3 } from './sessions.mjs';
import { make as make$5 } from './turn.mjs';
import { RequestError } from '../../../../node_modules/.bun/@agentclientprotocol_sdk@1.6.0_969a6d035afea0f4/node_modules/@agentclientprotocol/sdk/dist/jsonrpc.mjs';
import { fnUntraced, runPromiseWith, context, fn, provideService, catchTags, fail, mapError, tapCauseIf, logError, catchDefect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make as make$1, succeed, await as _await } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { make as make$4 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { hasDies } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { decodeUnknownResult, Struct, String, mutable, Array as ArraySchema, Any } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { getOrThrowWith } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

const connect = fnUntraced(function* (client, stream) {
  const run = runPromiseWith(yield* context());
  const catalog = yield* make(client);
  const ready = yield* make$1();
  const handle = (call) => (name) => {
    const handler = fn(name)(
      function* (ctx) {
        const connected = yield* _await(ready);
        if (ctx.requestId === void 0) return yield* call(connected.service, ctx);
        return yield* call(connected.service, ctx).pipe(
          provideService(Responded, connected.connection.responded(ctx.requestId))
        );
      },
      catchTags({
        ACPCatalogLoadError: (error) => classify(error.cause),
        ACPCatalogNotReadyError: (error) => fail(new ServiceFailureError({ safeMessage: error.message, errorName: "CatalogNotReady" }))
      }),
      mapError((error) => error instanceof RequestError ? error : toRequestError(error)),
      tapCauseIf(hasDies, (cause) => logError("ACP request failed", cause)),
      catchDefect((defect) => fail(toRequestError(fromUnknown(defect))))
    );
    return (ctx) => run(handler(ctx));
  };
  const app = agent({ name: "opencode" });
  const request = (method, make) => app.onRequest(method, make(spanName(method)));
  const notification = (method, make) => app.onNotification(method, make(spanName(method)));
  request(
    "initialize",
    handle((service, ctx) => service.initialize(ctx.params))
  );
  request(
    "authenticate",
    handle((service, ctx) => service.authenticate(ctx.params))
  );
  request(
    "session/new",
    handle((service, ctx) => service.newSession(ctx.params))
  );
  request(
    "session/load",
    handle((service, ctx) => service.loadSession(ctx.params))
  );
  request(
    "session/list",
    handle((service, ctx) => service.listSessions(ctx.params))
  );
  request(
    "session/delete",
    handle((service, ctx) => service.deleteSession(ctx.params))
  );
  request(
    "session/resume",
    handle((service, ctx) => service.resumeSession(ctx.params))
  );
  request(
    "session/close",
    handle((service, ctx) => service.closeSession(ctx.params))
  );
  request(
    "session/fork",
    handle((service, ctx) => service.forkSession(ctx.params))
  );
  request(
    "session/set_config_option",
    handle((service, ctx) => service.setSessionConfigOption(ctx.params))
  );
  request(
    "session/set_mode",
    handle((service, ctx) => service.setSessionMode(ctx.params))
  );
  request(
    "session/prompt",
    handle((service, ctx) => service.prompt(ctx.params, ctx.signal))
  );
  notification(
    "session/cancel",
    handle((service, ctx) => service.cancel(ctx.params))
  );
  app.onRequest(
    "_session/steering",
    parseSteering,
    handle((service, ctx) => service.steer(ctx.params))(
      spanName("_session/steering")
    )
  );
  const acp = make$2(app, stream);
  const connection = acp.connection;
  const sessions = yield* make$3({ client, connection, catalog });
  const capabilities = yield* make$4(parse(void 0));
  const turn = yield* make$5({ client, connection, sessions, catalog, capabilities });
  yield* succeed(ready, {
    service: make$6({ client, connection, catalog, sessions, capabilities, turn }),
    connection
  });
  return acp.agent;
});
const Steering = Struct({ sessionId: String, prompt: mutable(ArraySchema(Any)) });
function parseSteering(params) {
  return decodeUnknownResult(Steering)(params).pipe(
    getOrThrowWith((error) => RequestError.invalidParams({ details: error.message }))
  );
}
const spanName = (method) => `cli.acp.${method.replaceAll("/", ".")}`;

export { connect };
