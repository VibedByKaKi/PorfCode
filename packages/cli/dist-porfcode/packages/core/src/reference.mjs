import * as Reference from "./reference.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { Event, Info as Info$1, Source as Source$1, LocalSource as LocalSource$1, GitSource as GitSource$1 } from '../../schema/src/reference.mjs';
import { node as node$1, Service as Service$1 } from '../../util/src/global.mjs';
import { node as node$2, Service as Service$2 } from './bus.mjs';
import { parseRemote, parse, isRemote, validateBranch, cachePath } from './repository.mjs';
import { node as node$3, Service as Service$3 } from './repository-cache.mjs';
import { AbsolutePath } from '../../schema/src/schema.mjs';
import { create, changes } from './state.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, forEach, catchCause, logWarning, suspend, sleep, andThen, forever, forkIn } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Scope } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Scope.mjs';
import { make, run, clear } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FiberHandle.mjs';
import { makeUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { Service as Service$4 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const LocalSource = LocalSource$1;
const GitSource = GitSource$1;
const Source = Source$1;
const Info = Info$1;
class Service extends Service$4()("@opencode/Reference") {
}
const layer = effect(
  Service,
  gen(function* () {
    const global$1 = yield* Service$1;
    const bus = yield* Service$2;
    const cache = yield* Service$3;
    const scope = yield* Scope;
    const list = (data = state.get()) => Array.from(data.sources).flatMap(([name, source]) => {
      const info = {
        name,
        source,
        ...source.description === void 0 ? {} : { description: source.description },
        ...source.hidden === void 0 ? {} : { hidden: source.hidden }
      };
      if (source.type === "local") return [Info.make({ ...info, path: source.path })];
      const repository = parse(source.repository);
      if (!repository || !isRemote(repository)) return [];
      if (source.branch) {
        try {
          validateBranch(source.branch);
        } catch {
          return [];
        }
      }
      return [
        Info.make({
          ...info,
          path: AbsolutePath.make(cachePath(global$1.repos, repository, source.branch))
        })
      ];
    });
    const refresh = fn("Reference.refresh")(function* () {
      yield* forEach(
        list(),
        (reference) => gen(function* () {
          if (reference.source.type !== "git") return;
          yield* cache.ensure({
            reference: parseRemote(reference.source.repository),
            branch: reference.source.branch,
            refresh: "daily"
          });
        }).pipe(
          catchCause(
            (cause) => logWarning("failed to materialize reference", { name: reference.name, cause })
          )
        ),
        { concurrency: 4, discard: true }
      );
    });
    const polling = yield* make();
    const pollingLock = makeUnsafe(1);
    const syncPolling = pollingLock.withPermit(
      suspend(
        () => list().some((reference) => reference.source.type === "git") ? run(polling, sleep("1 hour").pipe(andThen(refresh()), forever), {
          onlyIfMissing: true
        }) : clear(polling)
      )
    );
    const state = create({
      name: "reference",
      initial: () => ({ sources: /* @__PURE__ */ new Map() }),
      editor: (editor) => ({
        add: (name, source) => editor.sources.set(name, source),
        remove: (name) => editor.sources.delete(name),
        list: () => Array.from(editor.sources),
        get: (name) => editor.sources.get(name)
      }),
      notify: changes(
        list,
        () => gen(function* () {
          yield* syncPolling;
          yield* refresh().pipe(forkIn(scope));
          yield* bus.publish(Event.Updated, {});
        })
      )
    });
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      list: fn("Reference.list")(function* () {
        return list();
      })
    });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3]
});

export { Event, GitSource, Info, LocalSource, Service, Source, node };
