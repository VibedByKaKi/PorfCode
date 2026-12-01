import { Service } from '../../../core/src/job.mjs';
import { Service as Service$1 } from '../../../core/src/session.mjs';
import { list } from '../../../core/src/session/background.mjs';
import { missingSession } from './session-error.mjs';
import { gen, fn, catchTag, option, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const makeJob = gen(function* () {
  const jobs = yield* Service;
  const sessions = yield* Service$1;
  const lookup = {
    get: (sessionID) => sessions.get(sessionID).pipe(option, map(getOrUndefined))
  };
  return {
    list: fn("JobHandler.list")(function* (query) {
      if (query.sessionID !== void 0) {
        yield* sessions.get(query.sessionID).pipe(catchTag("Session.NotFoundError", missingSession));
      }
      return {
        data: yield* list(jobs, lookup, query)
      };
    }),
    cancel: fn("JobHandler.cancel")(function* (id) {
      yield* jobs.cancel(id);
    })
  };
});

export { makeJob };
