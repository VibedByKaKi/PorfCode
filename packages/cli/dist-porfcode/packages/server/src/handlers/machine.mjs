import { node as node$2, Service as Service$3 } from '../../../core/src/app.mjs';
import { parseInline } from '../../../core/src/config.mjs';
import '../../../util/src/process.mjs';
import '../../../core/src/environment/files.mjs';
import { ID } from '../../../core/src/environment/environment.mjs';
import { enabled, Overrides, resolve } from '../../../core/src/flag.mjs';
import '../../../core/src/location.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import '../../../util/src/effect/layer-node.mjs';
import '../../../core/src/instance.mjs';
import '../../../core/src/location-lifecycle.mjs';
import { Service as Service$1, node as node$1 } from '../../../core/src/location-service-map.mjs';
import { MAX_FRAME as MAX_FRAME$1, MIN_FRAME as MIN_FRAME$1, MAX_MESSAGE } from '../../../core/src/machine/frames.mjs';
import '../../../core/src/machine/identity.mjs';
import { listen } from '../../../core/src/machine/iroh.mjs';
import { decode } from '../../../core/src/machine/join.mjs';
import { serve, Closed } from '../../../core/src/machine/link.mjs';
import { Service as Service$4 } from '../../../core/src/machine/machines.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { ForbiddenError, MachineNotFoundError, InvalidRequestError, ConflictError } from '../../../protocol/src/errors.mjs';
import { isWebSocketUpgrade } from '../../../protocol/src/groups/machine.mjs';
import { Service, node } from '../../../util/src/global.mjs';
import { IncomingMessage } from 'node:http';
import WebSocketServer from '../../../../_virtual/websocket-server.mjs';
import '../../../../_virtual/stream.mjs';
import '../../../../_virtual/extension.mjs';
import '../../../../_virtual/permessage-deflate.mjs';
import '../../../../_virtual/receiver.mjs';
import '../../../../_virtual/sender.mjs';
import '../../../../_virtual/subprotocol.mjs';
import '../../../../_virtual/websocket.mjs';
import { gen, serviceOption, provide, orElseSucceed, map, context, scope, cached, acquireRelease, callback, void as void_, timeoutOption, sync, fn, option, succeed, onError, forkScoped, scoped, tapError, logWarning, catchTag, fail, catchTags, die, mapError, addFinalizer, sleep } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined, none, isSome, isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { Ref } from '../../../schema/src/location.mjs';
import { Reference, Service as Service$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { provide as provide$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { toIncomingMessage } from '../../../../node_modules/.bun/@effect_platform-node@4.1.0_cdfe17b7ee0d326d/node_modules/@effect/platform-node/dist/NodeHttpServerRequest.mjs';
import { empty } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';
import { withLoggerDisabled } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpMiddleware.mjs';
import { fromWebSocket } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/socket/Socket.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { makeUnsafe as makeUnsafe$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Latch.mjs';

const MAX_HANDSHAKES = 32;
const MAX_FRAME = MAX_FRAME$1;
const MIN_FRAME = MIN_FRAME$1;
const MAX_WAITING = MAX_MESSAGE;
const STALL = "60 seconds";
const PING = "30 seconds";
const CLOSING = "5 seconds";
const STOPPING = "1 second";
const CLOSE = 1008;
const Watch = Reference("@opencode/MachineLink/Watch", {
  defaultValue: () => () => {
  }
});
const baseConfigMachinesEnabled = gen(function* () {
  const global$1 = yield* Service;
  const locations = yield* Service$1;
  return enabled("machines").pipe(
    provide(locations.get(Ref.make({ directory: AbsolutePath.make(global$1.config) }))),
    orElseSucceed(() => false)
  );
});
var MachinesFlag;
((MachinesFlag2) => {
  class Service extends Service$2()("@opencode/MachineLink/MachinesFlag") {
  }
  MachinesFlag2.Service = Service;
  MachinesFlag2.node = makeGlobalNode({
    service: Service,
    layer: effect(
      Service,
      map(baseConfigMachinesEnabled, (enabled) => Service.of({ enabled }))
    ),
    deps: [node, node$1]
  });
  MachinesFlag2.inline = (content) => makeGlobalNode({
    service: Service,
    layer: effect(
      Service,
      gen(function* () {
        const app = yield* Service$3;
        const document = content !== void 0 ? parseInline(content) : none();
        const entries = isSome(document) ? [document.value] : [];
        return Service.of({
          enabled: map(
            Overrides,
            (overrides) => resolve({ entries, channel: app.channel, overrides }).machines.enabled
          )
        });
      })
    ),
    deps: [node$2]
  });
})(MachinesFlag || (MachinesFlag = {}));
const machinesEnabled = gen(function* () {
  const flag = getOrUndefined(yield* serviceOption(MachinesFlag.Service));
  if (flag) return flag.enabled;
  return yield* baseConfigMachinesEnabled;
});
const drop = (socket) => {
  socket.close(CLOSE);
  socket.terminate();
};
const upgrade = (sockets, request) => acquireRelease(
  callback((resume) => {
    const refused = () => resume(fail(new Closed()));
    if (request.socket.destroyed) return refused();
    request.socket.once("close", refused);
    sockets.handleUpgrade(request, request.socket, Buffer.alloc(0), (socket) => {
      request.socket.off("close", refused);
      socket.on("message", (data) => {
        if ([data].flat().reduce((bytes, part) => bytes + part.byteLength, 0) < MIN_FRAME) drop(socket);
      });
      resume(succeed(socket));
    });
  }),
  (socket) => gen(function* () {
    const gone = callback((resume) => {
      if (socket.readyState === socket.CLOSED) return resume(void_);
      socket.once("close", () => resume(void_));
    });
    socket.close(CLOSE);
    if (isNone(yield* timeoutOption(gone, CLOSING))) socket.terminate();
  })
);
const carrier = (reader, transport) => {
  const waiting = [];
  return {
    describe: () => ({ type: "websocket" }),
    send: (message) => gen(function* () {
      const taken = makeUnsafe$1();
      transport.send(message, () => taken.openUnsafe());
      while (true) {
        const held = transport.bufferedAmount;
        if (isSome(yield* timeoutOption(taken.await, STALL))) return;
        if (transport.bufferedAmount >= held) return transport.terminate();
      }
    }),
    receive: gen(function* () {
      if (waiting.length === 0) {
        const read = yield* reader.pull;
        if (read.reduce((bytes, message2) => bytes + message2.length, 0) > MAX_WAITING) return yield* new Closed();
        waiting.push(...read);
      }
      const message = waiting.shift();
      if (message === void 0 || typeof message === "string") return yield* new Closed();
      return message;
    }).pipe(mapError(() => new Closed()))
  };
};
const keepalive = (transport) => gen(function* () {
  const interval = { heard: true, paused: false };
  const heard = () => {
    interval.heard = true;
  };
  const events = ["pong", "ping", "message"];
  events.forEach((event) => transport.on(event, heard));
  yield* addFinalizer(() => sync(() => events.forEach((event) => transport.off(event, heard))));
  while (interval.heard || interval.paused || transport.isPaused) {
    interval.heard = false;
    interval.paused = transport.isPaused;
    transport.ping();
    yield* sleep(PING);
  }
  transport.terminate();
}).pipe(scoped);
const makeMachineLink = gen(function* () {
  const enabled = yield* machinesEnabled;
  const services = yield* context();
  const handshakes = makeUnsafe(MAX_HANDSHAKES);
  const scope$1 = yield* scope;
  const watch = yield* Watch;
  const server = yield* cached(
    acquireRelease(
      sync(() => {
        const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME });
        watch(sockets);
        return sockets;
      }),
      (sockets) => gen(function* () {
        sockets.clients.forEach((socket) => socket.close(CLOSE));
        const empty = callback((resume) => sockets.close(() => resume(void_)));
        if (isNone(yield* timeoutOption(empty, STOPPING)))
          sockets.clients.forEach((socket) => socket.terminate());
      })
    ).pipe(provide$1(scope$1))
  );
  return fn("MachineLink.serve")(function* (request) {
    const incoming = toIncomingMessage(request);
    if (!(incoming instanceof IncomingMessage) || !isWebSocketUpgrade(request) || isNone(yield* option(request.upgrade)) || !(yield* enabled))
      return empty({ status: 404 });
    return yield* gen(function* () {
      const sockets = yield* server;
      const admitted = yield* handshakes.withPermitsIfAvailable(1)(
        gen(function* () {
          const transport = yield* upgrade(sockets, incoming);
          yield* withLoggerDisabled(void_);
          const socket = yield* fromWebSocket(succeed(transport));
          const link = yield* serve(carrier(yield* socket.reader, transport)).pipe(
            // A stranger gives up its place with its connection: the time to answer a close is for machines.
            onError(() => sync(() => drop(transport)))
          );
          return { transport, link };
        })
      );
      if (isNone(admitted)) return empty({ status: 503 });
      yield* forkScoped(keepalive(admitted.value.transport));
      const machines = yield* Service$4;
      yield* machines.connect(admitted.value.link.machine, admitted.value.link.connection);
      return empty();
    }).pipe(
      scoped,
      // A WebSocket handshake `ws` refused, a refused link and a machine removed since it: one quiet close.
      orElseSucceed(() => empty()),
      provide(services)
    );
  });
});
const makeMachine = gen(function* () {
  const enabled = yield* machinesEnabled;
  const machines = yield* Service$4;
  const requireEnabled = gen(function* () {
    if (yield* enabled) return;
    return yield* new ForbiddenError({ message: "Machines are disabled; enable experimental.machines" });
  });
  const iroh = yield* cached(
    listen(enabled).pipe(
      tapError(
        (error) => logWarning("Machines connect over WebSockets only: Iroh is unavailable", error)
      ),
      option,
      provide$1(yield* scope),
      provide(yield* context())
    )
  );
  yield* forkScoped(
    gen(function* () {
      const list = yield* machines.list();
      if (list.length === 0) return;
      const on = yield* enabled;
      if (on) yield* iroh;
    })
  );
  return {
    list: fn("MachineHandler.list")(function* () {
      yield* requireEnabled;
      return { data: yield* machines.list() };
    }),
    add: fn("MachineHandler.add")(function* (payload) {
      yield* requireEnabled;
      const id = yield* machines.add(payload.name).pipe(
        catchTag("Machines.AlreadyExists", (error) => succeed(error.machine)),
        catchTag(
          "Machines.InvalidName",
          (error) => fail(new InvalidRequestError({ message: error.message, kind: "invalid_name", field: "name" }))
        )
      );
      const reach = isSome(yield* iroh) ? [{ type: "iroh" }, ...payload.reach] : payload.reach;
      const join = yield* machines.invite(id, { reach, replace: payload.replace }).pipe(
        catchTags({
          "Machines.AlreadyPaired": (error) => fail(new ConflictError({ message: error.message, resource: error.machine })),
          "Machines.NotFound": (error) => fail(new MachineNotFoundError({ machine: error.machine, message: error.message })),
          "Identity.InvalidKey": (error) => die(error)
        })
      );
      const decoded = getOrUndefined(decode(join));
      if (!decoded) return yield* die(new Error("Server produced an unreadable join string"));
      return { data: { name: id, join, expires: decoded.expires, reach: decoded.reach } };
    }),
    remove: fn("MachineHandler.remove")(function* (name) {
      yield* requireEnabled;
      if (!(yield* machines.remove(ID.make(name))))
        return yield* new MachineNotFoundError({ machine: name, message: `No machine named ${JSON.stringify(name)}.` });
      return NoContent.make();
    })
  };
});

export { CLOSE, MAX_FRAME, MAX_HANDSHAKES, MIN_FRAME, MachinesFlag, Watch, carrier, keepalive, machinesEnabled, makeMachine, makeMachineLink, upgrade };
