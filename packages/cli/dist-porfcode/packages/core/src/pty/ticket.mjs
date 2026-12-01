import * as PtyTicket from "./ticket.mjs";
import '../../../schema/src/pty-ticket.mjs';
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { gen, fn, die } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make as make$1, invalidateWhen, set } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cache.mjs';
import { toSeconds, fromInputUnsafe, seconds } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const DEFAULT_TTL = seconds(60);
const CAPACITY = 1e4;
class Service extends Service$1()("@opencode/PtyTicket") {
}
function stored(scope) {
  return {
    target: scope.ptyID !== void 0 ? `pty:${scope.ptyID}` : `mcp:${scope.mcpClient}`,
    directory: scope.directory,
    workspaceID: scope.workspaceID
  };
}
function matches(record, input) {
  return record.target === input.target && record.directory === input.directory && record.workspaceID === input.workspaceID;
}
const noLookup = () => die(new Error("PtyTicket cache must be used via set/invalidateWhen, never get"));
const make = (ttl = DEFAULT_TTL) => gen(function* () {
  const cache = yield* make$1({ capacity: CAPACITY, lookup: noLookup, timeToLive: ttl });
  const expiresIn = Math.max(1, Math.round(toSeconds(fromInputUnsafe(ttl))));
  return Service.of({
    issue: fn("PtyTicket.issue")(function* (input) {
      const ticket = crypto.randomUUID();
      yield* set(cache, ticket, stored(input));
      return { ticket, expires_in: expiresIn };
    }),
    consume: fn("PtyTicket.consume")(function* (input) {
      return yield* invalidateWhen(cache, input.ticket, (record) => matches(record, stored(input)));
    })
  });
});
const layer = effect(Service, make());
const node = makeGlobalNode({ service: Service, layer, deps: [] });

export { Service, make, node };
