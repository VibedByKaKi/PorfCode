import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { unset as unset$1 } from '../../../services/service-config.mjs';
import { fn } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const unset = handler(
  Commands.commands.service.commands.unset,
  fn("cli.service.unset")(function* (input) {
    yield* unset$1(input.key, getOrUndefined(input.name));
  })
);

export { unset as default };
