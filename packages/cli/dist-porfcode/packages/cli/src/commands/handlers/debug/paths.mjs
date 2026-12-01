import { EOL } from 'os';
import { Service } from '../../../../../util/src/global.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { databasePath } from '../../../database-path.mjs';
import { fn } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSome } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const paths = handler(
  Commands.commands.debug.commands.paths,
  fn("cli.debug.paths")(function* (input) {
    const global$1 = yield* Service;
    const paths = { ...global$1, db: databasePath(global$1.data) };
    if (isSome(input.name)) {
      process.stdout.write(paths[input.name.value] + EOL);
      return;
    }
    process.stdout.write(
      Object.entries(paths).map(([key, value]) => `${key.padEnd(10)} ${value}${EOL}`).join("")
    );
  })
);

export { paths as default };
