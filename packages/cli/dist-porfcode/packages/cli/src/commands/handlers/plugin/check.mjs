import { EOL } from 'node:os';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { inspect, format } from './inventory.mjs';
import { fn } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const check = handler(
  Commands.commands.plugin.commands.check,
  fn("cli.plugin.check")(function* (input) {
    const result = yield* inspect(getOrUndefined(input.target));
    process.stdout.write((format(result.items) || "No package plugins found") + EOL);
    if (result.items.some((item) => item.error)) process.exitCode = 1;
  })
);

export { check as default };
