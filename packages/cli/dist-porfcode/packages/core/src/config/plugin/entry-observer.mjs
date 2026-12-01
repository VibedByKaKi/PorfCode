import * as ConfigEntryObserver from "./entry-observer.mjs";
import { FSUtil } from '../../../../util/src/fs-util.mjs';
import path__default from 'path';
import { isDeepStrictEqual } from 'node:util';
import '../../config.mjs';
import { fnUntraced, gen, forkScoped, tap, sync, andThen, map } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { runForEach, filterEffect, fromSubscription, debounce } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { sliding, subscribe, publish } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PubSub.mjs';

const observe = fnUntraced(function* (config, event, reload, select) {
  const loaded = { entries: yield* config.entries() };
  const refresh = gen(function* () {
    const entries = yield* config.entries();
    const changed = !select || !isDeepStrictEqual(select(loaded.entries), select(entries));
    loaded.entries = entries;
    if (changed) yield* reload;
  });
  yield* event.subscribe({ types: ["config.updated"] }).pipe(
    runForEach(() => refresh),
    forkScoped({ startImmediately: true })
  );
  loaded.entries = yield* config.entries();
  return loaded;
});
const observeSources = fnUntraced(function* (input) {
  const config = input.config;
  const loaded = { documents: [] };
  const reload = input.load().pipe(
    tap((documents) => sync(() => loaded.documents = documents)),
    andThen(input.reload)
  );
  const changes = yield* sliding(1);
  const notify = () => publish(changes, void 0);
  yield* config.changes().pipe(
    filterEffect(
      (update) => map(config.entries(), (entries) => isDirectorySource(entries, update.path, input.directories))
    ),
    runForEach(notify),
    forkScoped({ startImmediately: true })
  );
  yield* input.event.subscribe({ types: ["config.updated"] }).pipe(runForEach(notify), forkScoped({ startImmediately: true }));
  const updates = yield* subscribe(changes);
  yield* fromSubscription(updates).pipe(
    debounce("100 millis"),
    runForEach(() => reload),
    forkScoped({ startImmediately: true })
  );
  loaded.documents = yield* input.load();
  return loaded;
});
function isDirectorySource(entries, file, names) {
  return entries.some(
    (entry) => entry.type === "directory" && names.some((name) => FSUtil.contains(path__default.join(entry.path, name), file))
  );
}

export { isDirectorySource, observe, observeSources };
