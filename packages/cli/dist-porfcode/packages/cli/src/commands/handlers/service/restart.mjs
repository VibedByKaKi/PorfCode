import { EOL } from 'os';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { options } from '../../../services/service-config.mjs';
import { fn } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const restart = handler(
  Commands.commands.service.commands.restart,
  fn("cli.service.restart")(function* () {
    const options$1 = yield* options();
    yield* Service.stop(options$1);
    const transport = yield* Service.ensure(options$1);
    process.stdout.write(transport.url + EOL);
  })
);

export { restart as default };
