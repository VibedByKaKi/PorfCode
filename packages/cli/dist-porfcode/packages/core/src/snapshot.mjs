import * as Snapshot from "./snapshot.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import path__default from 'path';
import '../../schema/src/file-diff.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import '../../util/src/process.mjs';
import './environment/files.mjs';
import { node as node$1, Service as Service$2 } from './environment/environment.mjs';
import { node as node$2, Service as Service$3, Repository, TreeID } from './git.mjs';
import { node as node$3, Service as Service$4 } from '../../util/src/global.mjs';
import { node as node$4, Service as Service$5 } from './location.mjs';
import { AbsolutePath, RelativePath } from '../../schema/src/schema.mjs';
import { ID } from '../../schema/src/snapshot.mjs';
import { Hash } from '../../util/src/hash.mjs';
import { create } from './state.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect, succeed as succeed$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, void as void_, undefined as undefined_, cached, orDie, mapError, forkIn, uninterruptible, flatMap, fnUntraced, catch as catch_, logWarning, fn, as, withSpan, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Scope } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { join } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { TaggedError, String as String$1, optional, Defect, Literals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class Error extends TaggedError()("Snapshot.Error", {
  operation: Literals(["capture", "files", "diff", "restore"]),
  message: String$1,
  cause: optional(Defect())
}) {
}
class Service extends Service$1()("@opencode/Snapshot") {
}
const noop = {
  transform: () => succeed({ dispose: void_ }),
  reload: () => void_,
  capture: () => undefined_,
  files: () => succeed([]),
  diff: () => succeed([]),
  restore: () => void_
};
const layer = effect(
  Service,
  gen(function* () {
    const environment = yield* Service$2;
    if (!environment.local) return Service.of(noop);
    const fs = yield* FSUtil.Service;
    const git = yield* Service$3;
    const global$1 = yield* Service$4;
    const location$1 = yield* Service$5;
    const lifetime = yield* Scope;
    const state = create({
      name: "snapshot",
      initial: () => ({ enabled: true }),
      editor: (editor) => ({
        configure: (enabled2) => {
          editor.enabled = enabled2;
        }
      })
    });
    const repositoryFiber = yield* cached(
      gen(function* () {
        const source = yield* git.repo.discover(location$1.project.directory);
        if (!source) return yield* new Error({ operation: "capture", message: "Project is not a Git repository" });
        const worktree = AbsolutePath.make(yield* fs.realPath(source.worktree).pipe(orDie));
        const gitDirectory = AbsolutePath.make(
          path__default.join(global$1.data, "snapshot", location$1.project.id, Hash.fast(worktree))
        );
        const snapshotRepository = (yield* fs.existsSafe(path__default.join(gitDirectory, "HEAD"))) ? new Repository({ worktree, gitDirectory, commonDirectory: gitDirectory }) : yield* git.repo.create({ worktree, gitDirectory, seed: source }).pipe(mapError((cause) => failure("capture", cause)));
        return { source, worktree, snapshotRepository };
      }).pipe(forkIn(lifetime))
    );
    const repository = repositoryFiber.pipe(uninterruptible, flatMap(join));
    const scope = fnUntraced(function* (worktree) {
      const directory = yield* fs.realPath(location$1.directory).pipe(mapError((cause) => failure("capture", cause)));
      if (!FSUtil.contains(worktree, directory))
        return yield* new Error({ operation: "capture", message: "Location is outside the project" });
      return RelativePath.make(path__default.relative(worktree, directory).replaceAll("\\", "/") || ".");
    });
    const enabled = () => location$1.vcs?.type === "git" && state.get().enabled;
    let lastPackCheck = Number.NEGATIVE_INFINITY;
    const packWhenDue = fnUntraced(function* (repository2) {
      const now = yield* currentTimeMillis;
      if (now - lastPackCheck < 10 * 60 * 1e3) return;
      lastPackCheck = now;
      yield* git.objects.pack(repository2).pipe(
        catch_((cause) => logWarning("failed to pack snapshot objects", { cause })),
        forkIn(lifetime)
      );
    });
    const capture = fn("Snapshot.capture")(function* () {
      if (!enabled()) return void 0;
      return yield* gen(function* () {
        const repo = yield* repository;
        const tree = yield* git.tree.capture({
          repository: repo.snapshotRepository,
          scopes: [yield* scope(repo.worktree)],
          ignores: repo.source,
          maximumUntrackedFileBytes: 2 * 1024 * 1024
        });
        yield* packWhenDue(repo.snapshotRepository);
        return ID.make(tree);
      }).pipe(
        catch_((cause) => logWarning("failed to capture snapshot", { cause }).pipe(as(void 0)))
      );
    });
    const comparison = fnUntraced(function* (operation, input) {
      const repo = yield* repository.pipe(mapError((cause) => failure(operation, cause)));
      return {
        source: repo.source,
        repository: repo.snapshotRepository,
        from: TreeID.make(input.from),
        to: TreeID.make(input.to)
      };
    });
    const ignored = fnUntraced(function* (operation, source, paths) {
      return yield* git.index.ignored({ repository: source, paths }).pipe(mapError((cause) => failure(operation, cause)));
    });
    const files = fn("Snapshot.files")(function* (input) {
      const compared = yield* comparison("files", input);
      const changed = yield* git.tree.files({ repository: compared.repository, from: compared.from, to: compared.to }).pipe(mapError((cause) => failure("files", cause)));
      if (changed.length === 0) return [];
      const skipped = yield* ignored("files", compared.source, changed);
      return changed.filter((file) => !skipped.has(file));
    });
    const diff = fn("Snapshot.diff")(function* (input) {
      if (input.paths?.length === 0) return [];
      const compared = yield* comparison("diff", input);
      const diffs = yield* git.tree.diff({
        repository: compared.repository,
        from: compared.from,
        to: compared.to,
        context: input.context,
        paths: input.paths
      }).pipe(mapError((cause) => failure("diff", cause)));
      if (diffs.length === 0) return [];
      const paths = diffs.map((file) => RelativePath.make(file.file));
      const skipped = yield* ignored("diff", compared.source, paths);
      return diffs.filter((_, index) => !skipped.has(paths[index]));
    });
    const plan = fnUntraced(function* (worktree, input) {
      const files2 = /* @__PURE__ */ new Map();
      for (const [file, snapshot] of input.files) {
        const absolute = path__default.resolve(worktree, file);
        if (!FSUtil.contains(worktree, absolute))
          return yield* new Error({ operation: "restore", message: `Path escapes the project: ${file}` });
        files2.set(file, TreeID.make(snapshot));
      }
      return files2;
    });
    const restore = fn("Snapshot.restore")(function* (input) {
      if (!enabled()) return yield* new Error({ operation: "restore", message: "Snapshots are disabled" });
      const repo = yield* repository.pipe(mapError((cause) => failure("restore", cause)));
      yield* git.tree.restore({ repository: repo.snapshotRepository, files: yield* plan(repo.worktree, input) }).pipe(mapError((cause) => failure("restore", cause)));
    });
    return Service.of({ transform: state.transform, reload: state.reload, capture, files, diff, restore });
  }).pipe(withSpan("Snapshot.boot"))
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, FSUtil.node, node$2, node$3, node$4]
});
succeed$1(Service, Service.of(noop));
function failure(operation, cause) {
  if (cause instanceof Error && cause.operation === operation) return cause;
  return new Error({
    operation,
    message: cause instanceof globalThis.Error ? cause.message : String(cause),
    cause
  });
}

export { Error, ID, Service, node };
