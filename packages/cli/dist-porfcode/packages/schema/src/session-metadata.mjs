import { Record, Json, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const SessionMetadata = Record(String, Json).annotate({
  identifier: "Session.Metadata"
});

export { SessionMetadata };
