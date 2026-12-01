import { EOL } from 'node:os';
import { Service } from '../../../../../util/src/npm.mjs';
import { Commands } from '../../commands.mjs';
import { handler } from '../../../framework/runtime.mjs';
import { inspect } from './inventory.mjs';
import { fn, forEach, promise, asVoid, exit, map } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { isSuccess } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { pretty } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';

const update = handler(
  Commands.commands.plugin.commands.update,
  fn("cli.plugin.update")(function* (input) {
    const result = yield* inspect(getOrUndefined(input.target));
    for (const item of result.items) {
      if (!item.error) continue;
      process.stderr.write(`Failed to check ${item.runtime} plugin "${item.name}": ${item.error}${EOL}`);
    }
    const selected = result.items.filter((item) => item.outdated);
    if (!selected.length) {
      process.stdout.write("No plugin updates available" + EOL);
      if (result.items.some((item) => item.error)) process.exitCode = 1;
      return;
    }
    const npm = yield* Service;
    const updated = yield* forEach(
      selected,
      (item) => (item.runtime === "Server" ? promise(() => result.client.plugin.update({ location: result.location, targets: [item.target] })) : npm.update(item.target).pipe(asVoid)).pipe(
        exit,
        map((result2) => ({ item, result: result2 }))
      ),
      { concurrency: "unbounded" }
    );
    for (const item of updated) {
      if (isSuccess(item.result)) {
        process.stdout.write(`Updated ${item.item.runtime} plugin "${item.item.name}"${EOL}`);
        continue;
      }
      process.stderr.write(
        `Failed to update ${item.item.runtime} plugin "${item.item.name}": ${pretty(item.result.cause)}${EOL}`
      );
      process.exitCode = 1;
    }
  })
);

export { update as default };
