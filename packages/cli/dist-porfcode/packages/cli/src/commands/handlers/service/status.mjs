import { EOL } from 'os';
import { Service } from '../../../../../client/src/effect/service.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { registrationFile } from '../../../services/service-config.mjs';
import { fn } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const status = handler(
  Commands.commands.service.commands.status,
  fn("cli.service.status")(function* () {
    const found = yield* Service.discover({ file: yield* registrationFile() });
    process.stdout.write((found?.url ?? "stopped") + EOL);
  })
);

export { status as default };
