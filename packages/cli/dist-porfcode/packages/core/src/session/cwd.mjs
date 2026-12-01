import * as SessionCwd from "./cwd.mjs";
import { Service } from '../database/database.mjs';
import { Service as Service$3 } from '../environment/environments.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { Service as Service$2, localID } from '../environment/environment.mjs';
import { format as format$1 } from '../environment/path.mjs';
import { Service as Service$1 } from '../flag.mjs';
import { read } from './cwd-store.mjs';
export { readStored, write, writeStored } from './cwd-store.mjs';
import { fn, gen, serviceOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const format = (cwd, path, locationEnvironmentID) => cwd.environment.id === locationEnvironmentID ? path : format$1(cwd.environment.id, path);
const describe = (cwd, locationEnvironmentID) => ({
  path: format(cwd, cwd.absolute, locationEnvironmentID),
  machine: cwd.environment.id === locationEnvironmentID ? void 0 : cwd.environment.id
});
const make = gen(function* () {
  const database = getOrUndefined(yield* serviceOption(Service));
  const flags = getOrUndefined(yield* serviceOption(Service$1));
  const environment = getOrUndefined(yield* serviceOption(Service$2));
  const environments = getOrUndefined(yield* serviceOption(Service$3));
  const resolve = fn("SessionCwd.current")(function* (sessionID) {
    if (!database || !flags || !environment) return void 0;
    if (!(yield* flags.enabled("machines"))) return void 0;
    const cwd = yield* read(database.db, sessionID);
    if (!cwd) return void 0;
    if (cwd.environment.id === environment.id) return { absolute: cwd.absolute, environment };
    if (environment.id !== localID || !environments) return void 0;
    return { absolute: cwd.absolute, environment: yield* environments.get(cwd.environment.id) };
  });
  return { current: resolve };
});
const current = fn("SessionCwd.current")(function* (sessionID) {
  const resolver = yield* make;
  return yield* resolver.current(sessionID);
});

export { current, describe, format, make, read };
