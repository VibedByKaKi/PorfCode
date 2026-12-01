import { InvalidRequestError } from '../../../protocol/src/errors.mjs';
import { MaxValueBytes } from '../../../schema/src/space.mjs';
import { Service } from '../space-store.mjs';
import { gen, fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const streamNotFound = () => new InvalidRequestError({ message: "No open event stream has this ID", kind: "stream_not_found", field: "stream" });
const repeated = (spaces) => new Set(spaces).size !== spaces.length;
const repeatedSpace = () => new InvalidRequestError({ message: "Each space may appear only once", field: "spaces" });
const makeSpace = gen(function* () {
  const store = yield* Service;
  return {
    write: fn("SpaceHandler.write")(function* (changes) {
      const encoder = new TextEncoder();
      const bytes = changes.reduce(
        (total, change) => total + (change.value === null ? 0 : encoder.encode(change.value).length),
        0
      );
      if (bytes > MaxValueBytes)
        return yield* new InvalidRequestError({ message: "Values exceed 1 MiB of UTF-8 in total", field: "changes" });
      return { spaces: yield* store.write(changes) };
    }),
    sync: fn("SpaceHandler.sync")(function* (spaces) {
      if (repeated(spaces.map((item) => item.space))) return yield* repeatedSpace();
      return { pages: yield* store.sync(spaces) };
    }),
    subscribe: fn("SpaceHandler.subscribe")(function* (payload) {
      if (repeated(payload.spaces.map((item) => item.space))) return yield* repeatedSpace();
      if (!(yield* store.subscribe(payload.stream, payload.spaces))) return yield* streamNotFound();
      return NoContent.make();
    }),
    unsubscribe: fn("SpaceHandler.unsubscribe")(function* (payload) {
      if (repeated(payload.spaces)) return yield* repeatedSpace();
      if (!(yield* store.unsubscribe(payload.stream, payload.spaces))) return yield* streamNotFound();
      return NoContent.make();
    }),
    reset: fn("SpaceHandler.reset")(function* () {
      yield* store.resetEpoch;
      return NoContent.make();
    })
  };
});

export { makeSpace };
