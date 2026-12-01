import * as Worktree from "./worktree.mjs";
import { sql } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { eq, and, isNull } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { desc, asc } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import path__default from 'path';
import { AbsolutePath } from '../../schema/src/schema.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { WorktreeError } from './git.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import '../../util/src/effect/layer-node.mjs';
import { Slug } from './util/slug.mjs';
import { node as node$1, Service as Service$2 } from './bus.mjs';
import { node as node$2, Service as Service$1 } from './database/database.mjs';
import './location.mjs';
import { node as node$5, Service as Service$5 } from './location-service-map.mjs';
import { NotFoundError, ID } from './project.mjs';
import { Event as Event$1, OperationError, StrategyID as StrategyID$1, Info as Info$1, ListEntry as ListEntry$1, List as List$1 } from '../../schema/src/worktree.mjs';
import { WorktreeTable } from './worktree/sql.mjs';
import { DirectoryUnavailableError, canonical } from './worktree/directory.mjs';
import { ProjectTable } from './project/sql.mjs';
import { node as node$3, Service as Service$3, requireSuccess } from '../../util/src/process.mjs';
import { node as node$4, Service as Service$4 } from './environment/host.mjs';
import { Service as Service$6 } from './worktree/strategies.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, orDie, promise, fn, mapError, flatMap, scoped, forEach, map, catch as catch_, logWarning, as, catchTag, undefined as undefined_, all, filter } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Ref } from '../../schema/src/location.mjs';
import { get, Service as Service$7 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { TaggedError, optional } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const StrategyID = StrategyID$1;
const Info = Info$1;
const List = List$1;
const ListEntry = ListEntry$1;
class SourceDirectoryNotFoundError extends TaggedError()(
  "Worktree.SourceDirectoryNotFoundError",
  { projectID: ID, directory: optional(AbsolutePath) }
) {
}
class DestinationExistsError extends TaggedError()(
  "Worktree.DestinationExistsError",
  { directory: AbsolutePath }
) {
}
class InvalidDirectoryError extends TaggedError()(
  "Worktree.InvalidDirectoryError",
  { directory: AbsolutePath }
) {
}
class StrategyUnavailableError extends TaggedError()(
  "Worktree.StrategyUnavailableError",
  { strategy: StrategyID }
) {
}
const Event = Event$1;
class Service extends Service$7()("@opencode/Worktree") {
}
const layer = effect(
  Service,
  gen(function* () {
    const fs = yield* FSUtil.Service;
    const database = yield* Service$1;
    const db = database.db;
    const bus = yield* Service$2;
    const processService = yield* Service$3;
    const host = yield* Service$4;
    const local = host.available;
    const locations = yield* Service$5;
    const unavailable = () => new OperationError({ message: "Worktrees require a local environment" });
    const project = fnUntraced(function* (projectID) {
      const row = yield* db.select().from(ProjectTable).where(eq(ProjectTable.id, projectID)).get().pipe(orDie);
      if (!row) return yield* new NotFoundError({ projectID });
      return row;
    });
    const load = fnUntraced(function* (directory, current) {
      if (!local) return yield* unavailable();
      if (!(yield* fs.isDir(directory))) return yield* new DirectoryUnavailableError({ directory });
      if (current?.directory === directory) return current.get();
      const { Plugin } = yield* promise(() => import('./plugin.mjs'));
      const context = yield* locations.contextEffect(Ref.make({ directory }));
      yield* get(context, Plugin.Service).awaitActivation;
      return get(context, Service$6).get();
    });
    const changed = fnUntraced(function* (projectID, update) {
      if (update) yield* bus.publish(Event.Updated, { projectID });
    });
    const ops = {
      list: fnUntraced(function* (projectID) {
        const rows = yield* db.select({ directory: WorktreeTable.directory, strategy: WorktreeTable.strategy }).from(WorktreeTable).where(eq(WorktreeTable.project_id, projectID)).orderBy(desc(WorktreeTable.time_created), asc(WorktreeTable.directory)).all().pipe(orDie);
        return rows.map((row) => ({ directory: row.directory, strategy: row.strategy ?? void 0 }));
      }),
      find: fnUntraced(function* (projectID, directory) {
        const row = yield* db.select({ directory: WorktreeTable.directory, strategy: WorktreeTable.strategy }).from(WorktreeTable).where(and(eq(WorktreeTable.project_id, projectID), eq(WorktreeTable.directory, directory))).get().pipe(orDie);
        return row ? { directory: row.directory, strategy: row.strategy ?? void 0 } : void 0;
      }),
      create: (projectID, input, tx) => (tx ?? db).insert(WorktreeTable).values({
        project_id: projectID,
        directory: input.directory,
        strategy: input.strategy
      }).onConflictDoUpdate({
        target: [WorktreeTable.project_id, WorktreeTable.directory],
        set: {
          strategy: input.strategy ?? null
        },
        // Discovery may claim an unowned row, but never replace another strategy's ownership.
        setWhere: input.replace ? void 0 : input.strategy ? isNull(WorktreeTable.strategy) : sql`false`
      }).returning({ directory: WorktreeTable.directory }).get().pipe(
        orDie,
        map((row) => row !== void 0)
      ),
      remove: (projectID, directory, tx) => (tx ?? db).delete(WorktreeTable).where(and(eq(WorktreeTable.project_id, projectID), eq(WorktreeTable.directory, directory))).returning({ directory: WorktreeTable.directory }).get().pipe(
        orDie,
        map((row) => row !== void 0)
      )
    };
    const source = fnUntraced(function* (projectID, sourceDirectory) {
      const resolved = yield* canonical(fs, sourceDirectory);
      if ((yield* ops.find(projectID, resolved)) === void 0)
        return yield* new SourceDirectoryNotFoundError({ projectID, directory: resolved });
      return resolved;
    });
    const getStrategy = fnUntraced(function* (id, strategies) {
      const found = strategies.get(id);
      if (!found) return yield* new StrategyUnavailableError({ strategy: id });
      return found;
    });
    const create = fn("Worktree.create")(function* (input, current) {
      const row = yield* project(input.projectID);
      const settings = yield* load(row.worktree, current);
      const selected = yield* getStrategy(settings.selected, settings.strategies);
      const directory = input.directory ?? settings.directory;
      const sourceDirectory = yield* source(input.projectID, input.from ?? row.worktree);
      yield* fs.makeDirectory(directory, { recursive: true }).pipe(orDie);
      const name = input.name ?? Slug.create();
      let suffix = 1;
      let worktreeDirectory = AbsolutePath.make(path__default.join(directory, name));
      while (yield* fs.existsSafe(worktreeDirectory)) {
        suffix++;
        if (suffix > 10) return yield* new DestinationExistsError({ directory: worktreeDirectory });
        worktreeDirectory = AbsolutePath.make(path__default.join(directory, `${name}-${suffix}`));
      }
      const created = yield* selected.create({
        directory: worktreeDirectory,
        sourceDirectory,
        branch: input.branch
      }).pipe(mapError((error) => operationError(selected.id, "create", error)));
      const result = { directory: yield* canonical(fs, created.directory) };
      yield* changed(
        input.projectID,
        yield* ops.create(input.projectID, {
          directory: result.directory,
          strategy: selected.id,
          replace: true
        })
      );
      const command = row.commands?.start?.trim();
      if (command) {
        const windows = process.platform === "win32";
        yield* processService.run(
          make(windows ? command : "bash", windows ? [] : ["-lc", command], {
            cwd: result.directory,
            env: {
              OPENCODE_WORKTREE_BASE: sourceDirectory,
              OPENCODE_WORKTREE_PATH: result.directory
            },
            extendEnv: true,
            stdin: "ignore",
            shell: windows
          })
        ).pipe(flatMap(requireSuccess));
      }
      return result;
    }, scoped);
    const remove = fn("Worktree.remove")(function* (input, current) {
      const row = yield* project(input.projectID);
      if (!local) return yield* unavailable();
      const worktreeDirectory = yield* canonical(fs, input.directory);
      const stored = yield* ops.find(input.projectID, worktreeDirectory);
      if (!stored?.strategy) return yield* new InvalidDirectoryError({ directory: worktreeDirectory });
      const settings = yield* load(row.worktree, current);
      const strategy = yield* getStrategy(stored.strategy, settings.strategies);
      yield* strategy.remove({
        directory: worktreeDirectory,
        force: input.force
      }).pipe(mapError((error) => operationError(strategy.id, "remove", error)));
      yield* changed(input.projectID, yield* ops.remove(input.projectID, worktreeDirectory));
    }, scoped);
    const refresh = fn("Worktree.refresh")(function* (input, current) {
      const row = yield* project(input.projectID);
      const settings = yield* load(row.worktree, current);
      const stored = yield* ops.list(input.projectID);
      const checked = yield* forEach(
        stored,
        (item) => fs.isDir(item.directory).pipe(map((exists) => ({ ...item, exists }))),
        { concurrency: "unbounded" }
      );
      const strategies = Array.from(settings.strategies.values()).toReversed();
      const discovered = /* @__PURE__ */ new Map();
      const roots = /* @__PURE__ */ new Set([
        row.worktree,
        ...checked.filter((item) => item.exists && !item.strategy).map((item) => item.directory)
      ]);
      for (const directory of roots) {
        if (!(yield* fs.isDir(directory))) continue;
        for (const strategy of strategies) {
          const entries = yield* strategy.list(directory).pipe(
            mapError((error) => operationError(strategy.id, "list", error)),
            catch_(
              (error) => logWarning("worktree discovery failed", { directory, strategy: strategy.id, error }).pipe(
                as([])
              )
            )
          );
          for (const entry of entries) {
            const directory2 = yield* canonical(fs, entry.directory).pipe(
              catchTag("Worktree.DirectoryUnavailableError", () => undefined_)
            );
            if (!directory2 || discovered.has(directory2)) continue;
            discovered.set(directory2, {
              directory: directory2,
              strategy: entry.type === "worktree" ? strategy.id : void 0
            });
          }
        }
      }
      const removed = checked.filter((item) => !item.exists).map((item) => item.directory);
      const changes = yield* db.transaction(
        (tx) => all({
          updated: filter(
            Array.from(discovered.values()),
            (item) => ops.create(input.projectID, item, tx)
          ).pipe(map((items) => items.map((item) => item.directory))),
          removed: filter(removed, (directory) => ops.remove(input.projectID, directory, tx))
        })
      ).pipe(orDie);
      yield* changed(input.projectID, changes.updated.length > 0 || changes.removed.length > 0);
    }, scoped);
    return Service.of({
      list: fn("Worktree.list")(function* (input) {
        yield* project(input.projectID);
        return yield* ops.list(input.projectID);
      }),
      create,
      remove,
      refresh
    });
  })
);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [FSUtil.node, node$1, node$2, node$3, node$4, node$5]
});
function operationError(strategy, operation, error) {
  if (error instanceof WorktreeError || error instanceof DirectoryUnavailableError || error instanceof OperationError)
    return error;
  return new OperationError({
    message: `Worktree strategy ${strategy} failed to ${operation}: ${error instanceof globalThis.Error ? error.message : String(error)}`
  });
}

export { DestinationExistsError, DirectoryUnavailableError, Event, Info, InvalidDirectoryError, List, ListEntry, OperationError, Service, SourceDirectoryNotFoundError, StrategyID, StrategyUnavailableError, node };
