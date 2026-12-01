import * as CodeModePath from "./path.mjs";
import '../../../codemode/src/codemode/codemode.mjs';
import { make } from '../../../codemode/src/codemode/extension.mjs';
import '../../../codemode/src/codemode/openapi/runtime.mjs';
import '../../../codemode/src/codemode/tool-error.mjs';
import path__default from 'path';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { CurrentWorkingDirectory, Service as Service$1 } from '../environment/environment.mjs';
import { Service } from '../location.mjs';
import { succeed, map, gen, serviceOption, die } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const flavor = (module) => {
  const { posix: _posix, win32: _win32, ...functions } = module;
  const context = module === path__default ? workingContext : succeed({ directory: module.sep, rules: module });
  return {
    ...functions,
    resolve: (...parts) => map(context, (current) => current.rules.resolve(current.directory, ...parts)),
    relative: (from, to) => map(
      context,
      (current) => current.rules.relative(
        current.rules.resolve(current.directory, from),
        current.rules.resolve(current.directory, to)
      )
    )
  };
};
const workingContext = gen(function* () {
  const cwd = yield* CurrentWorkingDirectory;
  if (cwd) return { directory: cwd.absolute, rules: cwd.environment.path };
  const location$1 = yield* serviceOption(Service);
  if (isSome(location$1)) {
    const environment = yield* serviceOption(Service$1);
    return { directory: location$1.value.directory, rules: isSome(environment) ? environment.value.path : path__default };
  }
  return yield* die(new Error("Code Mode path needs a Location."));
});
const extension = make({
  name: "path",
  globals: { path: { ...flavor(path__default), posix: flavor(path__default.posix), win32: flavor(path__default.win32) } }
});

export { extension };
