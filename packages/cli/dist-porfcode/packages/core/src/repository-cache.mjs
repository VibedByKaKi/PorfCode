import * as RepositoryCache from "./repository-cache.mjs";
import path__default from 'path';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { node as node$1, Service as Service$1 } from './git.mjs';
import { node as node$2, Service as Service$2 } from '../../util/src/global.mjs';
import { cachePath, parse, same, validateBranch as validateBranch$1 } from './repository.mjs';
import { AbsolutePath } from '../../schema/src/schema.mjs';
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { EffectFlock } from '../../util/src/effect-flock.mjs';
import { node as node$3, Service as Service$3 } from './kv.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, orElseSucceed, mapError, try as try_ } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { getOrUndefined } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, Struct, Number, TaggedError, String as String$1, is, Union } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service as Service$4 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { toMillis, days } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const Refresh = Struct({
  attemptedAt: Number
});
const refreshInterval = toMillis(days(1));
class InvalidBranchError extends TaggedError()("RepositoryCacheInvalidBranchError", {
  branch: String$1,
  message: String$1
}) {
}
class CloneFailedError extends TaggedError()("RepositoryCacheCloneFailedError", {
  repository: String$1,
  message: String$1
}) {
}
class FetchFailedError extends TaggedError()("RepositoryCacheFetchFailedError", {
  repository: String$1,
  message: String$1
}) {
}
class CheckoutFailedError extends TaggedError()(
  "RepositoryCacheCheckoutFailedError",
  {
    repository: String$1,
    branch: String$1,
    message: String$1
  }
) {
}
class ResetFailedError extends TaggedError()("RepositoryCacheResetFailedError", {
  repository: String$1,
  message: String$1
}) {
}
class LockFailedError extends TaggedError()("RepositoryCacheLockFailedError", {
  localPath: String$1,
  message: String$1
}) {
}
class CacheOperationError extends TaggedError()("RepositoryCacheOperationError", {
  operation: String$1,
  path: String$1,
  message: String$1
}) {
}
class Service extends Service$4()("@opencode/RepositoryCache") {
}
const isError = is(
  Union([
    InvalidBranchError,
    CloneFailedError,
    FetchFailedError,
    CheckoutFailedError,
    ResetFailedError,
    LockFailedError,
    CacheOperationError
  ])
);
const validateBranch = fn("RepositoryCache.validateBranch")(function* (branch) {
  return yield* try_({
    try: () => validateBranch$1(branch),
    catch: (error) => new InvalidBranchError({ branch, message: errorMessage(error) })
  });
});
const layer = effect(
  Service,
  gen(function* () {
    const fs = yield* FSUtil.Service;
    const git = yield* Service$1;
    const flock = yield* EffectFlock.Service;
    const global$1 = yield* Service$2;
    const kv = yield* Service$3;
    return Service.of({
      ensure: fn("RepositoryCache.ensure")(function* (input) {
        if (input.branch) yield* validateBranch(input.branch);
        const repository = input.reference.label;
        const localPath = cachePath(global$1.repos, input.reference, input.branch);
        const key = `repository-cache:${localPath}`;
        const cloneTarget = parse(input.reference.remote) ?? input.reference;
        return yield* flock.withLock(
          gen(function* () {
            yield* cacheOperation(fs.ensureDir(path__default.dirname(localPath)), "ensure cache directory", localPath);
            const existing = yield* git.repo.discover(AbsolutePath.make(localPath));
            const origin = existing ? yield* git.remote.get(existing).pipe(orElseSucceed(() => void 0)) : void 0;
            const originReference = origin ? parse(origin) : void 0;
            const worktree = existing ? yield* fs.resolve(localPath) : void 0;
            const reuse = Boolean(
              existing && existing.worktree === worktree && originReference && same(originReference, cloneTarget)
            );
            if (!reuse && (yield* fs.existsSafe(localPath))) {
              yield* cacheOperation(fs.remove(localPath, { recursive: true }), "remove stale cache", localPath);
            }
            const now = yield* currentTimeMillis;
            const previous = getOrUndefined(decodeUnknownOption(Refresh)(yield* kv.get(key)));
            const refresh = input.refresh === "daily" ? !previous || now - previous.attemptedAt >= refreshInterval : input.refresh;
            const status = !reuse ? "cloned" : refresh ? "refreshed" : "cached";
            if (status !== "cached") {
              yield* kv.set(key, { attemptedAt: now });
              if (status === "cloned") {
                yield* git.repo.clone({
                  remote: input.reference.remote,
                  directory: AbsolutePath.make(localPath),
                  branch: input.branch
                }).pipe(mapError((error) => new CloneFailedError({ repository, message: error.message })));
              }
              if (status === "refreshed") {
                if (!existing)
                  return yield* new FetchFailedError({ repository, message: "Repository is unavailable" });
                yield* git.sync.fetchRemotes(existing).pipe(mapError((error) => new FetchFailedError({ repository, message: error.message })));
                if (input.branch) {
                  yield* git.sync.fetchBranch(existing, { branch: input.branch }).pipe(mapError((error) => new FetchFailedError({ repository, message: error.message })));
                }
                const branch = input.branch ?? (yield* git.history.defaultRemoteBranch(existing));
                if (branch) {
                  yield* git.sync.checkoutRemoteBranch(existing, { branch }).pipe(
                    mapError(
                      (error) => new CheckoutFailedError({ repository, branch, message: error.message })
                    )
                  );
                }
                const target = branch ?? (yield* git.history.branch(existing));
                yield* git.sync.resetHard(existing, target ? `origin/${target}` : "HEAD").pipe(mapError((error) => new ResetFailedError({ repository, message: error.message })));
              }
            }
            const checkout = yield* git.repo.discover(AbsolutePath.make(localPath));
            return {
              repository,
              host: input.reference.host,
              remote: input.reference.remote,
              localPath,
              status,
              head: checkout ? yield* git.history.head(checkout) : void 0,
              branch: checkout ? yield* git.history.branch(checkout) : void 0
            };
          }),
          key
        ).pipe(
          mapError(
            (error) => isError(error) ? error : new LockFailedError({ localPath, message: errorMessage(error) })
          )
        );
      })
    });
  })
);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [EffectFlock.node, FSUtil.node, node$1, node$2, node$3]
});
function errorMessage(error) {
  return error instanceof globalThis.Error ? error.message : String(error);
}
function cacheOperation(effect, operation, target) {
  return effect.pipe(
    mapError((error) => new CacheOperationError({ operation, path: target, message: errorMessage(error) }))
  );
}

export { CacheOperationError, CheckoutFailedError, CloneFailedError, FetchFailedError, InvalidBranchError, LockFailedError, ResetFailedError, Service, isError, node, validateBranch };
