import * as Project from "./project.mjs";
import { sql } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/sql.mjs';
import { eq, and, isNotNull, lte, gte, isNull, lt, ne } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/conditions.mjs';
import { desc, asc } from '../../../node_modules/.bun/drizzle-orm@1.0.0-rc.5-169397b_db43daf3d2821323/node_modules/drizzle-orm/sql/expressions/select.mjs';
import path__default from 'path';
import { AbsolutePath } from '../../schema/src/schema.mjs';
import { node as node$1, Service as Service$5 } from './bus.mjs';
import { node as node$3, Service as Service$6 } from './database/database.mjs';
import { node as node$2, Service as Service$1 } from './environment/host.mjs';
import { StrategyID, Event as Event$1 } from '../../schema/src/worktree.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { node as node$4, Service as Service$3 } from './git.mjs';
import { node as node$5, Service as Service$4 } from '../../util/src/process.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { Hash } from '../../util/src/hash.mjs';
import { ID as ID$1, Event } from './project/schema.mjs';
import { ProjectTable, upsertProject } from './project/sql.mjs';
import { refresh } from './project/icon.mjs';
import { WorktreeTable } from './worktree/sql.mjs';
import { effectDiscard, effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, ignoreCause, repeat, forkScoped, fnUntraced, orDie, orElseSucceed, flatMap, void as void_, forkIn, filter, asVoid, ensuring, sync, fn, map, tap, forEach, suspend, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { spaced } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { Service as Service$2, Reference } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { Scope } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { make, get, invalidate } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cache.mjs';
import { make as make$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { toMillis, hours } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { TaggedError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = ID$1;
class NotFoundError extends TaggedError()("Project.NotFoundError", {
  projectID: ID
}) {
}
const root = fn("Project.root")(
  function* (fs, input, markers = [".git", ".hg"], rules = path__default) {
    for (let current = input; ; current = rules.dirname(current)) {
      for (const marker of markers) {
        if (yield* fs.exists(rules.join(current, marker))) return AbsolutePath.make(current);
      }
      if (rules.dirname(current) === current) return void 0;
    }
  },
  orElseSucceed(() => void 0)
);
const ACTIVATE_INTERVAL = 6e4;
const SWEEP_INTERVAL = hours(1);
const Now = Reference("@opencode/Project/Now", { defaultValue: () => Date.now });
class Service extends Service$2()("@opencode/Project") {
}
function fromRow(row) {
  const icon = row.icon_url || row.icon_url_override || row.icon_color ? {
    url: row.icon_url ?? void 0,
    override: row.icon_url_override ?? void 0,
    color: row.icon_color ?? void 0
  } : void 0;
  return {
    id: row.id,
    canonical: row.worktree,
    vcs: row.vcs ?? void 0,
    name: row.name ?? void 0,
    icon,
    commands: row.commands ?? void 0,
    time: {
      created: row.time_created,
      updated: row.time_updated,
      active: row.time_active,
      archived: row.time_archived ?? void 0
    },
    sandboxes: row.sandboxes
  };
}
const layer = effect(
  Service,
  gen(function* () {
    const now = yield* Now;
    const fs = yield* FSUtil.Service;
    const git = yield* Service$3;
    const proc = yield* Service$4;
    const bus = yield* Service$5;
    const db = (yield* Service$6).db;
    const scope = yield* Scope;
    const host = yield* Service$1;
    const hostLocal = host.available;
    const directoryID = (directory) => ID.make(Hash.fast(`directory:${directory}`));
    const announcing = /* @__PURE__ */ new Set();
    const persist = fnUntraced(function* (project, local = true) {
      const previous = local ? yield* db.select({ canonical: ProjectTable.worktree }).from(ProjectTable).where(eq(ProjectTable.id, project.id)).get().pipe(orDie) : void 0;
      yield* upsertProject(db, project).pipe(orDie);
      const unarchived = yield* db.update(ProjectTable).set({ time_archived: null, time_updated: sql`${ProjectTable.time_updated}` }).where(and(eq(ProjectTable.id, project.id), isNotNull(ProjectTable.time_archived))).returning().get().pipe(orDie);
      const replaced = local && previous && previous.canonical !== project.canonical && !(yield* fs.exists(previous.canonical).pipe(orElseSucceed(() => true))) ? yield* db.update(ProjectTable).set({ worktree: project.canonical }).where(eq(ProjectTable.id, project.id)).returning().get().pipe(orDie) : void 0;
      const changed = replaced ?? unarchived;
      if (changed) yield* bus.publish(Event.Updated, fromRow(changed));
      if (local) {
        yield* refresh(fs, db, project.id).pipe(
          flatMap((row) => row ? bus.publish(Event.Updated, fromRow(row)) : void_),
          ignoreCause,
          forkIn(scope)
        );
      }
      if (!project.vcs) return project;
      const directories = [
        { projectID: project.id, directory: project.canonical }
      ];
      if (project.directory !== project.canonical)
        directories.push({
          projectID: project.id,
          directory: project.directory,
          strategy: project.vcs.type === "git" ? StrategyID.make("git") : void 0
        });
      for (const item of directories) {
        const key = item.projectID + "\0" + item.directory;
        if (announcing.has(key)) continue;
        announcing.add(key);
        yield* gen(function* () {
          const stored = yield* db.select({ directory: WorktreeTable.directory }).from(WorktreeTable).where(and(eq(WorktreeTable.project_id, item.projectID), eq(WorktreeTable.directory, item.directory))).get().pipe(orDie);
          if (stored) return;
          const directory = AbsolutePath.make(yield* fs.resolve(item.directory));
          const dirID = directoryID(directory);
          const markerless = yield* db.select({ id: ProjectTable.id, directory: ProjectTable.worktree }).from(ProjectTable).where(
            and(
              isNull(ProjectTable.vcs),
              gte(ProjectTable.worktree, directory),
              lte(ProjectTable.worktree, AbsolutePath.make(directory + "￿"))
            )
          ).all().pipe(orDie);
          const adopted = yield* filter(
            markerless,
            (candidate) => gen(function* () {
              if (candidate.id === item.projectID) return false;
              if (!FSUtil.contains(directory, candidate.directory)) return false;
              const found = yield* fs.up({ targets: [".git", ".hg"], start: candidate.directory, stop: directory, mode: "first" }).pipe(orElseSucceed(() => []));
              if (!found[0]) return false;
              return (yield* fs.resolve(path__default.dirname(found[0]))) === directory;
            })
          );
          yield* bus.publish(
            Event$1.Resolved,
            {
              projectID: item.projectID,
              directory: item.directory,
              previous: project.previous ?? (item.projectID === dirID ? ID.global : dirID),
              ...adopted.length ? { adopted: adopted.map((candidate) => candidate.id) } : {}
            },
            {
              commit: () => db.insert(WorktreeTable).values({ project_id: item.projectID, directory: item.directory, strategy: item.strategy }).onConflictDoNothing().run().pipe(orDie, asVoid)
            }
          );
        }).pipe(ensuring(sync(() => announcing.delete(key))));
      }
      return project;
    });
    const list = fn("Project.list")(function* (input) {
      const rows = yield* db.select().from(ProjectTable).where(input?.archived ? void 0 : isNull(ProjectTable.time_archived)).orderBy(desc(ProjectTable.time_active), asc(ProjectTable.id)).all().pipe(orDie);
      return rows.map(fromRow);
    });
    const update = fn("Project.update")(function* (input) {
      const row = yield* db.update(ProjectTable).set({
        worktree: input.canonical,
        name: input.name === void 0 ? void 0 : input.name || null,
        icon_url_override: input.icon?.override === void 0 ? void 0 : input.icon.override || null,
        icon_color: input.icon?.color === void 0 ? void 0 : input.icon.color || null,
        commands: input.commands?.start === void 0 ? void 0 : input.commands.start ? { start: input.commands.start } : null,
        time_updated: Date.now()
      }).where(eq(ProjectTable.id, input.projectID)).returning().get().pipe(orDie);
      if (!row) return yield* new NotFoundError({ projectID: input.projectID });
      const project = fromRow(row);
      yield* bus.publish(Event.Updated, project);
      return project;
    });
    const activated = /* @__PURE__ */ new Map();
    const persistActivate = fn("Project.activate")(function* (projectID, timestamp) {
      const row = yield* db.update(ProjectTable).set({ time_active: timestamp, time_updated: sql`${ProjectTable.time_updated}` }).where(eq(ProjectTable.id, projectID)).returning().get().pipe(orDie);
      if (row) yield* bus.publish(Event.Updated, fromRow(row));
    });
    const activate = (projectID, options) => suspend(() => {
      const timestamp = now();
      const last = activated.get(projectID);
      if (last !== void 0 && timestamp - last < ACTIVATE_INTERVAL) return void_;
      activated.set(projectID, timestamp);
      const write = persistActivate(projectID, timestamp);
      return options?.forkIn ? write.pipe(forkIn(options.forkIn), asVoid) : write;
    });
    const cached = fnUntraced(function* (dir) {
      return yield* fs.readFileString(path__default.join(dir, "opencode")).pipe(
        map((value) => value.trim()),
        map((value) => value && !/[\u0000-\u001f\u007f]/.test(value) ? ID.make(value) : void 0),
        orElseSucceed(() => void 0)
      );
    });
    const remote = fnUntraced(function* (repo) {
      const origin = yield* git.remote.get(repo);
      if (!origin) return void 0;
      const normalized = url(origin);
      if (!normalized) return void 0;
      return ID.make(Hash.fast(`git-remote:${normalized}`));
    });
    function url(input) {
      const value = input.trim();
      if (!value) return void 0;
      const parsed = URL.parse(value);
      if (parsed) {
        if (parsed.protocol === "file:") return void 0;
        return parts(parsed.hostname, parsed.pathname);
      }
      const scp = value.match(/^([^@/:]+@)?([^/:]+):(.+)$/);
      if (scp) return parts(scp[2], scp[3]);
      return void 0;
    }
    function parts(host2, name) {
      const pathname = name.replace(/^\/+/, "").replace(/\.git\/?$/, "").replace(/\/+$/, "");
      if (!host2 || !pathname) return void 0;
      return `${host2.toLowerCase()}/${pathname}`;
    }
    const rootCommit = fnUntraced(function* (repo) {
      const root2 = (yield* git.history.rootCommits(repo))[0];
      return root2 ? ID.make(root2) : void 0;
    });
    const gitDiscover = fnUntraced(function* (dotGit) {
      const repo = yield* git.repo.discover(AbsolutePath.make(path__default.dirname(dotGit)));
      if (!repo) return { resolved: void 0, cacheable: false };
      let cacheable = true;
      const fallback = (value) => orElseSucceed(() => {
        cacheable = false;
        return value;
      });
      const previous = yield* cached(repo.commonDirectory);
      const id = (yield* remote(repo).pipe(fallback(void 0))) ?? previous ?? (yield* rootCommit(repo).pipe(fallback(void 0)));
      const canonical = repo.gitDirectory === repo.commonDirectory ? repo.worktree : yield* git.worktree.list(repo).pipe(
        map((items) => items.find((item) => item.kind === "main")?.directory ?? repo.worktree),
        fallback(repo.worktree)
      );
      const resolved = {
        previous,
        id: id ?? directoryID(AbsolutePath.make(yield* fs.resolve(canonical))),
        directory: repo.worktree,
        canonical,
        vcs: { type: "git", store: repo.commonDirectory }
      };
      return { resolved, cacheable };
    });
    const gitCache = yield* make({
      capacity: 512,
      lookup: (key) => gitDiscover(AbsolutePath.make(key.slice(0, key.indexOf("\0"))))
    });
    const hgRoot = fnUntraced(function* (worktree) {
      const result = yield* proc.run(
        make$1("hg", ["log", "-r", "roots(all())", "-T", "{node}\n"], {
          cwd: worktree,
          env: { HGPLAIN: "1" },
          extendEnv: true,
          stdin: "ignore"
        })
      ).pipe(orElseSucceed(() => void 0));
      if (!result || result.exitCode !== 0) return void 0;
      const node2 = result.stdout.toString("utf8").split("\n").map((item) => item.trim()).filter(Boolean).toSorted()[0];
      return node2 ? ID.make(node2) : void 0;
    });
    const hgDiscover = fnUntraced(function* (dotHg) {
      const worktree = AbsolutePath.make(path__default.dirname(dotHg));
      const previous = yield* cached(dotHg);
      const id = previous ?? (yield* hgRoot(worktree));
      return {
        previous,
        id: id ?? directoryID(worktree),
        directory: worktree,
        vcs: { type: "hg", store: dotHg }
      };
    });
    const resolve = fn("Project.resolve")(function* (input, options) {
      const local = hostLocal && options?.local !== false;
      const save = (project) => options?.persist === false ? succeed(project) : persist(project, local);
      if (!local) {
        return yield* save({
          id: directoryID(input),
          directory: input,
          canonical: input,
          vcs: void 0
        });
      }
      const directory = AbsolutePath.make(yield* fs.resolve(input));
      const native = yield* fs.up({ targets: [".git", ".hg"], start: directory, mode: "first" }).pipe(
        map((matches) => matches[0]),
        orElseSucceed(() => void 0)
      );
      if (native && path__default.basename(native) === ".git") {
        const dotGit = AbsolutePath.make(native);
        const fingerprint = yield* git.repo.fingerprint(dotGit);
        const key = `${dotGit}\0${fingerprint}`;
        const discovered = fingerprint ? yield* get(gitCache, key).pipe(
          tap((entry) => entry.cacheable ? void_ : invalidate(gitCache, key))
        ) : yield* gitDiscover(dotGit);
        if (discovered.resolved) return yield* save(discovered.resolved);
      }
      const hg = native && path__default.basename(native) === ".hg" ? yield* hgDiscover(AbsolutePath.make(native)) : void 0;
      if (hg) {
        return yield* save({
          ...hg,
          canonical: hg.directory
        });
      }
      return yield* save({
        id: directoryID(directory),
        directory,
        canonical: directory,
        vcs: void 0
      });
    });
    const sweep = fn("Project.sweep")(function* () {
      if (!hostLocal) return;
      const cutoff = Date.now() - toMillis(SWEEP_INTERVAL);
      const idle = and(
        isNull(ProjectTable.time_archived),
        lt(ProjectTable.time_updated, cutoff),
        lt(ProjectTable.time_active, cutoff)
      );
      const projects = yield* db.select({ id: ProjectTable.id, canonical: ProjectTable.worktree }).from(ProjectTable).where(and(idle, ne(ProjectTable.id, ID.global))).all().pipe(orDie);
      const worktrees = yield* db.select().from(WorktreeTable).all().pipe(orDie);
      const exists = (directory) => fs.exists(directory).pipe(orElseSucceed(() => true));
      yield* forEach(
        projects,
        fnUntraced(function* (project) {
          if (yield* exists(project.canonical)) return;
          const known = worktrees.filter(
            (item) => item.project_id === project.id && item.directory !== project.canonical
          );
          const surviving = yield* filter(known, (item) => exists(item.directory));
          const main = surviving.find((item) => !item.strategy);
          if (!main && surviving.length) return;
          const row = yield* db.update(ProjectTable).set(
            main ? { worktree: main.directory } : { time_archived: Date.now(), time_updated: sql`${ProjectTable.time_updated}` }
          ).where(and(eq(ProjectTable.id, project.id), idle)).returning().get().pipe(orDie);
          if (row) yield* bus.publish(Event.Updated, fromRow(row));
        }),
        { concurrency: 8, discard: true }
      );
    });
    return Service.of({ list, update, activate, resolve, sweep });
  })
);
function configured(options) {
  return makeGlobalNode({
    service: Service,
    layer: layer,
    deps: [node$1, node$2, node$3, FSUtil.node, node$4, node$5]
  });
}
const node = configured();
const sweepNode = makeGlobalNode({
  name: "project-archive-sweep",
  layer: effectDiscard(
    gen(function* () {
      const host = yield* Service$1;
      if (!host.available) return;
      const project = yield* Service;
      yield* project.sweep().pipe(
        ignoreCause({ log: "Error", message: "Project archive sweep failed" }),
        repeat(spaced(SWEEP_INTERVAL)),
        forkScoped
      );
    })
  ),
  deps: [node$2, node]
});

export { ACTIVATE_INTERVAL, ID, NotFoundError, Service, configured, node, root, sweepNode };
