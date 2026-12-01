import * as SessionSynthetic from "./synthetic.mjs";
import { NotFoundError, SyntheticConflictError } from './error.mjs';
import './inbox.mjs';
import { ID } from '../../../schema/src/session-message.mjs';
import { fn, flatMap, succeed, catchTag, uninterruptible } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { SyntheticPayload } from '../../../schema/src/session-inbox.mjs';

const make = (store, inbox, wake) => fn("Session.synthetic")(function* (input) {
  const sessionID = input.sessionID;
  const get = store.get(sessionID).pipe(flatMap((session) => session ? succeed(session) : new NotFoundError({ sessionID })));
  yield* get;
  const id = input.id ?? ID.create();
  const admitted = yield* inbox.admit({
    id,
    sessionID,
    item: {
      type: "synthetic",
      delivery: input.delivery ?? "steer",
      payload: SyntheticPayload.make({
        text: input.text,
        description: input.description,
        metadata: input.metadata
      })
    }
  }).pipe(
    catchTag("SessionInbox.LifecycleConflict", () => new SyntheticConflictError({ sessionID, inputID: id }))
  );
  if (input.resume !== false && !(yield* get).revert) yield* wake(sessionID);
  return admitted;
}, uninterruptible);

export { make };
