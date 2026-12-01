import * as EventLog from "./event-log.mjs";
import { Seq } from './event.mjs';
import { optional } from './schema.mjs';
import { Struct, String, Literal } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Synced = Struct({
  type: Literal("log.synced"),
  aggregateID: String,
  seq: optional(Seq)
}).annotate({
  identifier: "EventLog.Synced",
  description: "Marker emitted once when a log read reaches its captured watermark. The reader holds every event committed at or below seq."
});

export { Synced };
