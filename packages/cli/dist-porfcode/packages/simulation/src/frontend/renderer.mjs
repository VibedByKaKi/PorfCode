import * as SimulationRenderer from "./renderer.mjs";
import { createTestRenderer } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/testing.mjs';
import { Writable } from 'node:stream';
import { Timeline } from '../recording.mjs';
import { fn, acquireRelease, tryPromise, catch as catch_, sync, promise, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const setups = /* @__PURE__ */ new WeakMap();
const recordings = /* @__PURE__ */ new WeakMap();
const create = fn("SimulationRenderer.create")(function* (options, path, viewport) {
  const cols = viewport?.cols ?? 100;
  const rows = viewport?.rows ?? 40;
  const recording = path ? yield* acquireRelease(
    tryPromise(() => Timeline.create(path, cols, rows)),
    (recording2) => tryPromise(() => recording2.finish()).pipe(
      catch_(
        (error) => sync(() => process.stderr.write(`Failed to finish UI recording: ${error}
`))
      )
    )
  ) : void 0;
  const setup = yield* acquireRelease(
    tryPromise(
      () => createTestRenderer({
        ...options,
        width: cols,
        height: rows,
        kittyKeyboard: Boolean(options.useKittyKeyboard),
        ...recording ? {
          // Finishing a recording must not close the live renderer's output sink.
          stdout: new Writable({
            write(chunk, encoding, callback) {
              recording.write(chunk, encoding, callback);
            }
          }),
          bufferedOutput: "stdout"
        } : {}
      })
    ),
    (setup2) => promise(async () => {
      if (!setup2.renderer.isDestroyed) setup2.renderer.destroy();
      await setup2.renderer.closed;
    })
  );
  yield* tryPromise(() => setup.renderer.setupTerminal());
  setups.set(setup.renderer, setup);
  if (recording) recordings.set(setup.renderer, recording);
  return setup.renderer;
});
function recordResize(renderer, cols, rows) {
  recordings.get(renderer)?.resize(cols, rows);
}
function recordPointer(renderer, action, x, y) {
  recordings.get(renderer)?.pointer(action, x, y);
}
function setupFor(renderer) {
  return setups.get(renderer);
}
function finish(renderer) {
  const recording = recordings.get(renderer);
  if (!recording) return fail(new Error("UI recording is not available"));
  return tryPromise(async () => {
    if (renderer.isDestroyed) await renderer.closed;
    return recording.finish();
  });
}

export { create, finish, recordPointer, recordResize, setupFor };
