import * as EnvironmentDriver from "./driver.mjs";
import { makeFiles } from './exec-defaults.mjs';
import { Failed } from './files.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcessSpawner.mjs';
import { mapError, flatMap, scoped } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { systemError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PlatformError.mjs';

const lazy = (acquire, config) => {
  const spawner = make(
    (command) => acquire.pipe(
      mapError(
        (cause) => systemError({
          _tag: "Unknown",
          module: config.module,
          method: "spawn",
          description: config.spawnDescription,
          cause
        })
      ),
      flatMap((driver) => driver.spawner.spawn(command))
    )
  );
  const withFiles = (path, use) => scoped(
    acquire.pipe(
      mapError((cause) => new Failed({ path, cause })),
      flatMap((driver) => use(makeFiles(driver)))
    )
  );
  const overrides = {
    read: (path, range) => withFiles(path, (files) => files.read(path, range)),
    write: (path, bytes) => withFiles(path, (files) => files.write(path, bytes)),
    stat: (path) => withFiles(path, (files) => files.stat(path)),
    list: (path) => withFiles(path, (files) => files.list(path)),
    remove: (path) => withFiles(path, (files) => files.remove(path)),
    move: (from, to) => withFiles(from, (files) => files.move(from, to)),
    mkdir: (path) => withFiles(path, (files) => files.mkdir(path)),
    append: (path, bytes) => withFiles(path, (files) => files.append(path, bytes))
  };
  return { spawner, overrides, options: config.options };
};

export { lazy };
