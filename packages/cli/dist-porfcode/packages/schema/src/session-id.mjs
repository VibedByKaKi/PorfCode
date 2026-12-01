import { descending } from './identifier.mjs';
import { statics } from './schema.mjs';
import { String, isStartingWith, brand, annotate } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const SessionID = String.check(isStartingWith("ses")).pipe(
  brand("SessionID"),
  annotate({ identifier: "Session.ID" }),
  statics((schema) => ({
    create: () => schema.make("ses_" + descending())
  }))
);

export { SessionID };
