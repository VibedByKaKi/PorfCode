import * as Status from "./service-status.mjs";
import { fnUntraced } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make as make$1, update, get } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';

const make = fnUntraced(function* (options = {}) {
  const current = yield* make$1(options.initial ?? { type: "starting" });
  const beginStopping = update(
    current,
    (status) => status.type === "stopping" ? status : { type: "stopping" }
  );
  return {
    current: get(current),
    ready: update(current, (status) => status.type === "starting" ? { type: "ready" } : status),
    fail: update(current, (status) => status.type === "starting" ? { type: "failed" } : status),
    beginStopping
  };
});

export { make };
