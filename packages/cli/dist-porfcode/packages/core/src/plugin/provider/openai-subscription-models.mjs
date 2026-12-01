import * as OpenAISubscriptionModels from "./openai-subscription-models.mjs";
import { Service as Service$1 } from '../../bus.mjs';
import { Service as Service$2 } from '../../flag.mjs';
import { ID } from '../../provider.mjs';
import { Service } from '../../models-dev.mjs';
import { fnUntraced, suspend, map, flatMap, void as void_, forkScoped } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Event } from '../../../../schema/src/models-dev.mjs';
import { runForEach, filter } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const track = fnUntraced(function* (list, reload) {
  const modelsDev = yield* Service;
  const bus = yield* Service$1;
  const flags = yield* Service$2;
  const read = suspend(() => modelsDev.get(flags.current().model_speeds.enabled)).pipe(
    map((data) => {
      const ids = data.find((provider) => provider.info.id === ID.openai)?.subscriptions?.[list];
      return ids?.length ? new Set(ids) : void 0;
    })
  );
  const state = { current: yield* read };
  const update = read.pipe(
    flatMap((next) => {
      if (same(next, state.current)) return void_;
      state.current = next;
      return reload;
    })
  );
  yield* bus.subscribe(Event.Refreshed).pipe(
    runForEach(() => update),
    forkScoped({ startImmediately: true })
  );
  yield* flags.changes().pipe(
    filter((keys) => keys.has("model_speeds")),
    runForEach(() => update),
    forkScoped({ startImmediately: true })
  );
  yield* update;
  return state;
});
function same(left, right) {
  if (!left || !right) return left === right;
  return left.size === right.size && [...left].every((id) => right.has(id));
}

export { track };
