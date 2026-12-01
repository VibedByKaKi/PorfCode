import { Service as Service$1 } from '../../../core/src/persistent-pty/index.mjs';
import { Service } from '../../../core/src/pty/ticket.mjs';
import { ServiceUnavailableError, InvalidRequestError, ForbiddenError, PtyNotFoundError } from '../../../protocol/src/errors.mjs';
import '../../../protocol/src/groups/persistent-pty.mjs';
import { Api } from '../api.mjs';
import { CorsConfig, isAllowedRequestOrigin } from '../cors.mjs';
import { makeArtifact } from './artifact.mjs';
import { makeBlob } from './blob.mjs';
import { makeBrowserTunnel } from './experimental/browser-tunnel.mjs';
import { makeAutomation } from './automation.mjs';
import { makeJob } from './job.mjs';
import { makeMachine, makeMachineLink } from './machine.mjs';
import { makeMediaGet } from './media.mjs';
import { makePush } from './push.mjs';
import { makeSpace } from './space.mjs';
import { runPtySocket } from './pty-socket.mjs';
import { PTY_CONNECT_TOKEN_HEADER, PTY_CONNECT_TOKEN_HEADER_VALUE, PTY_CONNECT_TICKET_QUERY } from '../../../protocol/src/groups/pty.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn, catchTags, orDie, succeed, void as void_, ignore, catchTag } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { HttpServerRequest } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerRequest.mjs';
import { empty } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';
import { unbounded, offerUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { CloseEvent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/socket/Socket.mjs';

const PersistentPtyHandler = group(
  Api,
  "server.experimental",
  (handlers) => gen(function* () {
    const tickets = yield* Service;
    const cors = yield* CorsConfig;
    const pty = yield* Service$1;
    const artifact = yield* makeArtifact;
    const job = yield* makeJob;
    const space = yield* makeSpace;
    const mediaGet = yield* makeMediaGet;
    const blob = yield* makeBlob;
    const automation = yield* makeAutomation;
    const machine = yield* makeMachine;
    const machineLink = yield* makeMachineLink;
    const browserTunnel = yield* makeBrowserTunnel;
    const push = yield* makePush;
    return handlers.handleRaw("media.get", (ctx) => mediaGet(ctx.params.hash, ctx.request)).handle("blob.list", (ctx) => blob.list(ctx.query)).handleRaw("blob.create", (ctx) => blob.create(ctx.query, ctx.request)).handle("blob.get", (ctx) => blob.get(ctx.params.blobID)).handleRaw("blob.content", (ctx) => blob.content(ctx.params.blobID, ctx.request)).handle("blob.update", (ctx) => blob.update(ctx.params.blobID, ctx.payload)).handle("blob.remove", (ctx) => blob.remove(ctx.params.blobID)).handleRaw("browser.tunnel", (ctx) => browserTunnel(ctx.request)).handle("job.list", (ctx) => job.list(ctx.query)).handle("job.cancel", (ctx) => job.cancel(ctx.params.id)).handleRaw("machine.link", (ctx) => machineLink(ctx.request)).handle("machine.list", () => machine.list()).handle("machine.add", (ctx) => machine.add(ctx.payload)).handle("machine.remove", (ctx) => machine.remove(ctx.params.name)).handle("push.get", () => push.get()).handle("push.device.register", (ctx) => push.register(ctx.params.deviceID, ctx.payload)).handle("push.device.remove", (ctx) => push.remove(ctx.params.deviceID)).handle("push.device.update", (ctx) => push.update(ctx.params.deviceID, ctx.payload)).handle("push.device.session.set", (ctx) => push.setDeviceBell(ctx.params.deviceID, ctx.params.sessionID, ctx.payload)).handle("push.device.session.remove", (ctx) => push.removeDeviceBell(ctx.params.deviceID, ctx.params.sessionID)).handle("push.session.set", (ctx) => push.setSessionBell(ctx.params.sessionID, ctx.payload)).handle("push.session.remove", (ctx) => push.removeSessionBell(ctx.params.sessionID)).handle("push.settings.set", (ctx) => push.setSettings(ctx.payload)).handle("space.write", (ctx) => space.write(ctx.payload.changes)).handle("space.sync", (ctx) => space.sync(ctx.payload.spaces)).handle("space.subscribe", (ctx) => space.subscribe(ctx.payload)).handle("space.unsubscribe", (ctx) => space.unsubscribe(ctx.payload)).handle("space.reset", () => space.reset()).handle("artifacts.providers", (ctx) => artifact.providers(ctx.query, ctx.request)).handle("artifacts.list", (ctx) => artifact.list(ctx.query, ctx.request)).handle("artifacts.create", (ctx) => artifact.create(ctx.query, ctx.payload, ctx.request)).handle("artifacts.get", (ctx) => artifact.get(ctx.params.artifactID, ctx.query, ctx.request)).handle("artifacts.update", (ctx) => artifact.update(ctx.params.artifactID, ctx.query, ctx.payload, ctx.request)).handle("artifacts.delete", (ctx) => artifact.remove(ctx.params.artifactID, ctx.query, ctx.request)).handleRaw("artifacts.view", (ctx) => artifact.view(ctx.params.artifactID, ctx.query, ctx.request)).handle("automation.create", (ctx) => automation.create(ctx.payload)).handle("automation.list", (ctx) => automation.list(ctx.query)).handle("automation.get", (ctx) => automation.get(ctx.params.automationID)).handle("automation.pause", (ctx) => automation.pause(ctx.params.automationID)).handle("automation.resume", (ctx) => automation.resume(ctx.params.automationID)).handle("automation.delete", (ctx) => automation.remove(ctx.params.automationID)).handle(
      "persistentPty.read",
      fn(function* (ctx) {
        return { data: yield* pty.read(ctx.params.sessionID, ctx.query.lines).pipe(mapUnavailable) };
      })
    ).handle(
      "persistentPty.list",
      fn(function* (ctx) {
        return { data: yield* pty.list(ctx.params.sessionID).pipe(mapUnavailable) };
      })
    ).handle(
      "persistentPty.create",
      fn(function* (ctx) {
        return {
          data: yield* pty.create(ctx.params.sessionID, {
            command: ctx.payload.command,
            args: ctx.payload.args,
            cwd: ctx.payload.cwd,
            title: ctx.payload.title,
            env: ctx.payload.env,
            cols: ctx.payload.size?.cols,
            rows: ctx.payload.size?.rows
          }).pipe(
            catchTags({
              "PersistentPty.InvalidCwdError": (error) => new InvalidRequestError({ message: error.message, kind: "invalid_cwd", field: "cwd" }),
              "PersistentPty.UnavailableError": unavailable
            })
          )
        };
      })
    ).handle(
      "persistentPty.shutdown",
      fn(function* () {
        yield* pty.shutdown().pipe(mapUnavailable);
        return NoContent.make();
      })
    ).handle(
      "persistentPty.handoff",
      fn(function* () {
        return { handoff: yield* pty.handoff().pipe(mapUnavailable) };
      })
    ).handle(
      "persistentPty.get",
      fn(function* (ctx) {
        return { data: yield* pty.get(ctx.params.ptyID).pipe(mapTerminalError) };
      })
    ).handle(
      "persistentPty.update",
      fn(function* (ctx) {
        if (ctx.payload.size)
          yield* pty.resize(ctx.params.ptyID, ctx.payload.size.cols, ctx.payload.size.rows, ctx.payload.attachmentID).pipe(mapTerminalError);
        if (ctx.payload.title === void 0) return { data: yield* pty.get(ctx.params.ptyID).pipe(mapTerminalError) };
        return { data: yield* pty.rename(ctx.params.ptyID, ctx.payload.title).pipe(mapTerminalError) };
      })
    ).handle(
      "persistentPty.snapshot",
      fn(function* (ctx) {
        return { data: yield* pty.snapshot(ctx.params.ptyID).pipe(mapTerminalError) };
      })
    ).handle(
      "persistentPty.remove",
      fn(function* (ctx) {
        yield* pty.remove(ctx.params.ptyID).pipe(mapTerminalError);
        return NoContent.make();
      })
    ).handle(
      "persistentPty.connectToken",
      fn(function* (ctx) {
        const request = yield* HttpServerRequest;
        if (request.headers[PTY_CONNECT_TOKEN_HEADER] !== PTY_CONNECT_TOKEN_HEADER_VALUE || !isAllowedRequestOrigin(request.headers.origin, request.headers.host, cors))
          return yield* new ForbiddenError({ message: "Invalid persistent PTY connect token request" });
        yield* pty.get(ctx.params.ptyID).pipe(mapTerminalError);
        return { data: yield* tickets.issue({ ptyID: ctx.params.ptyID }) };
      })
    ).handleRaw(
      "persistentPty.connect",
      fn("PersistentPtyHandler.connect")(function* (ctx) {
        if (!isAllowedRequestOrigin(ctx.request.headers.origin, ctx.request.headers.host, cors))
          return empty({ status: 403 });
        const url = new URL(ctx.request.url, "http://localhost");
        const ticket = url.searchParams.get(PTY_CONNECT_TICKET_QUERY);
        if (ticket && !(yield* tickets.consume({ ticket, ptyID: ctx.params.ptyID })))
          return empty({ status: 403 });
        const cursor = Number(url.searchParams.get("cursor") ?? "0");
        const role = url.searchParams.get("role") === "observer" ? "observer" : "controller";
        const framedInput = url.searchParams.get("input_protocol") === "1";
        const attachmentID = url.searchParams.get("attachment_id") ?? crypto.randomUUID();
        if (!Number.isSafeInteger(cursor) || cursor < 0) return empty({ status: 400 });
        const socket = yield* orDie(ctx.request.upgrade);
        const outbox = yield* unbounded();
        let attachment;
        const onOpen = gen(function* () {
          attachment = yield* pty.attach(ctx.params.ptyID, {
            cursor,
            attachmentID,
            role,
            takeover: url.searchParams.get("takeover") === "true",
            onEvent: (event) => {
              if (event.type === "output") offerUnsafe(outbox, event.data);
              if (event.type === "resized")
                offerUnsafe(
                  outbox,
                  JSON.stringify({ ...event, checkpoint: Buffer.from(event.checkpoint).toString("base64") })
                );
              if (event.type !== "output" && event.type !== "resized")
                offerUnsafe(outbox, JSON.stringify(event));
            },
            onEnd: () => offerUnsafe(outbox, new CloseEvent(1e3))
          }).pipe(
            catchTags({
              "PersistentPty.NotFoundError": () => succeed(void 0),
              "PersistentPty.UnavailableError": () => succeed(void 0)
            })
          );
          if (!attachment) {
            offerUnsafe(outbox, new CloseEvent(4404, "terminal unavailable"));
            return;
          }
          offerUnsafe(
            outbox,
            JSON.stringify({
              type: "attached",
              attachmentID,
              inputProtocol: framedInput ? 1 : 0,
              info: attachment.info,
              role: attachment.role,
              generation: attachment.generation,
              replay: {
                requestedOffset: attachment.replay.requestedOffset,
                availableOffset: attachment.replay.availableOffset,
                endOffset: attachment.replay.endOffset,
                truncated: attachment.replay.truncated
              }
            })
          );
          if (attachment.replay.data.length > 0) offerUnsafe(outbox, attachment.replay.data);
          offerUnsafe(
            outbox,
            JSON.stringify({ type: "replay_complete", endOffset: attachment.replay.endOffset })
          );
          attachment.activate();
        });
        yield* runPtySocket({
          socket,
          outbox,
          onOpen,
          onMessage: (message) => {
            if (!attachment) return void_;
            const data = typeof message === "string" ? Buffer.from(message) : message;
            if (!framedInput)
              return pty.input(ctx.params.ptyID, attachmentID, attachment.info.size.cols, attachment.info.size.rows, data).pipe(ignore);
            if (data.byteLength < 5) return void_;
            const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
            const type = data[0];
            const cols = view.getUint16(1);
            const rows = view.getUint16(3);
            if (type !== 0 && type !== 1 || cols === 0 || rows === 0) return void_;
            if (type === 0) return pty.control(ctx.params.ptyID, attachmentID, cols, rows).pipe(ignore);
            return pty.input(ctx.params.ptyID, attachmentID, cols, rows, data.subarray(5)).pipe(ignore);
          },
          detach: () => attachment?.detach()
        });
        return empty();
      })
    );
  })
);
const mapUnavailable = (effect) => effect.pipe(catchTag("PersistentPty.UnavailableError", unavailable));
const mapTerminalError = (effect) => effect.pipe(
  catchTags({
    "PersistentPty.NotFoundError": notFound,
    "PersistentPty.UnavailableError": unavailable
  })
);
const notFound = (error) => new PtyNotFoundError({ ptyID: error.ptyID, message: `PTY session not found: ${error.ptyID}` });
const unavailable = (error) => new ServiceUnavailableError({ message: error.message, service: "opencode-pty" });

export { PersistentPtyHandler };
