import * as SessionCwdInstructions from "./cwd-instructions.mjs";
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { containsDirectory } from '../../../util/src/path.mjs';
import { eq } from '../../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { node as node$1, Service as Service$1 } from '../database/database.mjs';
import { node as node$3, Service as Service$4 } from '../environment/environments.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { node as node$2, Service as Service$3 } from '../environment/environment.mjs';
import { node as node$4, Service as Service$2, filenames, render as render$1, File } from '../instruction-discovery.mjs';
import { unavailable, removed, make, Key } from '../instructions/index.mjs';
import { node as node$5, Service as Service$5 } from '../location.mjs';
import { format } from './cwd.mjs';
import { discoverUp } from './instructions.mjs';
import { InstructionStateTable } from './sql.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, serviceOption, fn, map, succeed, orDie } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { Service as Service$6 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { toCodecJson, Union, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const key = Key.make("core/cwd-instructions");
const Value = Union([File, ArraySchema(File)]);
class Service extends Service$6()("@opencode/SessionCwdInstructions") {
}
const render = (value) => render$1(Array.isArray(value) ? value : [value]);
const source = (read) => make({
  key,
  codec: toCodecJson(Value),
  read,
  render: {
    initial: render,
    changed: (_previous, current) => render(current),
    removed: () => "The previous working directory instructions no longer apply."
  }
});
const layer = effect(
  Service,
  gen(function* () {
    const database = getOrUndefined(yield* serviceOption(Service$1));
    const discovery = yield* Service$2;
    const environment = yield* Service$3;
    const environments = yield* Service$4;
    const location$1 = yield* Service$5;
    const hasStoredInstructions = (sessionID) => {
      if (!database || !sessionID) return succeed(false);
      return database.db.select({ values: InstructionStateTable.current_values }).from(InstructionStateTable).where(eq(InstructionStateTable.session_id, sessionID)).get().pipe(
        orDie,
        map((row) => row !== void 0 && Object.hasOwn(row.values, key))
      );
    };
    const coveredByDiscovery = (cwd) => environment.local && cwd.environment.id === environment.id && (cwd.absolute === location$1.directory || containsDirectory(location$1.project.directory, cwd.absolute) && containsDirectory(cwd.absolute, location$1.directory));
    const read = (cwd, sessionID) => gen(function* () {
      const stop = !environment.local && cwd.environment.id === environment.id && containsDirectory(location$1.project.directory, cwd.absolute) ? location$1.project.directory : cwd.absolute;
      const discovered = yield* discoverUp({
        environment: cwd.environment,
        start: cwd.absolute,
        stop,
        names: filenames(discovery),
        formatPath: (target) => format(cwd, target, environment.id)
      });
      if (discovered.unavailable && (yield* hasStoredInstructions(sessionID))) return unavailable;
      if (discovered.files.length === 0) return removed;
      return discovered.files.length === 1 ? discovered.files[0] : discovered.files;
    });
    return Service.of({
      load: fn("SessionCwdInstructions.load")(function* (cwd, sessionID) {
        const effective = cwd ?? (environment.local ? void 0 : { absolute: location$1.directory, environment });
        if (!effective || !discovery.project || coveredByDiscovery(effective) || !effective.environment.available)
          return source(succeed(removed));
        if ((yield* environments.availability(effective.environment.id))._tag !== "Ready")
          return source(
            hasStoredInstructions(sessionID).pipe(
              map((stored) => stored ? unavailable : removed)
            )
          );
        return source(read(effective, sessionID));
      })
    });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4, node$5]
});

export { Service, node };
