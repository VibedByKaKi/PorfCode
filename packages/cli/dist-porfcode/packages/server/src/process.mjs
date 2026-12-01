import * as ServerProcess from "./process.mjs";
import { Service as Service$3 } from '../../core/src/experimental/browser-tunnel.mjs';
import { Service as Service$4 } from '../../core/src/bus.mjs';
import { Service } from '../../core/src/session/execution/restart.mjs';
import { Service as Service$1 } from '../../core/src/automation.mjs';
import { Service as Service$2 } from '../../core/src/session/search-build.mjs';
import { Updated, UpdateAvailable } from '../../schema/src/installation-event.mjs';
import { hasPtyConnectTicketURL } from '../../protocol/src/groups/pty.mjs';
import { hasPersistentPtyConnectTicketURL } from '../../protocol/src/groups/persistent-pty.mjs';
import { hasBrowserTunnelUpgrade } from '../../protocol/src/groups/experimental/browser-tunnel.mjs';
import { hasMcpClientTicketURL } from '../../protocol/src/groups/mcp.mjs';
import { isMachineLinkUpgrade } from '../../protocol/src/groups/machine.mjs';
import { isPairingConnectURL } from '../../protocol/src/groups/server.mjs';
import { Path } from '../../util/src/global.mjs';
import { createServer } from 'node:http';
import { Config } from './auth.mjs';
import { isAllowedCorsOrigin } from './cors.mjs';
import { machinesEnabled } from './handlers/machine.mjs';
import { authorizedRequest, unauthorizedResponse } from './middleware/authorization.mjs';
import { withoutParentSpan } from './request-tracing.mjs';
import { middleware } from './request-site.mjs';
import { createRoutes } from './routes.mjs';
import { connectionURLs } from './server-info.mjs';
import { make as make$1 } from './service-status.mjs';
import { fn, fail, succeed, provide, asVoid, flatMap, addFinalizer, andThen, uninterruptible, sync, gen, provideService, forkIn, catchCause, failCause, logError, never, raceFirst, interrupt, fnUntraced, forkScoped, onError, catch as catch_, tap, void as void_$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { fromNullishOr, none, some, isSome } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Latch.mjs';
import { make as make$2, set, get as get$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { compression, cors, make as make$3, logger, withLoggerDisabled } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpMiddleware.mjs';
import { layerHttpServices, make as make$4 } from '../../../node_modules/.bun/@effect_platform-node@4.1.0_cdfe17b7ee0d326d/node_modules/@effect/platform-node/dist/NodeHttpServer.mjs';
import { close, Scope, fork, addFinalizer as addFinalizer$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { void as void_, failCause as failCause$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { buildWithScope, provideMerge } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { get } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { HttpRouter } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpRouter.mjs';
import { hasInterruptsOnly } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { HttpServerRequest } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerRequest.mjs';
import { jsonUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';

const errorResponseLogger = make$3(
  (app) => logger(
    tap(
      app,
      (response) => response.status < 400 ? withLoggerDisabled(void_$1) : void_$1
    )
  )
);
const start = fn("ServerProcess.start")(function* (options, lifecycle, transform, remoteURLs) {
  const password = options.password;
  if (!password) return yield* fail(new Error("Missing server password"));
  const hostname = options.hostname ?? "127.0.0.1";
  const port = fromNullishOr(options.port);
  const shutdown = yield* make();
  const status = yield* make$1();
  const bound = yield* listen({ hostname, port });
  const localURLs = () => {
    const address = bound.server.address();
    if (address === null || typeof address === "string") return [];
    const host = address.family === "IPv6" ? `[${address.address}]` : address.address;
    return connectionURLs(`http://${host}:${address.port}`, hostname);
  };
  const urls = () => [...localURLs(), ...remoteURLs?.() ?? []];
  const application = yield* make$2(none());
  const machinesFlag = yield* make$2(succeed(false));
  const app = dispatch(
    password,
    status,
    application,
    machinesFlag,
    options.app?.version ?? "unknown",
    urls,
    Path.tmp
  );
  yield* bound.http.serve(
    (transform ? transform(app) : app).pipe(
      middleware(options),
      compression(),
      cors({ allowedOrigins: (origin) => isAllowedCorsOrigin(origin, options), maxAge: 86400 })
    ),
    errorResponseLogger
  ).pipe(provide(layerHttpServices), withoutParentSpan);
  if (lifecycle)
    yield* lifecycle.onListen(bound.http.address, shutdown.open.pipe(asVoid)).pipe(
      flatMap(
        (cleanup) => addFinalizer(() => close(bound.scope, void_).pipe(andThen(cleanup)))
      ),
      uninterruptible
    );
  const parentScope = yield* Scope;
  const applicationScope = yield* fork(parentScope);
  yield* addFinalizer(
    () => status.beginStopping.pipe(
      andThen(set(application, none())),
      andThen(sync(() => bound.server.closeAllConnections()))
    )
  );
  const boot = gen(function* () {
    const context = yield* buildWithScope(
      createRoutes(
        {
          ...options,
          password
        },
        urls
      ).pipe(provideMerge(layerHttpServices)),
      applicationScope
    );
    if (lifecycle) {
      yield* installRestartContinuity(get(context, Service)).pipe(
        provideService(Scope, applicationScope)
      );
    }
    yield* forkIn(get(context, Service$1).run, applicationScope);
    yield* forkIn(get(context, Service$2).run, applicationScope);
    const boundAddress = bound.server.address();
    if (boundAddress && typeof boundAddress !== "string") {
      const gateway = get(context, Service$3);
      yield* gateway.addReservedLocalPort(boundAddress.port);
      yield* addFinalizer$1(applicationScope, gateway.removeReservedLocalPort(boundAddress.port));
    }
    yield* set(machinesFlag, yield* machinesEnabled.pipe(provide(context)));
    yield* set(application, some(get(context, HttpRouter).asHttpEffect()));
    yield* status.ready;
    const bus = get(context, Service$4);
    return {
      address: bound.http.address,
      shutdown: shutdown.await,
      updateAvailable: (version) => bus.publish(UpdateAvailable, { version }).pipe(asVoid),
      updated: (version) => bus.publish(Updated, { version }).pipe(asVoid)
    };
  }).pipe(
    withoutParentSpan,
    catchCause((cause) => {
      if (!lifecycle || hasInterruptsOnly(cause)) return failCause(cause);
      return status.fail.pipe(
        andThen(
          close(applicationScope, failCause$1(cause)).pipe(
            catchCause(
              (cleanupCause) => logError("failed to clean up background service boot", { cause: cleanupCause })
            )
          )
        ),
        andThen(logError("background service boot failed", { cause })),
        andThen(never)
      );
    })
  );
  if (!lifecycle) return yield* boot;
  return yield* raceFirst(boot, shutdown.await.pipe(andThen(interrupt)));
});
function listen(options) {
  if (isSome(options.port)) return bind(options.hostname, options.port.value);
  const next = (port) => bind(options.hostname, port).pipe(
    catch_((error) => port < 65535 && addressInUse(error) ? next(port + 1) : fail(error))
  );
  return next(4096);
}
function bind(hostname, port) {
  return gen(function* () {
    const parentScope = yield* Scope;
    const serverScope = yield* fork(parentScope);
    const server = createServer();
    return yield* gen(function* () {
      const http = yield* make$4(() => server, { port, host: hostname });
      yield* addFinalizer(() => sync(() => server.closeAllConnections()));
      return { http, server, scope: serverScope };
    }).pipe(
      provideService(Scope, serverScope),
      onError((cause) => close(serverScope, failCause$1(cause)))
    );
  });
}
function addressInUse(error) {
  if (typeof error !== "object" || error === null || !("cause" in error)) return false;
  const cause = error.cause;
  return typeof cause === "object" && cause !== null && "code" in cause && cause.code === "EADDRINUSE";
}
function dispatch(password, status, application, machinesFlag, version, urls, tmp) {
  const auth = Config.of({ password: some(password), username: "opencode" });
  return gen(function* () {
    const request = yield* HttpServerRequest;
    const url = new URL(request.url, "http://localhost");
    const state = yield* status.current;
    const app = yield* get$1(application);
    const machines = yield* get$1(machinesFlag);
    const ready = state.type === "ready" && isSome(app);
    if (request.method === "GET" && url.pathname === "/api/info" && !ready) {
      if (!(yield* authorizedRequest(request, auth))) return unauthorizedResponse(request);
      return yield* infoResponse(status, version, urls, tmp);
    }
    if (!isPairingConnectURL(url) && (!ready || !hasPtyConnectTicketURL(url) && !hasPersistentPtyConnectTicketURL(url) && !hasMcpClientTicketURL(url) && !hasBrowserTunnelUpgrade(request) && // With machines off the link's path is an unknown route, and gets this 401 like one.
    !(isMachineLinkUpgrade(request) && (yield* machines))) && !(yield* authorizedRequest(request, auth)))
      return unauthorizedResponse(request);
    if (ready) return yield* app.value;
    return unavailable(state);
  });
}
const infoResponse = fnUntraced(function* (status, version, urls, tmp) {
  const state = yield* status.current;
  return jsonUnsafe(
    { version, pid: process.pid, urls: urls(), paths: { tmp } },
    {
      status: state.type === "ready" ? 200 : state.type === "failed" ? 500 : 503,
      headers: state.type === "starting" || state.type === "stopping" ? { "retry-after": "1" } : void 0
    }
  );
});
function unavailable(status) {
  if (status.type === "failed")
    return jsonUnsafe(
      {
        code: "service_failed",
        message: "The background service could not start.",
        action: "Run `opencode service restart` after checking the service logs."
      },
      { status: 503 }
    );
  return jsonUnsafe(
    { code: status.type === "stopping" ? "service_stopping" : "service_starting" },
    { status: 503, headers: { "retry-after": "1" } }
  );
}
const installRestartContinuity = fnUntraced(function* (restart) {
  yield* forkScoped(restart.resumeSuspendedSessions);
});

export { process as ServerProcess, start };
