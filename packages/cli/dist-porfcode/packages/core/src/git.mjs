import * as Git from "./git.mjs";
import os__default from 'os';
import path__default from 'path';
import { AbsolutePath, RelativePath } from '../../schema/src/schema.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { node as node$1, Service as Service$1 } from '../../util/src/process.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import '../../schema/src/file-diff.mjs';
import { makeUnsafe as makeUnsafe$1 } from './effect/keyed-mutex.mjs';
import { MAX_TOTAL_PATCH_BYTES, chunksByFile, emptyPatch } from './vcs/patch.mjs';
import { gitExecutable } from './util/git-executable.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, map, orElseSucceed, forEach, fnUntraced, mapError, exit, ensuring, ignore, catch as catch_, all, andThen, uninterruptibleMask, onExit, logWarning, match, as, succeed, fail, uninterruptible, flatMap, void as void_, retry, acquireUseRelease } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSuccess } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { squash, hasInterruptsOnly } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { getOrUndefined, getOrElse } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { await as _await, done, makeUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { spaced } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';
import { Service as Service$2 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { Class, TaggedError, optional, Defect, Number as Number$1, Array as ArraySchema, String as String$1, Literals, brand, Boolean as Boolean$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class Repository extends Class("Git.Repository")({
  worktree: AbsolutePath,
  gitDirectory: AbsolutePath,
  commonDirectory: AbsolutePath
}) {
}
const snapshotConfigFile = "opencode.gitconfig";
const snapshotConfigInclude = `[include]
	path = ${snapshotConfigFile}
`;
const snapshotConfig = `[core]
	autocrlf = false
	longpaths = true
	symlinks = true
	fsmonitor = false
	untrackedCache = true
	# A split index cannot name its shared file once manyFiles skips index checksums.
	splitIndex = false
[feature]
	manyFiles = true
[index]
	version = 4
	threads = true
`;
const TreeID = String$1.pipe(brand("Git.TreeID"));
const temporaryIndexPrefix = "index.opencode-";
const argumentBudget = process.platform === "win32" ? 24e3 : 128 * 1024;
const looseObjectLimit = 2048;
const packCountLimit = 16;
class OperationError extends TaggedError()("Git.OperationError", {
  operation: Literals([
    "clone",
    "fetch",
    "checkout",
    "reset",
    "create",
    "refresh",
    "write_tree",
    "list_files",
    "diff",
    "restore",
    "pack"
  ]),
  message: String$1,
  directory: optional(AbsolutePath),
  cause: optional(Defect())
}) {
}
class CommandError extends TaggedError()("Git.CommandError", {
  args: ArraySchema(String$1),
  exitCode: optional(Number$1),
  cause: optional(Defect())
}) {
}
class Worktree extends Class("Git.Worktree")({
  directory: AbsolutePath,
  kind: Literals(["main", "linked"])
}) {
}
class WorktreeError extends TaggedError()("Git.WorktreeError", {
  operation: Literals(["create", "remove", "list"]),
  message: String$1,
  directory: optional(AbsolutePath),
  forceRequired: optional(Boolean$1),
  cause: optional(Defect())
}) {
}
class Service extends Service$2()("@opencode/Git") {
}
const layer = effect(
  Service,
  gen(function* () {
    const fs = yield* FSUtil.Service;
    const proc = yield* Service$1;
    const locks = makeUnsafe$1();
    const locked = (repository, effect) => locks.withLock(repository.gitDirectory)(effect);
    const discover = fn("Git.repo.discover")(function* (input) {
      const dotgit = yield* fs.up({ targets: [".git"], start: input, mode: "first" }).pipe(
        map((matches) => matches[0]),
        orElseSucceed(() => void 0)
      );
      if (!dotgit) return void 0;
      const cwd = path__default.dirname(dotgit);
      const result = yield* run(cwd, proc, ["rev-parse", "--git-dir", "--git-common-dir", "--show-toplevel"]);
      const [gitDir, commonDir, topLevel] = result.text.split(/\r?\n/);
      if (!gitDir || !commonDir) return void 0;
      return new Repository({
        worktree: AbsolutePath.make(topLevel ? resolvePath(cwd, topLevel) : cwd),
        gitDirectory: AbsolutePath.make(resolvePath(cwd, gitDir)),
        commonDirectory: AbsolutePath.make(resolvePath(cwd, commonDir))
      });
    });
    const stamp = (target) => fs.stat(target).pipe(
      map(
        (info) => [info.type, getOrUndefined(info.ino), info.size, getOrUndefined(info.mtime)?.getTime()].join(
          ":"
        )
      ),
      orElseSucceed(() => "missing")
    );
    const readText = (target) => fs.readFileStringSafe(target).pipe(orElseSucceed(() => void 0));
    const fingerprint = fn("Git.repo.fingerprint")(function* (dotGit) {
      const dot = yield* fs.stat(dotGit).pipe(orElseSucceed(() => void 0));
      if (!dot || dot.type !== "File" && dot.type !== "Directory") return void 0;
      const gitFile = dot.type === "File" ? (yield* readText(dotGit))?.match(/^gitdir:\s*(.+)$/m)?.[1]?.trim() : "";
      if (gitFile === void 0) return void 0;
      const gitDir = gitFile ? yield* fs.resolve(path__default.resolve(path__default.dirname(dotGit), gitFile)) : dotGit;
      const commondir = (yield* readText(path__default.join(gitDir, "commondir")))?.trim();
      const commonDir = commondir ? yield* fs.resolve(path__default.resolve(gitDir, commondir)) : gitDir;
      const head2 = (yield* readText(path__default.join(gitDir, "HEAD")))?.trim();
      if (head2 === void 0) return void 0;
      const ref = head2.startsWith("ref:") ? head2.slice(4).trim() : void 0;
      const home = process.env.HOME || os__default.homedir();
      const nosystem = ["1", "true", "yes", "on"].includes((process.env.GIT_CONFIG_NOSYSTEM ?? "").toLowerCase());
      const files = [
        path__default.join(gitDir, "HEAD"),
        path__default.join(commonDir, "config"),
        path__default.join(commonDir, "config.worktree"),
        path__default.join(gitDir, "config.worktree"),
        path__default.join(commonDir, "packed-refs"),
        path__default.join(commonDir, "reftable", "tables.list"),
        path__default.join(commonDir, "opencode"),
        ...ref ? [path__default.join(commonDir, ref), path__default.join(gitDir, ref)] : [],
        process.env.GIT_CONFIG_GLOBAL || path__default.join(home, ".gitconfig"),
        path__default.join(process.env.XDG_CONFIG_HOME || path__default.join(home, ".config"), "git", "config"),
        ...nosystem ? [] : [process.env.GIT_CONFIG_SYSTEM || "/etc/gitconfig"]
      ];
      const stamps = yield* forEach([dotGit, ...files], stamp, { concurrency: "unbounded" });
      return [gitDir, commonDir, head2, ...files, ...stamps].join("\0");
    });
    const command = (cwd, args) => execute(cwd, proc, args).pipe(mapError((cause) => new CommandError({ args, cause })));
    const remote = fn("Git.remote.get")(function* (repository, name = "origin") {
      const args = ["remote", "get-url", name];
      const result = yield* command(repository.worktree, args);
      if (result.exitCode === 2) return void 0;
      if (result.exitCode !== 0) return yield* new CommandError({ args, exitCode: result.exitCode });
      return result.text.trim() || void 0;
    });
    const roots = fn("Git.history.rootCommits")(function* (repository) {
      const args = ["rev-list", "--max-parents=0", "HEAD"];
      const result = yield* command(repository.worktree, args);
      if (result.exitCode === 0)
        return result.text.split("\n").map((item) => item.trim()).filter(Boolean).toSorted();
      const verify = yield* command(repository.worktree, ["rev-parse", "-q", "--verify", "HEAD"]);
      if (verify.exitCode === 1) return [];
      return yield* new CommandError({ args, exitCode: result.exitCode });
    });
    const head = fn("Git.history.head")(function* (repository) {
      const result = yield* run(repository.worktree, proc, ["rev-parse", "HEAD"]);
      if (result.exitCode !== 0) return void 0;
      return result.text.trim() || void 0;
    });
    const branch = fn("Git.history.branch")(function* (repository) {
      const result = yield* run(repository.worktree, proc, ["symbolic-ref", "--quiet", "--short", "HEAD"]);
      if (result.exitCode !== 0) return void 0;
      return result.text.trim() || void 0;
    });
    const remoteHead = fn("Git.history.defaultRemoteBranch")(function* (repository, remoteName = "origin") {
      const result = yield* run(repository.worktree, proc, ["symbolic-ref", `refs/remotes/${remoteName}/HEAD`]);
      if (result.exitCode !== 0) return void 0;
      return result.text.trim().replace(new RegExp(`^refs/remotes/${remoteName}/`), "") || void 0;
    });
    const operation = fnUntraced(function* (operation2, directory, args) {
      const result = yield* execute(directory, proc, args).pipe(mapError(spawnFailure(operation2, directory)));
      if (result.exitCode === 0) return;
      return yield* commandFailure(operation2, directory, result);
    });
    const clone = fn("Git.repo.clone")(function* (input) {
      yield* operation("clone", AbsolutePath.make(path__default.dirname(input.directory)), [
        "clone",
        "--depth",
        "100",
        ...input.branch ? ["--branch", input.branch] : [],
        "--",
        input.remote,
        input.directory
      ]);
      const repository = yield* discover(input.directory);
      if (repository) return repository;
      return yield* new OperationError({
        operation: "clone",
        directory: input.directory,
        message: "Cloned repository could not be opened"
      });
    });
    const fetch = fn("Git.sync.fetchRemotes")(function* (repository) {
      yield* operation("fetch", repository.worktree, ["fetch", "--all", "--prune"]);
    });
    const fetchBranch = fn("Git.sync.fetchBranch")(function* (repository, input) {
      const remoteName = input.remote ?? "origin";
      yield* operation("fetch", repository.worktree, [
        "fetch",
        remoteName,
        `+refs/heads/${input.branch}:refs/remotes/${remoteName}/${input.branch}`
      ]);
    });
    const checkout = fn("Git.sync.checkoutRemoteBranch")(function* (repository, input) {
      const remoteName = input.remote ?? "origin";
      yield* operation("checkout", repository.worktree, [
        "checkout",
        "-B",
        input.branch,
        `${remoteName}/${input.branch}`
      ]);
    });
    const reset = fn("Git.sync.resetHard")(function* (repository, revision) {
      yield* operation("reset", repository.worktree, ["reset", "--hard", revision]);
    });
    const repositoryArgs = (repository, args) => [
      "--git-dir",
      repository.gitDirectory,
      "--work-tree",
      repository.worktree,
      ...args
    ];
    const repositoryRun = (operationName, repository, args, options) => proc.run(
      make(gitExecutable(), repositoryArgs(repository, args), {
        cwd: repository.worktree,
        env: options?.index ? { ...options.env, GIT_INDEX_FILE: options.index } : options?.env,
        extendEnv: true
      }),
      { stdin: options?.stdin, maxOutputBytes: options?.maxOutputBytes }
    ).pipe(mapError(spawnFailure(operationName, repository.worktree)));
    const repositoryOperation = fnUntraced(function* (operationName, repository, args, options) {
      const result = yield* repositoryRun(operationName, repository, args, options);
      const text = result.stdout.toString("utf8");
      const stderr = result.stderr.toString("utf8");
      if (result.exitCode === 0) return { text, stderr, truncated: result.stdoutTruncated };
      return yield* commandFailure(operationName, repository.worktree, { text, stderr });
    });
    const retryConcurrentObjectWrite = (effect) => process.platform === "win32" ? effect.pipe(
      retry({
        times: 2,
        schedule: spaced("50 millis"),
        while: (error) => error.cause === void 0
      })
    ) : effect;
    const create = fn("Git.repo.create")(function* (input) {
      const repository = new Repository({
        worktree: input.worktree,
        gitDirectory: input.gitDirectory,
        commonDirectory: input.gitDirectory
      });
      if (yield* fs.existsSafe(path__default.join(input.gitDirectory, "HEAD"))) {
        yield* initRepository({ ...input, directory: input.gitDirectory });
        return repository;
      }
      const temporaryDirectory = AbsolutePath.make(`${input.gitDirectory}.init-${uniqueSuffix()}`);
      yield* gen(function* () {
        yield* initRepository({ ...input, directory: temporaryDirectory });
        const renamed = yield* fs.rename(temporaryDirectory, input.gitDirectory).pipe(exit);
        if (isSuccess(renamed) || (yield* fs.existsSafe(path__default.join(input.gitDirectory, "HEAD")))) return;
        return yield* new OperationError({
          operation: "create",
          directory: input.gitDirectory,
          message: "Failed to move Git storage into place",
          cause: squash(renamed.cause)
        });
      }).pipe(ensuring(fs.remove(temporaryDirectory, { recursive: true, force: true }).pipe(ignore)));
      return repository;
    });
    const initRepository = fnUntraced(function* (input) {
      const operationError = (message) => (cause) => new OperationError({ operation: "create", directory: input.gitDirectory, message, cause });
      yield* fs.ensureDir(input.directory).pipe(mapError(operationError("Failed to create Git storage")));
      yield* repositoryOperation(
        "create",
        new Repository({ worktree: input.worktree, gitDirectory: input.directory, commonDirectory: input.directory }),
        ["init"]
      );
      yield* gen(function* () {
        yield* fs.writeFileString(path__default.join(input.directory, snapshotConfigFile), snapshotConfig);
        const config = path__default.join(input.directory, "config");
        const current = yield* fs.readFileString(config);
        if (current.includes(snapshotConfigInclude)) return;
        yield* fs.writeFileString(config, `${current.endsWith("\n") ? "\n" : "\n\n"}${snapshotConfigInclude}`, {
          flag: "a"
        });
      }).pipe(mapError(operationError("Failed to configure Git storage")));
      if (!input.seed) return;
      yield* fs.ensureDir(path__default.join(input.directory, "objects", "info")).pipe(mapError(operationError("Failed to configure shared Git objects")));
      yield* fs.writeFileString(
        path__default.join(input.directory, "objects", "info", "alternates"),
        path__default.join(input.seed.commonDirectory, "objects") + "\n"
      ).pipe(mapError(operationError("Failed to configure shared Git objects")));
      const index = path__default.join(input.directory, "index");
      yield* seedIndex(
        new Repository({ worktree: input.worktree, gitDirectory: input.directory, commonDirectory: input.directory }),
        input.seed,
        index
      ).pipe(
        catch_(() => fs.remove(index, { force: true })),
        ignore
      );
    });
    const listChanges = fnUntraced(function* (repository, scope, index, excludeFrom) {
      const list = (args) => repositoryOperation("refresh", repository, args, { index }).pipe(
        // Embedded repositories are listed as `dir/`; update-index records them as gitlinks.
        map((result) => nuls(result.text).map((file) => RelativePath.make(file.replace(/\/$/, ""))))
      );
      const [tracked, untracked] = yield* all(
        [
          list(["diff-files", "--name-only", "-z", "--", literalPathspec(scope)]),
          list([
            "ls-files",
            "--others",
            ...excludeFrom ? [`--exclude-from=${excludeFrom}`] : [],
            "--exclude-standard",
            "-z",
            "--",
            literalPathspec(scope)
          ])
        ],
        { concurrency: 2 }
      );
      return { tracked, untracked };
    });
    const updateIndex = fnUntraced(function* (input) {
      const candidates = [...input.changes.tracked, ...input.changes.untracked];
      if (!candidates.length) return { skipped: [] };
      const excluded = input.excluded ?? (input.ignores ? yield* ignored({ repository: input.ignores, paths: candidates }) : /* @__PURE__ */ new Set());
      const maximum = input.maximumUntrackedFileBytes;
      const skipped = maximum ? (yield* forEach(
        input.changes.untracked.filter((item) => !excluded.has(item)),
        (item) => fs.stat(path__default.join(input.repository.worktree, item)).pipe(
          map((info) => info.type === "File" && Number(info.size) > maximum ? item : void 0),
          orElseSucceed(() => void 0)
        ),
        { concurrency: 8 }
      )).filter((item) => item !== void 0) : [];
      const skip = new Set(skipped);
      const added = candidates.filter((item) => !excluded.has(item) && !skip.has(item));
      const removed = input.changes.tracked.filter((item) => excluded.has(item));
      if (removed.length)
        yield* repositoryOperation("refresh", input.repository, ["update-index", "--force-remove", "-z", "--stdin"], {
          stdin: removed.join("\0") + "\0",
          index: input.index
        });
      const embedded = (yield* forEach(
        input.changes.tracked.filter((item) => !excluded.has(item)),
        (item) => fs.existsSafe(path__default.join(input.repository.worktree, item, ".git")).pipe(map((found) => found ? item : void 0)),
        { concurrency: 8 }
      )).filter((item) => item !== void 0);
      if (added.length)
        yield* retryConcurrentObjectWrite(
          repositoryOperation(
            "refresh",
            input.repository,
            ["update-index", "--add", "--remove", "--replace", "-z", "--stdin"],
            { stdin: [...added, ...embedded].join("\0") + "\0", index: input.index }
          )
        );
      return { skipped };
    });
    const ignored = fn("Git.index.ignored")(function* (input) {
      if (!input.paths.length) return /* @__PURE__ */ new Set();
      const result = yield* repositoryRun(
        "list_files",
        input.repository,
        ["check-ignore", "--no-index", "--stdin", "-z"],
        { stdin: input.paths.join("\0") + "\0" }
      );
      if (result.exitCode !== 0 && result.exitCode !== 1)
        return yield* new OperationError({
          operation: "list_files",
          directory: input.repository.worktree,
          message: result.stderr.toString("utf8").trim() || "Failed to check ignored paths"
        });
      return new Set(nuls(result.stdout.toString("utf8")).map((file) => RelativePath.make(file)));
    });
    const writeTree = fn("Git.tree.write")(function* (repository, index) {
      const tree = (yield* retryConcurrentObjectWrite(
        repositoryOperation("write_tree", repository, ["write-tree"], { index })
      )).text.trim();
      if (/^[0-9a-f]{40,64}$/.test(tree)) return TreeID.make(tree);
      return yield* new OperationError({
        operation: "write_tree",
        directory: repository.worktree,
        message: `Invalid tree ID: ${tree}`
      });
    });
    const indexFile = (repository) => path__default.join(repository.gitDirectory, "index");
    const indexFingerprint = (file) => fs.stat(file).pipe(
      map(
        (info) => [getOrUndefined(info.ino), info.size, getOrUndefined(info.mtime)?.getTime()].join(":")
      ),
      orElseSucceed(() => void 0)
    );
    const copyIndex = fnUntraced(function* (from, to) {
      const info = yield* fs.stat(from);
      yield* fs.copyFile(from, to);
      const mtime = getOrUndefined(info.mtime);
      if (mtime)
        yield* fs.utimes(
          to,
          getOrElse(info.atime, () => mtime),
          mtime
        ).pipe(ignore);
    });
    const seedIndex = fnUntraced(function* (store, source, target) {
      yield* copyIndex(path__default.join(source.gitDirectory, "index"), target);
      const shared = (yield* fs.readDirectory(source.gitDirectory)).filter((entry) => entry.startsWith("sharedindex."));
      if (shared.length === 0) return;
      yield* forEach(shared, (entry) => {
        const from = path__default.join(source.gitDirectory, entry);
        const to = path__default.join(store.gitDirectory, entry);
        return fs.link(from, to).pipe(catch_(() => fs.copyFile(from, to)));
      }).pipe(
        andThen(repositoryOperation("refresh", store, ["update-index", "--no-split-index"], { index: target })),
        ensuring(
          forEach(
            shared,
            (entry) => fs.remove(path__default.join(store.gitDirectory, entry), { force: true }).pipe(ignore)
          )
        )
      );
    });
    const withTemporaryIndex = (repository, use) => acquireUseRelease(
      gen(function* () {
        const current = indexFile(repository);
        const index = temporaryIndex(repository);
        if (!(yield* fs.existsSafe(current))) return index;
        const linked = yield* fs.link(current, index).pipe(
          as(true),
          orElseSucceed(() => false)
        );
        if (linked) return index;
        yield* copyIndex(current, index).pipe(
          mapError(
            (cause) => new OperationError({
              operation: "refresh",
              directory: repository.gitDirectory,
              message: "Failed to prepare a temporary index",
              cause
            })
          )
        );
        return index;
      }),
      (index) => gen(function* () {
        const value = yield* use(index);
        const installed = yield* uninterruptible(
          gen(function* () {
            const fingerprint2 = yield* indexFingerprint(index);
            const renamed = yield* fs.rename(index, indexFile(repository)).pipe(
              // Windows reports a transient sharing violation while another process reads the index.
              retry({ times: 3, schedule: spaced("20 millis") }),
              as(true),
              orElseSucceed(() => false)
            );
            return renamed ? fingerprint2 : void 0;
          })
        );
        return { value, installed };
      }),
      (index) => fs.remove(index, { force: true }).pipe(ignore)
    );
    const lastCaptures = /* @__PURE__ */ new Map();
    const preparedStores = /* @__PURE__ */ new Set();
    const pendingCaptures = /* @__PURE__ */ new Map();
    const oversizedFiles = /* @__PURE__ */ new Map();
    const attemptCapture = fnUntraced(function* (input) {
      const sourceExclude = input.ignores ? path__default.join(input.ignores.commonDirectory, "info", "exclude") : void 0;
      const excludeFrom = sourceExclude && (yield* fs.existsSafe(sourceExclude)) ? sourceExclude : void 0;
      const result = yield* withTemporaryIndex(
        input.repository,
        (index) => gen(function* () {
          const scanned = yield* indexFingerprint(index);
          const changes = yield* forEach(
            input.scopes,
            (scope) => listChanges(input.repository, scope, index, excludeFrom),
            { concurrency: "unbounded" }
          );
          const last = lastCaptures.get(input.repository.gitDirectory);
          const untracked = changes.flatMap((change) => change.untracked);
          const oversized = oversizedFiles.get(input.repository.gitDirectory);
          const stillOversized = new Set(
            oversized ? (yield* forEach(
              untracked.filter((file) => oversized.has(file)),
              (file) => oversizedStamp(input, file).pipe(
                map((current) => current && current === oversized.get(file) ? file : void 0)
              ),
              { concurrency: 8 }
            )).filter((file) => file !== void 0) : []
          );
          const excluded = scanned && last?.fingerprint === scanned && changes.every((change) => !change.tracked.length) ? input.ignores ? yield* ignored({
            repository: input.ignores,
            paths: untracked.filter((file) => !stillOversized.has(file))
          }) : /* @__PURE__ */ new Set() : void 0;
          if (last && excluded && untracked.every((file) => excluded.has(file) || stillOversized.has(file)))
            return last.tree;
          const skipped = (yield* forEach(
            changes,
            (change) => updateIndex({ ...input, changes: change, index, excluded })
          )).flatMap((update) => update.skipped);
          oversizedFiles.set(
            input.repository.gitDirectory,
            new Map(
              (yield* forEach(
                skipped,
                (file) => oversizedStamp(input, file).pipe(map((value) => [file, value])),
                { concurrency: 8 }
              )).filter((entry) => entry[1] !== void 0)
            )
          );
          return yield* writeTree(input.repository, index);
        })
      );
      if (result.installed)
        lastCaptures.set(input.repository.gitDirectory, { fingerprint: result.installed, tree: result.value });
      if (!result.installed) lastCaptures.delete(input.repository.gitDirectory);
      return result.value;
    });
    const oversizedStamp = (input, file) => fs.stat(path__default.join(input.repository.worktree, file)).pipe(
      map(
        (info) => input.maximumUntrackedFileBytes && info.type === "File" && Number(info.size) > input.maximumUntrackedFileBytes ? `${info.size}:${getOrUndefined(info.mtime)?.getTime()}` : void 0
      ),
      orElseSucceed(() => void 0)
    );
    const captureTree = fn("Git.tree.capture")(function* (input) {
      const key = JSON.stringify([
        input.repository.gitDirectory,
        input.repository.worktree,
        input.scopes,
        input.ignores?.gitDirectory,
        input.maximumUntrackedFileBytes
      ]);
      const pending = pendingCaptures.get(key);
      if (pending) {
        const exit$1 = yield* exit(_await(pending));
        if (isSuccess(exit$1) || !hasInterruptsOnly(exit$1.cause)) return yield* exit$1;
      }
      const deferred = makeUnsafe();
      const release = () => {
        if (pendingCaptures.get(key) === deferred) pendingCaptures.delete(key);
      };
      return yield* uninterruptibleMask((restore2) => {
        pendingCaptures.set(key, deferred);
        return restore2(captureLocked(input, release)).pipe(
          onExit((exit) => {
            release();
            return done(deferred, exit);
          })
        );
      });
    });
    const captureLocked = (input, onStart) => locked(
      input.repository,
      gen(function* () {
        onStart();
        if (!preparedStores.has(input.repository.gitDirectory)) {
          preparedStores.add(input.repository.gitDirectory);
          yield* sweepTemporaryIndexes(input.repository);
          yield* ensureSnapshotConfig(input.repository);
        }
        return yield* attemptCapture(input).pipe(
          catch_(
            (error) => gen(function* () {
              if (!(yield* isIndexUnreadable(input.repository))) return yield* error;
              yield* logWarning("rebuilding unreadable snapshot index", {
                directory: input.repository.gitDirectory,
                message: error.message
              });
              yield* rebuildIndex(input.repository, input.ignores);
              return yield* attemptCapture(input);
            })
          )
        );
      })
    );
    const isIndexUnreadable = fnUntraced(function* (repository) {
      if (!(yield* fs.existsSafe(indexFile(repository)))) return false;
      return yield* repositoryOperation("refresh", repository, [
        "ls-files",
        "-z",
        "--",
        literalPathspec(".opencode-probe")
      ]).pipe(match({ onSuccess: () => false, onFailure: (error) => error.cause === void 0 }));
    });
    const rebuildIndex = fnUntraced(function* (repository, source) {
      lastCaptures.delete(repository.gitDirectory);
      const temporary = temporaryIndex(repository);
      const copied = source ? yield* seedIndex(repository, source, temporary).pipe(
        as(true),
        orElseSucceed(() => false)
      ) : false;
      yield* (copied ? fs.rename(temporary, indexFile(repository)) : fs.remove(indexFile(repository), { force: true })).pipe(ignore, ensuring(fs.remove(temporary, { force: true }).pipe(ignore)));
    });
    const ensureSnapshotConfig = fnUntraced(function* (repository) {
      const file = path__default.join(repository.gitDirectory, snapshotConfigFile);
      const current = yield* fs.readFileStringSafe(file).pipe(orElseSucceed(() => void 0));
      if (current === void 0 || current === snapshotConfig) return;
      const temporary = `${file}.${uniqueSuffix()}`;
      yield* fs.writeFileString(temporary, snapshotConfig).pipe(
        andThen(fs.rename(temporary, file)),
        ignore,
        ensuring(fs.remove(temporary, { force: true }).pipe(ignore))
      );
    });
    const temporaryIndex = (repository) => path__default.join(repository.gitDirectory, `${temporaryIndexPrefix}${Date.now()}-${uniqueSuffix()}`);
    const sweepTemporaryIndexes = fnUntraced(function* (repository) {
      const cutoff = Date.now() - 60 * 60 * 1e3;
      const entries = yield* fs.readDirectory(repository.gitDirectory).pipe(orElseSucceed(() => []));
      yield* forEach(
        entries.filter(
          (entry) => entry.startsWith(temporaryIndexPrefix) && Number(entry.slice(temporaryIndexPrefix.length).split("-")[0]) < cutoff
        ),
        (entry) => fs.remove(path__default.join(repository.gitDirectory, entry), { force: true }).pipe(ignore),
        { discard: true }
      );
    });
    const treeFiles = fn("Git.tree.files")(function* (input) {
      return nuls(
        (yield* repositoryOperation("list_files", input.repository, [
          "diff",
          "--name-only",
          "--no-renames",
          "-z",
          input.from,
          input.to
        ])).text
      ).map((file) => RelativePath.make(file));
    });
    const treeDiff = fn("Git.tree.diff")(function* (input) {
      if (input.paths?.length === 0) return [];
      const groups = input.paths ? pathGroups(input.paths) : [void 0];
      const diffs = [];
      let patchBudget = MAX_TOTAL_PATCH_BYTES;
      for (const paths of groups) {
        const group = yield* diffGroup({ ...input, paths }, patchBudget);
        diffs.push(...group.diffs);
        patchBudget = group.truncated ? 0 : patchBudget - group.patchBytes;
      }
      return diffs;
    });
    const diffGroup = fnUntraced(function* (input, patchBudget) {
      const args = ["--no-renames", input.from, input.to, "--", ...input.paths ?? []];
      const [names, numbers, patch] = yield* all(
        [
          repositoryOperation("diff", input.repository, [
            "--literal-pathspecs",
            "diff",
            "--name-status",
            "-z",
            ...args
          ]),
          repositoryOperation("diff", input.repository, ["--literal-pathspecs", "diff", "--numstat", "-z", ...args]),
          patchBudget > 0 ? repositoryOperation(
            "diff",
            input.repository,
            [
              "--literal-pathspecs",
              "-c",
              "core.quotepath=false",
              "diff",
              "--no-ext-diff",
              `--unified=${input.context ?? 3}`,
              ...args
            ],
            { maxOutputBytes: patchBudget }
          ) : succeed({ text: "", stderr: "", truncated: true })
        ],
        { concurrency: 3 }
      );
      const statuses = nuls(names.text);
      const files = statuses.flatMap((code, index) => {
        const file = statuses[index + 1];
        if (index % 2 !== 0 || !file) return [];
        return [
          {
            file: RelativePath.make(file),
            status: code.startsWith("A") ? "added" : code.startsWith("D") ? "deleted" : "modified"
          }
        ];
      });
      const stats = new Map(
        nuls(numbers.text).flatMap((line) => {
          const [additions, deletions, ...file] = line.split("	");
          if (!additions || !deletions || file.length === 0) return [];
          return [
            [
              file.join("	"),
              additions === "-" || deletions === "-" ? { binary: true, additions: 0, deletions: 0 } : { binary: false, additions: Number(additions), deletions: Number(deletions) }
            ]
          ];
        })
      );
      const patches = chunksByFile(patch, (index) => files[index]?.file);
      return {
        diffs: files.map((entry) => {
          const stat = stats.get(entry.file);
          return {
            ...entry,
            additions: stat?.additions ?? 0,
            deletions: stat?.deletions ?? 0,
            patch: stat?.binary ? "" : patches.get(entry.file) ?? emptyPatch(entry.file)
          };
        }),
        patchBytes: Buffer.byteLength(patch.text),
        truncated: patch.truncated
      };
    });
    const hasEntry = fnUntraced(function* (repository, tree, file) {
      const text = (yield* repositoryOperation("restore", repository, [
        "ls-tree",
        "-z",
        tree,
        "--",
        literalPathspec(file)
      ])).text.replace(/\0$/, "");
      if (!text) return false;
      if (!/^\d+\s+\w+\s+[0-9a-f]+\t/.test(text))
        return yield* new OperationError({
          operation: "restore",
          directory: repository.worktree,
          message: `Invalid tree entry for ${file}`
        });
      return true;
    });
    const removePath = (repository, file) => fs.remove(path__default.join(repository.worktree, file), { recursive: true, force: true }).pipe(
      mapError(
        (cause) => new OperationError({
          operation: "restore",
          directory: repository.worktree,
          message: `Failed to remove ${file}`,
          cause
        })
      )
    );
    const pathsInTree = fnUntraced(function* (repository, tree, files) {
      const pathspecs = files.map(literalPathspec);
      const fits = pathspecs.reduce((length, pathspec) => length + pathspec.length + 1, 0) <= argumentBudget;
      const result = yield* repositoryOperation(
        "restore",
        repository,
        fits ? ["ls-tree", "-z", tree, "--", ...pathspecs] : ["ls-tree", "-r", "-t", "-z", "--full-tree", tree]
      );
      const listed = yield* forEach(nuls(result.text), (record) => {
        const match = /^\d+ \w+ [0-9a-f]+\t(.*)$/s.exec(record);
        if (match) return succeed(RelativePath.make(match[1]));
        return fail(
          new OperationError({
            operation: "restore",
            directory: repository.worktree,
            message: `Invalid tree entry: ${record}`
          })
        );
      });
      return new Set(listed);
    });
    const restore = fn("Git.tree.restore")(
      (input) => locked(
        input.repository,
        gen(function* () {
          if (!input.files.size) return;
          if (!canBatchRestore([...input.files.keys()]))
            return yield* forEach(
              input.files,
              ([file, tree]) => gen(function* () {
                if (!(yield* hasEntry(input.repository, tree, file)))
                  return yield* removePath(input.repository, file);
                yield* withTemporaryIndex(
                  input.repository,
                  (index) => repositoryOperation(
                    "restore",
                    input.repository,
                    ["checkout", tree, "--", literalPathspec(file)],
                    {
                      index
                    }
                  )
                );
              }),
              { discard: true }
            );
          const groups = /* @__PURE__ */ new Map();
          input.files.forEach((tree, file) => groups.set(tree, [...groups.get(tree) ?? [], file]));
          const plan = yield* forEach(
            groups,
            ([tree, files]) => pathsInTree(input.repository, tree, files).pipe(
              map((present) => ({
                tree,
                present: files.filter((file) => present.has(file)),
                absent: files.filter((file) => !present.has(file))
              }))
            )
          );
          const checkouts = plan.filter((item) => item.present.length);
          if (checkouts.length)
            yield* withTemporaryIndex(
              input.repository,
              (index) => forEach(
                checkouts,
                (item) => repositoryOperation(
                  "restore",
                  input.repository,
                  ["checkout", item.tree, "--pathspec-from-file=-", "--pathspec-file-nul"],
                  { stdin: item.present.map(literalPathspec).join("\0") + "\0", index }
                ),
                { discard: true }
              )
            );
          yield* forEach(
            plan.flatMap((item) => item.absent),
            (file) => removePath(input.repository, file),
            { concurrency: 16, discard: true }
          );
        })
      )
    );
    const packObjects = fn("Git.objects.pack")(function* (repository) {
      const objects = path__default.join(repository.gitDirectory, "objects");
      const packDirectory = path__default.join(objects, "pack");
      const loose = yield* looseObjects(objects);
      const packs = yield* localPacks(packDirectory);
      const combinePacks = packs.length >= packCountLimit;
      if (loose.length < looseObjectLimit && !combinePacks) return;
      yield* withPackLock(
        repository,
        gen(function* () {
          yield* sweepTemporaryPacks(packDirectory);
          const combined = combinePacks ? yield* forEach(
            packs,
            (pack) => packIndex(repository, path__default.join(packDirectory, `${pack}.idx`)).pipe(
              map((oids) => ({ pack, oids }))
            )
          ) : [];
          const objectIds = [.../* @__PURE__ */ new Set([...loose.map((item) => item.oid), ...combined.flatMap((item) => item.oids)])];
          if (!objectIds.length) return;
          const newPacks = (yield* repositoryOperation(
            "pack",
            repository,
            [
              "-c",
              "pack.threads=2",
              "-c",
              "pack.windowMemory=64m",
              "pack-objects",
              "-q",
              "--non-empty",
              path__default.join(packDirectory, "pack")
            ],
            { stdin: objectIds.join("\n") + "\n" }
          )).text.split("\n").map((line) => line.trim()).filter(Boolean);
          const packedIds = new Set(
            (yield* forEach(
              newPacks,
              (name) => packIndex(repository, path__default.join(packDirectory, `pack-${name}.idx`))
            )).flat()
          );
          const missing = objectIds.filter((oid) => !packedIds.has(oid));
          if (missing.length)
            return yield* new OperationError({
              operation: "pack",
              directory: repository.gitDirectory,
              message: `Packed ${packedIds.size} objects but ${missing.length} are missing; nothing was removed`
            });
          yield* uninterruptible(
            gen(function* () {
              yield* forEach(loose, (item) => fs.remove(item.file, { force: true }).pipe(ignore), {
                concurrency: 16,
                discard: true
              });
              const newPackNames = new Set(newPacks.map((name) => `pack-${name}`));
              yield* forEach(
                combined.filter((item) => !newPackNames.has(item.pack)),
                (item) => (
                  // The index goes first so readers never see an index without its pack.
                  forEach(
                    [".idx", ".pack", ".rev", ".bitmap", ".mtimes"],
                    (extension) => fs.remove(path__default.join(packDirectory, `${item.pack}${extension}`), { force: true }).pipe(ignore),
                    { discard: true }
                  )
                ),
                { discard: true }
              );
            })
          );
        })
      );
    });
    const looseObjects = fnUntraced(function* (objects) {
      const fanout = (yield* fs.readDirectory(objects).pipe(orElseSucceed(() => []))).filter(
        (entry) => /^[0-9a-f]{2}$/.test(entry)
      );
      const listed = yield* forEach(
        fanout,
        (prefix) => fs.readDirectory(path__default.join(objects, prefix)).pipe(
          orElseSucceed(() => []),
          map(
            (entries) => entries.filter((entry) => /^[0-9a-f]{38}$|^[0-9a-f]{62}$/.test(entry)).map((entry) => ({ oid: prefix + entry, file: path__default.join(objects, prefix, entry) }))
          )
        ),
        { concurrency: 16 }
      );
      return listed.flat();
    });
    const localPacks = fnUntraced(function* (directory) {
      const entries = new Set(yield* fs.readDirectory(directory).pipe(orElseSucceed(() => [])));
      return [...entries].filter((entry) => entry.startsWith("pack-") && entry.endsWith(".pack")).map((entry) => entry.slice(0, -".pack".length)).filter(
        (pack) => entries.has(`${pack}.idx`) && !entries.has(`${pack}.keep`) && !entries.has(`${pack}.promisor`)
      );
    });
    const packIndex = fnUntraced(function* (repository, file) {
      const bytes = yield* fs.readFile(file).pipe(
        mapError(
          (cause) => new OperationError({
            operation: "pack",
            directory: repository.gitDirectory,
            message: `Failed to read ${file}`,
            cause
          })
        )
      );
      const parsed = packIndexObjectIDs(bytes);
      if (parsed) return parsed;
      const result = yield* repositoryOperation("pack", repository, ["show-index"], { stdin: bytes });
      return result.text.split("\n").flatMap((line) => {
        const oid = line.split(" ")[1];
        return oid ? [oid] : [];
      });
    });
    const sweepTemporaryPacks = fnUntraced(function* (directory) {
      const cutoff = Date.now() - 60 * 60 * 1e3;
      const entries = yield* fs.readDirectory(directory).pipe(orElseSucceed(() => []));
      const indexed = new Set(entries.filter((entry) => entry.endsWith(".idx")).map((entry) => entry.slice(0, -4)));
      yield* forEach(
        entries.filter(
          (entry) => entry.startsWith("tmp_") || entry.startsWith("pack-") && entry.endsWith(".pack") && !indexed.has(entry.slice(0, -5))
        ),
        (entry) => fs.stat(path__default.join(directory, entry)).pipe(
          flatMap(
            (info) => (getOrUndefined(info.mtime)?.getTime() ?? 0) < cutoff ? fs.remove(path__default.join(directory, entry), { force: true }) : void_
          ),
          ignore
        ),
        { discard: true }
      );
    });
    const withPackLock = (repository, effect) => {
      const file = path__default.join(repository.gitDirectory, "opencode-pack.lock");
      return gen(function* () {
        const stale = yield* fs.stat(file).pipe(
          map((info) => (getOrUndefined(info.mtime)?.getTime() ?? 0) < Date.now() - 60 * 60 * 1e3),
          orElseSucceed(() => false)
        );
        if (stale) yield* fs.remove(file, { force: true }).pipe(ignore);
        const acquired = yield* fs.writeFileString(file, String(process.pid), { flag: "wx" }).pipe(
          as(true),
          orElseSucceed(() => false)
        );
        if (!acquired) return;
        yield* effect.pipe(ensuring(fs.remove(file, { force: true }).pipe(ignore)));
      });
    };
    const worktreeRun = fnUntraced(function* (operation2, repository, args, worktreeDirectory, cwd = repository.worktree) {
      const result = yield* proc.run(make(gitExecutable(), args, { cwd, extendEnv: true, stdin: "ignore" })).pipe(
        mapError(
          (cause) => new WorktreeError({ operation: operation2, directory: worktreeDirectory, message: cause.message, cause })
        )
      );
      if (result.exitCode === 0) return result.stdout.toString("utf8");
      const message = result.stderr.toString("utf8").trim() || result.stdout.toString("utf8").trim() || "Git failed";
      return yield* new WorktreeError({
        operation: operation2,
        directory: worktreeDirectory,
        message,
        forceRequired: operation2 === "remove" && /contains modified or untracked files|is dirty/i.test(message)
      });
    });
    const worktreeCreate = fn("Git.worktree.create")(function* (input) {
      yield* worktreeRun(
        "create",
        input.repository,
        ["worktree", "add", "--detach", "--", input.directory, input.ref ?? "HEAD"],
        input.directory
      );
      const repository = yield* discover(input.directory);
      if (repository) return repository;
      return yield* new WorktreeError({
        operation: "create",
        directory: input.directory,
        message: "Created worktree could not be opened"
      });
    });
    const worktreeRemove = fn("Git.worktree.remove")(function* (input) {
      yield* worktreeRun(
        "remove",
        input.repository,
        ["worktree", "remove", ...input.force ? ["--force"] : [], input.directory],
        input.directory,
        input.repository.commonDirectory
      );
    });
    const worktreeList = fn("Git.worktree.list")(function* (repository) {
      return (yield* worktreeRun("list", repository, ["worktree", "list", "--porcelain"])).split("\n").filter((line) => line.startsWith("worktree ")).map(
        (line, index) => new Worktree({
          directory: AbsolutePath.make(resolvePath(repository.worktree, line.slice("worktree ".length).trim())),
          kind: index === 0 ? "main" : "linked"
        })
      );
    });
    return Service.of({
      repo: { discover, fingerprint, clone, create },
      remote: { get: remote },
      history: { head, branch, defaultRemoteBranch: remoteHead, rootCommits: roots },
      sync: { fetchRemotes: fetch, fetchBranch, checkoutRemoteBranch: checkout, resetHard: reset },
      worktree: { create: worktreeCreate, remove: worktreeRemove, list: worktreeList },
      index: { ignored },
      tree: { capture: captureTree, files: treeFiles, diff: treeDiff, restore },
      objects: { pack: packObjects }
    });
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [FSUtil.node, node$1] });
function spawnFailure(operation, directory) {
  return (cause) => new OperationError({ operation, directory, message: cause.message, cause });
}
function commandFailure(operation, directory, result) {
  return new OperationError({
    operation,
    directory,
    message: result.stderr.trim() || result.text.trim() || `Git ${operation} failed`
  });
}
function run(cwd, proc, args) {
  return execute(cwd, proc, args).pipe(orElseSucceed(() => ({ exitCode: 1, text: "", stderr: "" })));
}
function execute(cwd, proc, args) {
  return proc.run(
    make(gitExecutable(), args, {
      cwd,
      extendEnv: true,
      stdin: "ignore"
    })
  ).pipe(
    map(
      (result) => ({
        exitCode: result.exitCode,
        text: result.stdout.toString("utf8"),
        stderr: result.stderr.toString("utf8")
      })
    )
  );
}
function nuls(text) {
  return text.split("\0").filter(Boolean);
}
function literalPathspec(file) {
  return `:(literal)${file}`;
}
function canBatchRestore(files) {
  const canonical = files.every(
    (file) => file.split("/").every((part) => /^[\x20-\x7e]+$/.test(part) && !/[\\:]/.test(part) && !/[. ]$/.test(part))
  );
  if (!canonical) return false;
  const folded = new Set(files.map((file) => file.toLowerCase()));
  if (folded.size !== files.length) return false;
  return files.every((file) => {
    const parts = file.toLowerCase().split("/");
    return parts.slice(1).every((_, index) => !folded.has(parts.slice(0, index + 1).join("/")));
  });
}
function packIndexObjectIDs(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 1032 || view.getUint32(0) !== 4285812579 || view.getUint32(4) !== 2) return void 0;
  const count = view.getUint32(8 + 255 * 4);
  const hash = (bytes.length - 1032 - 8 * count) / (count + 2);
  if (hash !== 20 && hash !== 32) return void 0;
  return Array.from(
    { length: count },
    (_, index) => Buffer.from(bytes.subarray(1032 + index * hash, 1032 + (index + 1) * hash)).toString("hex")
  );
}
function pathGroups(paths) {
  return paths.toSorted((left, right) => Buffer.compare(Buffer.from(left), Buffer.from(right))).reduce(
    (state, file) => {
      const cost = file.length + 3;
      const current = state.groups.at(-1);
      if (current && state.length + cost <= argumentBudget) {
        current.push(file);
        return { groups: state.groups, length: state.length + cost };
      }
      return { groups: [...state.groups, [file]], length: cost };
    },
    { groups: [], length: 0 }
  ).groups;
}
function uniqueSuffix() {
  return `${process.pid}-${Math.random().toString(36).slice(2)}`;
}
function resolvePath(cwd, value) {
  const trimmed = value.replace(/[\r\n]+$/, "");
  if (!trimmed) return cwd;
  const normalized = FSUtil.windowsPath(trimmed);
  if (path__default.isAbsolute(normalized)) return path__default.normalize(normalized);
  return path__default.resolve(cwd, normalized);
}

export { CommandError, OperationError, Repository, Service, TreeID, Worktree, WorktreeError, node };
