import * as EnvironmentService from "./environment.mjs";
import { node as node$2 } from '../../../util/src/cross-spawn-spawner.mjs';
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { Path } from '../../../util/src/global.mjs';
import path__default from 'node:path';
import { lazy } from './driver.mjs';
import { makeFiles } from './exec-defaults.mjs';
import { node as node$1, Service as Service$1 } from './host.mjs';
import { makeLocalDriver } from './local.mjs';
import { spawner } from './unavailable.mjs';
import { node as node$3, Service as Service$2 } from '../location.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { node as node$4, Service as Service$3 } from './workspace-connector.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fail, map, succeed, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { ChildProcessSpawner } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcessSpawner.mjs';
import { Service as Service$4, Reference } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { String, brand, Struct } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = String.pipe(brand("Environment.ID"));
const localID = ID.make("local");
const Place = Struct({
  absolute: AbsolutePath,
  environment: Struct({ id: ID })
});
class Service extends Service$4()("@opencode/Environment") {
}
const make = (id, driver, options) => ({
  ...driver.options,
  ...options,
  id,
  // `local` and `available` are owned exclusively by the explicit `options` argument so a remote driver can never claim host privileges.
  local: options?.local === true,
  available: options?.available !== false,
  path: options?.path ?? driver.options?.path ?? path__default,
  files: makeFiles(driver),
  spawner: driver.spawner
});
const bare = (spawner$1 = spawner) => make(localID, { spawner: spawner$1 }, { path: path__default.posix, available: false });
const local = (spawner) => make(localID, makeLocalDriver(spawner), {
  local: true,
  home: sync(() => Path.home),
  rg: succeed("rg")
});
const workspace = (id, driver) => make(ID.make(id), driver, {
  shell: "sh",
  rg: succeed("rg"),
  ...driver.options,
  path: driver.options?.path ?? path__default.posix,
  local: false
});
const unavailable = (id, cause) => make(
  id,
  lazy(fail(cause), {
    module: "Environment",
    spawnDescription: cause.message
  }),
  { path: path__default.posix, shell: "sh", available: false }
);
const CurrentWorkingDirectory = Reference("@opencode/Environment/CurrentWorkingDirectory", { defaultValue: () => void 0 });
const workingDirectoryResolver = gen(function* () {
  const location$1 = yield* Service$2;
  const environment = yield* Service;
  const fallback = { absolute: location$1.directory, environment };
  return map(CurrentWorkingDirectory, (cwd) => cwd ?? fallback);
});
const layer = effect(
  Service,
  gen(function* () {
    const host = yield* Service$1;
    const spawner = yield* ChildProcessSpawner;
    const location$1 = yield* Service$2;
    const connector = yield* Service$3;
    if (!location$1.workspaceID) return Service.of(host.available ? local(spawner) : bare(spawner));
    return Service.of(workspace(location$1.workspaceID, yield* connector.connect(location$1.workspaceID)));
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4]
});

export { CurrentWorkingDirectory, ID, Place, Service, bare, local, localID, make, node, unavailable, workingDirectoryResolver, workspace };
