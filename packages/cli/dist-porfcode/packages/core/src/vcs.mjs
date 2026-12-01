import * as Vcs from "./vcs.mjs";
import path__default from 'path';
import { Info as Info$1 } from '../../schema/src/file-diff.mjs';
import { Event } from '../../schema/src/filesystem.mjs';
import { Info, Base, BranchList, FileStatus } from '../../schema/src/vcs.mjs';
export { Mode, Untracked } from '../../schema/src/vcs.mjs';
import { BranchUpdated } from '../../schema/src/vcs-event.mjs';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import '../../util/src/process.mjs';
import { typeFollowing, exists } from './environment/files.mjs';
import { node as node$1, Service as Service$1 } from './environment/environment.mjs';
import { node as node$2, Service as Service$2 } from './location.mjs';
import { root } from './project.mjs';
import { node as node$3, Service as Service$3 } from './bus.mjs';
import { create, reconcile } from './state.mjs';
import { MAX_TOTAL_PATCH_BYTES, PATCH_CONTEXT_LINES, emptyPatch } from './vcs/patch.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, scope, fn, flatMap, orElseSucceed, catchCauseIf, logWarning, withSpan, forkScoped, map, catchTags, undefined as undefined_, fail, catchCause, failCause, orDie, andThen, as } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { makeRuntime } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberSet.mjs';
import { decodeUnknownEffect, toType, NullOr, Array as ArraySchema, TaggedError, Literals, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { withPermit, makeUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { filter, runForEach } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { hasInterrupts, squash } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { Service as Service$4 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class DiffError extends TaggedError()("Vcs.DiffError", {
  message: String
}) {
}
class InitializeError extends TaggedError()("Vcs.InitializeError", {
  kind: Literals(["missing", "conflict", "unknown", "unsupported", "failed"])
}) {
}
class Service extends Service$4()("@opencode/Vcs") {
}
const layer = effect(
  Service,
  gen(function* () {
    const environment = yield* Service$1;
    const fs = yield* FSUtil.Service;
    const location$1 = yield* Service$2;
    const bus = yield* Service$3;
    const root$1 = yield* scope;
    const fork = yield* makeRuntime();
    const vcs = location$1.vcs;
    const current = { info: { branch: {} } };
    const refreshLock = makeUnsafe(1);
    const scope$1 = {
      directory: location$1.directory,
      worktree: location$1.project.directory,
      canonical: location$1.project.canonical,
      ...vcs ? { store: vcs.store } : {}
    };
    const decodeInfo = decodeUnknownEffect(toType(Info));
    const decodeBase = decodeUnknownEffect(NullOr(Base));
    const decodeBranches = decodeUnknownEffect(BranchList);
    const decodeStatus = decodeUnknownEffect(ArraySchema(FileStatus));
    const decodeDiff = decodeUnknownEffect(ArraySchema(Info$1));
    const state = create({
      name: "vcs",
      initial: () => ({ providers: /* @__PURE__ */ new Map() }),
      editor: (editor) => ({
        add: (provider) => editor.providers.set(provider.id, provider),
        default: {
          get: () => editor.selection,
          set: (selection) => editor.selection = selection
        }
      }),
      notify: () => reconcile(root$1, fork, () => refresh())
    });
    const selected = () => {
      const value = state.get();
      const id = value.selection ?? vcs?.type;
      return id ? value.providers.get(id) : void 0;
    };
    const protect = (provider, operation, effect, fallback) => effect.pipe(
      catchCause(
        (cause) => hasInterrupts(cause) ? failCause(cause).pipe(orDie) : logWarning("vcs provider failed", { provider: provider.id, operation, cause }).pipe(
          as(fallback)
        )
      )
    );
    const review = (provider, operation, effect) => effect.pipe(
      catchCause((cause) => {
        if (hasInterrupts(cause)) return failCause(cause).pipe(orDie);
        const error = squash(cause);
        return logWarning("vcs provider failed", { provider: provider.id, operation, cause }).pipe(
          andThen(
            fail(
              error instanceof DiffError ? error : new DiffError({
                message: operation === "base" ? "VCS provider could not resolve a review base" : "VCS provider could not produce a diff"
              })
            )
          )
        );
      })
    );
    const refresh = fn("Vcs.refresh")(function* () {
      const changed = yield* gen(function* () {
        const provider = selected();
        const next = provider ? {
          ...yield* protect(provider, "info", provider.info(scope$1).pipe(flatMap(decodeInfo)), {
            branch: {}
          }),
          provider: provider.id
        } : { branch: {} };
        const changed2 = current.info.branch.current !== next.branch.current;
        current.info = next;
        return changed2;
      }).pipe(withPermit(refreshLock));
      if (!changed) return;
      while (true) {
        const branch = current.info.branch.current;
        yield* bus.publish(BranchUpdated, { branch });
        if (branch === current.info.branch.current) return;
      }
    });
    if (vcs && environment.local) {
      const store = yield* fs.realPath(vcs.store).pipe(orElseSucceed(() => vcs.store));
      const isBranchMetadata = vcs.type === "git" ? (file) => path__default.basename(file) === "HEAD" && FSUtil.contains(store, file) : (file) => path__default.resolve(file) === path__default.join(store, "branch");
      yield* bus.subscribe(Event.Changed).pipe(
        filter((event) => isBranchMetadata(event.data.file)),
        runForEach(
          (event) => refresh().pipe(
            catchCauseIf(
              (cause) => !hasInterrupts(cause),
              (cause) => logWarning("vcs refresh failed", { file: event.data.file, cause })
            ),
            withSpan("Vcs.refreshBranch", { attributes: { file: event.data.file } })
          )
        ),
        forkScoped({ startImmediately: true })
      );
    }
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      initialize: fn("Vcs.initialize")(function* (providerID) {
        if (!environment.available) return yield* new InitializeError({ kind: "unsupported" });
        const type = yield* typeFollowing(environment.files, location$1.project.directory).pipe(
          catchTags({
            "Environment.NotFound": () => undefined_,
            "Environment.Failed": () => fail(new InitializeError({ kind: "failed" }))
          })
        );
        if (type !== "directory") return yield* new InitializeError({ kind: "missing" });
        if (yield* root(
          { exists: (target) => exists(environment.files, target) },
          location$1.project.directory,
          void 0,
          environment.path
        ))
          return yield* new InitializeError({ kind: "conflict" });
        const provider = state.get().providers.get(providerID);
        if (!provider) return yield* new InitializeError({ kind: "unknown" });
        if (!provider.init) return yield* new InitializeError({ kind: "unsupported" });
        yield* provider.init(scope$1).pipe(
          catchCause(
            (cause) => hasInterrupts(cause) ? failCause(cause).pipe(orDie) : logWarning("vcs initialization failed", { provider: providerID, cause }).pipe(
              andThen(fail(new InitializeError({ kind: "failed" })))
            )
          )
        );
      }),
      info: fn("Vcs.info")(function* () {
        return current.info;
      }),
      base: fn("Vcs.base")(function* () {
        const provider = selected();
        if (!provider?.base) return null;
        return yield* review(provider, "base", provider.base(scope$1).pipe(flatMap(decodeBase)));
      }),
      branches: fn("Vcs.branches")(function* (options) {
        const provider = selected();
        if (provider)
          return yield* protect(
            provider,
            "branches",
            provider.branches({ ...scope$1, ...options }).pipe(flatMap(decodeBranches)),
            []
          );
        return [];
      }),
      status: fn("Vcs.status")(function* () {
        const provider = selected();
        if (provider)
          return yield* protect(
            provider,
            "status",
            provider.status(scope$1).pipe(
              flatMap(decodeStatus),
              map((rows) => Array.from(rows))
            ),
            []
          );
        return [];
      }),
      diff: fn("Vcs.diff")(function* (mode, options) {
        const provider = selected();
        if (!provider) return [];
        const rows = yield* review(
          provider,
          "diff",
          provider.diff({
            ...scope$1,
            mode,
            ...options?.base !== void 0 ? { base: options.base } : {},
            ...options?.untracked !== void 0 ? { untracked: options.untracked } : {},
            context: options?.context ?? PATCH_CONTEXT_LINES,
            maxOutputBytes: MAX_TOTAL_PATCH_BYTES
          }).pipe(flatMap(decodeDiff))
        );
        let total = 0;
        return rows.map((row) => {
          const bytes = Buffer.byteLength(row.patch);
          if (total + bytes > MAX_TOTAL_PATCH_BYTES) return { ...row, patch: emptyPatch(row.file) };
          total += bytes;
          return row;
        });
      })
    });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, FSUtil.node, node$2, node$3]
});

export { Base, BranchList, DiffError, FileStatus, Info, InitializeError, Service, node };
