import { Service } from '../../../../../client/src/effect/service.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { registrationFile } from '../../../services/service-config.mjs';
import { fn } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const stop = handler(
  Commands.commands.service.commands.stop,
  fn("cli.service.stop")(function* () {
    yield* Service.stop({ file: yield* registrationFile() });
  })
);

export { stop as default };
