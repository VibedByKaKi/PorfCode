import * as ServerPairing from "./pairing.mjs";
import { makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { randomBytes } from 'node:crypto';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, die } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make, invalidateWhen, set } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cache.mjs';
import { toSeconds, minutes } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const TTL = minutes(5);
class Service extends Service$1()("@opencode/ServerPairing") {
}
const noLookup = () => die(new Error("ServerPairing cache must be used via set/invalidateWhen, never get"));
const layer = effect(
  Service,
  gen(function* () {
    const cache = yield* make({ capacity: 1e3, lookup: noLookup, timeToLive: TTL });
    return Service.of({
      issue: fn("ServerPairing.issue")(function* () {
        const code = randomBytes(16).toString("base64url");
        yield* set(cache, code, true);
        return { code, expires_in: toSeconds(TTL) };
      }),
      consume: fn("ServerPairing.consume")(function* (code) {
        return yield* invalidateWhen(cache, code, () => true);
      })
    });
  })
);
const node = makeGlobalNode({ service: Service, layer, deps: [] });

export { Service, node };
