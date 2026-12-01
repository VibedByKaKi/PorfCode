import * as SessionRecord from "./record.mjs";
import { Struct, String, optional, Boolean, Array as ArraySchema, decodeUnknownOption } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const Checkpoint = Struct({ hash: String, claudeMessageID: optional(String) });
const Record = Struct({
  claudeSessionID: String,
  history: optional(ArraySchema(Checkpoint)),
  // After cancellation, Claude owns the partial reply; history ends at the input it received.
  interrupted: optional(Boolean)
});
function make(storage) {
  return {
    get: fn("SessionRecord.get")(function* (sessionID, configDir) {
      const saved = decodeUnknownOption(Record)(yield* storage.get(key(sessionID, configDir)));
      return getOrUndefined(saved);
    }),
    set: (sessionID, record, configDir) => storage.set(key(sessionID, configDir), record),
    remove: fn("SessionRecord.remove")(function* (sessionID) {
      yield* storage.remove(key(sessionID));
      const folders = yield* storage.scan({ prefix: `${key(sessionID)}:` });
      for (const entry of folders.entries) yield* storage.remove(entry.key);
    })
  };
}
function key(sessionID, configDir) {
  return configDir ? `sessions/${sessionID}:${configDir}` : `sessions/${sessionID}`;
}

export { make };
