import { EOL } from 'os';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { get as get$1 } from '../../../services/service-config.mjs';
import { fn } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const get = handler(
  Commands.commands.service.commands.get,
  fn("cli.service.get")(function* (input) {
    process.stdout.write(
      (yield* get$1(getOrUndefined(input.key), getOrUndefined(input.name))) + EOL
    );
  })
);

export { get as default };
