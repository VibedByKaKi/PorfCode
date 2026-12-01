import * as KeyedMutex from "./keyed-mutex.mjs";
import { sync, suspend, ensuring } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { makeUnsafe as makeUnsafe$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';

const makeUnsafe = () => {
  const locks = /* @__PURE__ */ new Map();
  const withLock = (key) => (effect) => suspend(() => {
    const current = locks.get(key);
    const entry = current ?? { semaphore: makeUnsafe$1(1), users: 0 };
    if (!current) locks.set(key, entry);
    entry.users++;
    return entry.semaphore.withPermit(effect).pipe(
      ensuring(
        sync(() => {
          entry.users--;
          if (entry.users === 0) locks.delete(key);
        })
      )
    );
  });
  return { size: sync(() => locks.size), withLock };
};
const make = () => sync(makeUnsafe);

export { make, makeUnsafe };
