import * as SessionShell from "./shell.mjs";
import { Service } from '../instance/service.mjs';
import { awaitActivation } from '../plugin/service.mjs';
import { Service as Service$1 } from '../shell.mjs';
import { unavailable } from '../shell/result.mjs';
import { current } from './cwd.mjs';
import { fn, gen, catchTag, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const start = fn("SessionShell.start")(function* (input) {
  const instances = yield* Service;
  const context = yield* gen(function* () {
    yield* awaitActivation;
    return {
      cwd: yield* current(input.session.id),
      shell: yield* Service$1
    };
  }).pipe(instances.provide(input.session));
  const info = yield* context.shell.create({
    command: input.command,
    cwd: context.cwd?.absolute ?? input.session.location.directory,
    environment: context.cwd?.environment,
    timeout: 0,
    metadata: { sessionID: input.session.id, background: true }
  });
  return {
    info,
    result: context.shell.result(info),
    output: context.shell.output(info.id, { limit: 1024 * 1024 }).pipe(catchTag("Shell.NotFoundError", () => succeed(unavailable)))
  };
});

export { start };
