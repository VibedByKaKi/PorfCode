import { Service } from '../../../core/src/push/list.mjs';
import { InvalidRequestError, PushDeviceNotFoundError } from '../../../protocol/src/errors.mjs';
import { Service as Service$1 } from '../../../core/src/session.mjs';
import { gen, fnUntraced, option, fn, mapError, catchTags, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const makePush = gen(function* () {
  const list = yield* Service;
  const sessions = yield* Service$1;
  const invalid = (error) => new InvalidRequestError({ message: error.reason });
  const notFound = (error) => new PushDeviceNotFoundError({ deviceID: error.id, message: error.message });
  const rejectSubagent = fnUntraced(function* (sessionID) {
    const session = getOrUndefined(yield* sessions.get(sessionID).pipe(option));
    if (session?.parentID)
      return yield* new InvalidRequestError({ message: "Set the bell on the top-level session, not on a subagent" });
  });
  return {
    get: fn("PushHandler.get")(function* () {
      return { data: yield* list.info() };
    }),
    register: fn("PushHandler.register")(function* (id, payload) {
      return { data: yield* list.register(id, payload).pipe(mapError(invalid)) };
    }),
    remove: fn("PushHandler.remove")(function* (id) {
      yield* list.remove(id);
      return NoContent.make();
    }),
    update: fn("PushHandler.update")(function* (id, payload) {
      return { data: yield* list.update(id, payload).pipe(mapError(notFound)) };
    }),
    setDeviceBell: fn("PushHandler.setDeviceBell")(function* (id, sessionID, bell) {
      yield* rejectSubagent(sessionID);
      return {
        data: yield* list.setDeviceBell(id, sessionID, bell).pipe(
          catchTags({
            "PushList.InvalidError": (error) => fail(invalid(error)),
            "PushList.NotFoundError": (error) => fail(notFound(error))
          })
        )
      };
    }),
    removeDeviceBell: fn("PushHandler.removeDeviceBell")(function* (id, sessionID) {
      yield* list.removeDeviceBell(id, sessionID).pipe(mapError(notFound));
      return NoContent.make();
    }),
    setSessionBell: fn("PushHandler.setSessionBell")(function* (sessionID, bell) {
      yield* rejectSubagent(sessionID);
      return { data: yield* list.setSessionBell(sessionID, bell).pipe(mapError(invalid)) };
    }),
    removeSessionBell: fn("PushHandler.removeSessionBell")(function* (sessionID) {
      yield* list.removeSessionBell(sessionID);
      return NoContent.make();
    }),
    setSettings: fn("PushHandler.setSettings")(function* (settings) {
      return { data: yield* list.setSettings(settings).pipe(mapError(invalid)) };
    })
  };
});

export { makePush };
