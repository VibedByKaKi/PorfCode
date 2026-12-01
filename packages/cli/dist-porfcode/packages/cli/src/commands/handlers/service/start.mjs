import { EOL } from 'os';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { options } from '../../../services/service-config.mjs';
import { fn } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const start = handler(
  Commands.commands.service.commands.start,
  fn("cli.service.start")(function* () {
    const transport = yield* Service.ensure(yield* options());
    process.stdout.write(transport.url + EOL);
  })
);

export { start as default };
