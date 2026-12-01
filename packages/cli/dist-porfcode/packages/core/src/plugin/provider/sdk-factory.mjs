import '../../../../util/src/npm.mjs';
import { resolveModule, importModule } from '../../../../util/src/runtime/import.node.mjs';
import { fnUntraced, orDie, map, promise, die } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const loadSDKFactory = fnUntraced(function* (npm, packageName) {
  const installedPath = packageName.startsWith("file://") ? packageName : yield* npm.add(installSpec(packageName)).pipe(
    orDie,
    map((installed) => resolveModule(installed.name, installed.directory))
  );
  const mod = yield* promise(() => importModule(installedPath));
  const match = Object.keys(mod).find((name) => name.startsWith("create"));
  if (!match) return yield* die(new Error(`Package ${packageName} has no provider factory export`));
  return mod[match];
});
function installSpec(packageName) {
  return /^@ai-sdk\/[^/@]+$/.test(packageName) ? `${packageName}@ai-v6` : packageName;
}

export { loadSDKFactory };
