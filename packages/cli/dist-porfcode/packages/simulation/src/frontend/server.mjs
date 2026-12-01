import * as SimulationServer from "./server.mjs";
import { start as start$1 } from '../control-server.mjs';
import { Frontend, Handshake } from '../../../protocol/src/simulation.mjs';
import { Request as Request$1, Capabilities, Surface } from '../../../protocol/src/simulation/terminal.mjs';
import '../../../protocol/src/simulation/image.mjs';
import { execute, matches, snapshot, state, capture } from './actions.mjs';
import { finish } from './renderer.mjs';
import { fn, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Union, decodeUnknownEffect, fromJsonString } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Request = Union([Frontend.Request, Request$1]);
const decodeRequest = decodeUnknownEffect(fromJsonString(Request));
const capabilities = [...Frontend.Capabilities, ...Capabilities];
function handle(harness, request, version) {
  switch (request.method) {
    case "simulation.handshake":
      return Handshake.dispatch(
        {
          role: "ui",
          server: { name: "opencode", version },
          capabilities,
          surface: Surface
        },
        request.params
      );
    case "ui.capture":
      return capture(harness);
    case "ui.state":
      return sync(() => state(harness));
    case "ui.snapshot":
      return sync(() => snapshot(harness));
    case "ui.matches":
      return sync(() => matches(harness, request.params.text));
    case "ui.recording.finish":
      return finish(harness.renderer);
    case "ui.type":
      return execute(harness, { type: "ui.type", text: request.params.text });
    case "ui.enter":
      return execute(harness, { type: "ui.enter" });
    case "ui.press":
      return execute(harness, {
        type: "ui.press",
        key: request.params.key,
        modifiers: request.params.modifiers
      });
    case "ui.arrow":
      return execute(harness, { type: "ui.arrow", direction: request.params.direction });
    case "ui.focus":
      return execute(harness, { type: "ui.focus", target: request.params.target });
    case "ui.click":
      return execute(harness, {
        type: "ui.click",
        target: request.params.target,
        x: request.params.x,
        y: request.params.y,
        semantic: request.params.semantic
      });
    case "ui.mouse":
      return execute(harness, { type: "ui.mouse", params: request.params });
    case "ui.resize":
      return execute(harness, {
        type: "ui.resize",
        cols: request.params.cols,
        rows: request.params.rows
      });
  }
}
const start = fn("SimulationServer.start")(function* (harness, endpoint, version = "unknown") {
  return yield* start$1({
    endpoint,
    label: "opencode drive ui websocket",
    data: () => ({ drive: true }),
    decode: decodeRequest,
    handle: (_socket, request) => handle(harness, request, version)
  });
});

export { start };
