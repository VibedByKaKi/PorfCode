import { Commands } from '../commands.mjs';
import { handler } from '../../framework/runtime.mjs';
import { resolve } from '../../services/server-connection.mjs';
import { Service } from '../../config/config.mjs';
import { resolve as resolve$1 } from '../../../../tui/src/config/index.mjs';
import { Service as Service$1 } from '../../../../util/src/global.mjs';
import { gen, promise, runPromiseWith } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { FileSystem } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';
import { make } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const mini = handler(
  Commands.commands.mini,
  (input) => gen(function* () {
    const { runMini, validateMiniTerminal } = yield* promise(() => import('../../mini.mjs'));
    yield* promise(async () => validateMiniTerminal());
    const server = yield* resolve({
      mismatch: "replace"
    });
    const config = yield* Service;
    const global$1 = yield* Service$1;
    const resolved = resolve$1(yield* config.get(), { terminalSuspend: process.platform !== "win32" });
    const fileSystem = yield* FileSystem;
    const runServicePromise = runPromiseWith(make(FileSystem, fileSystem));
    const service = server.service;
    yield* promise(
      () => runMini({
        server: {
          endpoint: server.endpoint,
          reconnect: service ? (signal) => runServicePromise(service.reconnect(), { signal }) : void 0
        },
        continue: input.continue,
        session: getOrUndefined(input.session),
        fork: input.fork,
        model: getOrUndefined(input.model),
        agent: getOrUndefined(input.agent),
        prompt: getOrUndefined(input.prompt),
        replay: getOrUndefined(input.replay) ?? resolved.mini?.replay ?? true,
        replayLimit: getOrUndefined(input.replayLimit) ?? resolved.mini?.replay_limit,
        demo: input.demo,
        tuiConfig: resolved,
        config: {
          update: (update) => runServicePromise(config.update(update))
        },
        paths: { home: global$1.home, state: global$1.state, log: global$1.log }
      })
    );
  })
);

export { mini as default };
