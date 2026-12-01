import { Service as Service$2 } from '../../../core/src/pty.mjs';
import { chunks, metaFrame, decodeInput } from '../../../core/src/pty/protocol.mjs';
import { Service as Service$1 } from '../../../core/src/pty/ticket.mjs';
import { Service as Service$3 } from '../../../core/src/location.mjs';
import { Service, canonical } from '../../../core/src/location-service-map.mjs';
import { Api } from '../api.mjs';
import { CorsConfig, isAllowedRequestOrigin } from '../cors.mjs';
import { ServiceUnavailableError, ForbiddenError, PtyNotFoundError } from '../../../protocol/src/errors.mjs';
import { PTY_CONNECT_TOKEN_HEADER, PTY_CONNECT_TOKEN_HEADER_VALUE, PTY_CONNECT_TICKET_QUERY } from '../../../protocol/src/groups/pty.mjs';
import { response, requestRef, locationErrors } from '../location.mjs';
import { holdLocation, runPtySocket } from './pty-socket.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn, mapError, catchTag, as, succeed, orDie, catchTags, sync, scoped, provide } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { HttpServerRequest } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerRequest.mjs';
import { empty } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';
import { unbounded, offerUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { CloseEvent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/socket/Socket.mjs';

const notFound = (ptyID) => new PtyNotFoundError({ ptyID, message: `PTY session not found: ${ptyID}` });
const PtyHandler = group(
  Api,
  "server.pty",
  (handlers) => gen(function* () {
    const locations = yield* Service;
    const tickets = yield* Service$1;
    const cors = yield* CorsConfig;
    return handlers.handle(
      "pty.list",
      fn(function* () {
        const pty = yield* Service$2;
        return yield* response(pty.list());
      })
    ).handle(
      "pty.create",
      fn(function* (ctx) {
        const pty = yield* Service$2;
        const location$1 = yield* Service$3;
        return yield* response(
          pty.create({
            ...ctx.payload,
            cwd: ctx.payload.cwd || location$1.directory
          }).pipe(
            mapError((error) => new ServiceUnavailableError({ message: error.message, service: "pty" }))
          )
        );
      })
    ).handle(
      "pty.get",
      fn(function* (ctx) {
        const pty = yield* Service$2;
        return yield* response(
          pty.get(ctx.params.ptyID).pipe(catchTag("Pty.NotFoundError", () => notFound(ctx.params.ptyID)))
        );
      })
    ).handle(
      "pty.update",
      fn(function* (ctx) {
        const pty = yield* Service$2;
        return yield* response(
          pty.update(ctx.params.ptyID, ctx.payload).pipe(catchTag("Pty.NotFoundError", () => notFound(ctx.params.ptyID)))
        );
      })
    ).handle(
      "pty.remove",
      fn(function* (ctx) {
        const pty = yield* Service$2;
        yield* pty.remove(ctx.params.ptyID).pipe(catchTag("Pty.NotFoundError", () => notFound(ctx.params.ptyID)));
        return NoContent.make();
      })
    ).handle(
      "pty.connectToken",
      fn(function* (ctx) {
        const request = yield* HttpServerRequest;
        if (request.headers[PTY_CONNECT_TOKEN_HEADER] !== PTY_CONNECT_TOKEN_HEADER_VALUE || !isAllowedRequestOrigin(request.headers.origin, request.headers.host, cors))
          return yield* new ForbiddenError({ message: "Invalid PTY connect token request" });
        const pty = yield* Service$2;
        const location$1 = yield* Service$3;
        yield* pty.get(ctx.params.ptyID).pipe(catchTag("Pty.NotFoundError", () => notFound(ctx.params.ptyID)));
        return yield* response(
          tickets.issue({
            ptyID: ctx.params.ptyID,
            directory: location$1.directory,
            workspaceID: location$1.workspaceID
          })
        );
      })
    ).handleRaw(
      "pty.connect",
      fn("PtyHandler.connect")(function* (ctx) {
        if (!isAllowedRequestOrigin(ctx.request.headers.origin, ctx.request.headers.host, cors))
          return empty({ status: 403 });
        const ref = canonical(requestRef(ctx.request));
        const url = new URL(ctx.request.url, "http://localhost");
        const ticket = url.searchParams.get(PTY_CONNECT_TICKET_QUERY);
        if (ticket && !(yield* tickets.consume({
          ticket,
          ptyID: ctx.params.ptyID,
          directory: ref.directory,
          workspaceID: ref.workspaceID
        })))
          return empty({ status: 403 });
        return yield* gen(function* () {
          const pty = yield* Service$2;
          const exists = yield* pty.get(ctx.params.ptyID).pipe(
            as(true),
            catchTag("Pty.NotFoundError", () => succeed(false))
          );
          if (!exists) return empty({ status: 404 });
          const parsedCursor = url.searchParams.get("cursor");
          const cursorNumber = parsedCursor === null ? void 0 : Number(parsedCursor);
          const cursor = cursorNumber !== void 0 && Number.isSafeInteger(cursorNumber) && cursorNumber >= -1 ? cursorNumber : void 0;
          const socket = yield* orDie(ctx.request.upgrade);
          const outbox = yield* unbounded();
          yield* holdLocation(outbox);
          const attachment = yield* pty.attach(ctx.params.ptyID, {
            cursor,
            onData: (chunk) => offerUnsafe(outbox, chunk),
            onEnd: () => offerUnsafe(outbox, new CloseEvent(1e3))
          }).pipe(
            catchTags({
              "Pty.NotFoundError": () => sync(() => {
                offerUnsafe(outbox, new CloseEvent(4404, "session not found"));
              }),
              "Pty.ExitedError": () => sync(() => {
                offerUnsafe(outbox, new CloseEvent(4404, "session exited"));
              })
            })
          );
          if (attachment) {
            for (const chunk of chunks(attachment.replay)) offerUnsafe(outbox, chunk);
            offerUnsafe(outbox, metaFrame(attachment.cursor));
            attachment.activate();
          }
          yield* runPtySocket({
            socket,
            outbox,
            onMessage: (message) => sync(() => {
              if (!attachment) return;
              const decoded = decodeInput(message);
              if (decoded !== void 0) attachment.write(decoded);
            }),
            detach: () => attachment?.detach()
          });
          return empty();
        }).pipe(scoped, provide(locations.get(ref)), locationErrors);
      })
    );
  })
);

export { PtyHandler };
