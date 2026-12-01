import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { set as set$1 } from '../../../services/service-config.mjs';
import { fn } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const set = handler(
  Commands.commands.service.commands.set,
  fn("cli.service.set")(function* (input) {
    yield* set$1(input.key, input.value, getOrUndefined(input.nestedValue));
  })
);

export { set as default };
