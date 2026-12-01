import * as Drive from "./simulation.mjs";
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { resolve } from '../manifest.mjs';
import { createHarness } from './actions.mjs';
import { create as create$1 } from './renderer.mjs';
import { start } from './server.mjs';
import { createCliRenderer2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-3npdqdk0.mjs';
import { fn, acquireRelease, promise, tryPromise, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { String, withDefault } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Config.mjs';

const create = fn("Drive.create")(function* (options, version) {
  const headless = (yield* String("OPENCODE_DRIVE_RENDERER").pipe(withDefault("visible"))) === "headless";
  const manifest = yield* resolve();
  const renderer = headless ? yield* create$1(options, manifest.recording?.timeline, manifest.viewport) : yield* acquireRelease(
    tryPromise(() => createCliRenderer2(options)),
    (renderer2) => promise(async () => {
      if (!renderer2.isDestroyed) renderer2.destroy();
      await renderer2.closed;
    })
  );
  if (!headless && manifest.viewport) renderer.resize(manifest.viewport.cols, manifest.viewport.rows);
  const server = yield* start(
    createHarness(renderer),
    manifest.endpoints.ui,
    version
  );
  yield* sync(() => process.stderr.write(`opencode drive ui websocket: ${server.url}
`));
  return renderer;
});

export { simulation as Drive, create };
