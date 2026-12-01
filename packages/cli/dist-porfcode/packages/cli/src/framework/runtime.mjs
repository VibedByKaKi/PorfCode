import * as Runtime from "./runtime.mjs";
import { PrintLogs } from '../commands/commands.mjs';
import '../../../util/src/global.mjs';
import '../services/updater.mjs';
import '../config/config.mjs';
import '../../../util/src/npm.mjs';
import { run as run$1, withGlobalFlags, withHandler, withSubcommands } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/cli/Command.mjs';
import { gen, promise } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

function handler(_node, run2) {
  return run2;
}
function handlers(root, handlers2) {
  const result = [];
  function add(node, value) {
    if (typeof value === "function") {
      result.push({ spec: node.spec, load: value });
      for (const alias of node.aliases) result.push({ spec: alias.spec, load: value });
      return;
    }
    if (value.$) {
      result.push({ spec: node.spec, load: value.$ });
      for (const alias of node.aliases) result.push({ spec: alias.spec, load: value.$ });
    }
    for (const [name, child] of Object.entries(node.commands)) add(child, value[name]);
  }
  add(root, handlers2);
  return result;
}
function run(commands, handlers2, options) {
  return run$1(provide(commands, handlers2).pipe(withGlobalFlags([PrintLogs])), options);
}
function provide(node, handlers2) {
  const handler2 = handlers2.find((handler3) => handler3.spec === node.spec);
  const spec = handler2 ? node.spec.pipe(
    withHandler(
      (input) => gen(function* () {
        if (yield* PrintLogs) process.env.OPENCODE_PRINT_LOGS = "1";
        const module = yield* promise(handler2.load);
        return yield* module.default(input);
      })
    )
  ) : node.spec;
  if (!Object.keys(node.commands).length) return spec;
  const children = Object.values(node.commands);
  return spec.pipe(
    withSubcommands([
      ...children.map((child) => provide(child, handlers2)),
      ...children.flatMap((child) => child.aliases.map((alias) => provide(alias, handlers2)))
    ])
  );
}

export { handler, handlers, run };
