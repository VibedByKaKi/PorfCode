import { Commands } from '../commands.mjs';
import { handler } from '../../framework/runtime.mjs';
import { run } from '../../server-process.mjs';
import { fnUntraced, fail } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const serve = handler(
  Commands.commands.serve,
  fnUntraced(function* (input) {
    if (input.service && input.stdio) return yield* fail(new Error("--service and --stdio cannot be combined"));
    return yield* run({
      mode: input.service ? "service" : input.stdio ? "stdio" : "default",
      hostname: getOrUndefined(input.hostname),
      port: getOrUndefined(input.port),
      cors: input.cors.length > 0 ? input.cors : void 0
    });
  })
);

export { serve as default };
