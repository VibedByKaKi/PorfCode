import { Service as Service$3 } from '../../../core/src/location.mjs';
import { Service, canonical } from '../../../core/src/location-service-map.mjs';
import { Service as Service$2 } from '../../../core/src/mcp/index.mjs';
import { Service as Service$1 } from '../../../core/src/pty/ticket.mjs';
import { ForbiddenError, McpServerNotFoundError } from '../../../protocol/src/errors.mjs';
import { PTY_CONNECT_TOKEN_HEADER, PTY_CONNECT_TOKEN_HEADER_VALUE } from '../../../protocol/src/groups/pty.mjs';
import { Api } from '../api.mjs';
import { CorsConfig, isAllowedRequestOrigin } from '../cors.mjs';
import { response, requestRef, locationErrors } from '../location.mjs';
import { holdLocation, runPtySocket } from './pty-socket.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn, promise, orDie, tap, sync, catch as catch_, logError, andThen, forkScoped, scoped, provide, logInfo, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { empty } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';
import { unbounded, offerUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { CloseEvent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/socket/Socket.mjs';

const notFound = (effect) => effect.pipe(mapError((error) => new McpServerNotFoundError({ server: error.server, message: error.message })));
const McpHandler = group(
  Api,
  "server.mcp",
  (handlers) => gen(function* () {
    const locations = yield* Service;
    const cors = yield* CorsConfig;
    const tickets = yield* Service$1;
    return handlers.handle(
      "mcp.list",
      fn(function* () {
        const service = yield* Service$2;
        return yield* response(service.servers());
      })
    ).handle(
      "mcp.add",
      fn(function* (ctx) {
        const service = yield* Service$2;
        yield* service.add(ctx.params.server, ctx.payload.config);
        return NoContent.make();
      })
    ).handle(
      "mcp.remove",
      fn(function* (ctx) {
        const service = yield* Service$2;
        yield* notFound(service.remove(ctx.params.server));
        return NoContent.make();
      })
    ).handle(
      "mcp.connect",
      fn(function* (ctx) {
        const service = yield* Service$2;
        yield* notFound(service.connect(ctx.params.server));
        return NoContent.make();
      })
    ).handle(
      "mcp.disconnect",
      fn(function* (ctx) {
        const service = yield* Service$2;
        yield* notFound(service.disconnect(ctx.params.server));
        return NoContent.make();
      })
    ).handle(
      "mcp.resource.catalog",
      fn(function* () {
        const service = yield* Service$2;
        return yield* response(service.resourceCatalog());
      })
    ).handle(
      "mcp.clientToken",
      fn(function* (ctx) {
        if (ctx.headers[PTY_CONNECT_TOKEN_HEADER] !== PTY_CONNECT_TOKEN_HEADER_VALUE || !isAllowedRequestOrigin(ctx.request.headers.origin, ctx.request.headers.host, cors))
          return yield* new ForbiddenError({ message: "Invalid client MCP connect token request" });
        const location$1 = yield* Service$3;
        return yield* response(
          tickets.issue({
            mcpClient: ctx.query.name,
            directory: location$1.directory,
            workspaceID: location$1.workspaceID
          })
        );
      })
    ).handleRaw(
      "mcp.client",
      fn("McpHandler.client")(function* (ctx) {
        if (!isAllowedRequestOrigin(ctx.request.headers.origin, ctx.request.headers.host, cors))
          return empty({ status: 403 });
        const name = ctx.query.name;
        const ref = canonical(requestRef(ctx.request));
        if (ctx.query.ticket && !(yield* tickets.consume({
          ticket: ctx.query.ticket,
          mcpClient: name,
          directory: ref.directory,
          workspaceID: ref.workspaceID
        })))
          return empty({ status: 403 });
        return yield* gen(function* () {
          const mcp = yield* Service$2;
          const { McpSocketClient } = yield* promise(() => import('../../../core/src/mcp/socket-client.mjs'));
          const socket = yield* orDie(ctx.request.upgrade);
          const outbox = yield* unbounded();
          yield* holdLocation(outbox);
          const state = { attached: false, disconnected: false };
          const transport = McpSocketClient.make({
            send: (text) => offerUnsafe(outbox, text),
            // A failed attach closes the transport before reporting the error; ignore that close so the
            // socket closes with 1011 below instead of a normal 1000.
            close: (code, reason) => {
              if (state.attached) offerUnsafe(outbox, new CloseEvent(code, reason));
            }
          });
          const decoder = new TextDecoder();
          yield* mcp.attach(name, transport).pipe(
            tap(
              () => sync(() => {
                state.attached = true;
              })
            ),
            catch_(
              (error) => state.disconnected ? logInfo("client MCP disconnected during initialize", { name, error: error.message }) : logError("client MCP attach failed", { name, error: error.message }).pipe(
                andThen(
                  sync(() => offerUnsafe(outbox, new CloseEvent(1011, "attach failed")))
                )
              )
            ),
            forkScoped
          );
          yield* runPtySocket({
            socket,
            outbox,
            // Frames should be text, but binary frames are accepted and decoded as UTF-8.
            onMessage: (message) => sync(() => transport.deliver(typeof message === "string" ? message : decoder.decode(message))),
            detach: () => {
              state.disconnected = true;
              transport.ended();
            }
          });
          return empty();
        }).pipe(scoped, provide(locations.get(ref)), locationErrors);
      })
    );
  })
);

export { McpHandler };
