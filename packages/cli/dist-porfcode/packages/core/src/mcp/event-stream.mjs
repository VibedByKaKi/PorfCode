import { TaggedError, String, Number, optional, Json } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { min, exponential, spaced, jittered } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schedule.mjs';

const reopen = min([exponential("1 second"), spaced("30 seconds")]).pipe(
  jittered
);
class EventStreamRejectedError extends TaggedError()(
  "MCP.EventStreamRejectedError",
  {
    server: String,
    code: Number,
    message: String
  }
) {
}
class EventStreamTerminatedError extends TaggedError()(
  "MCP.EventStreamTerminatedError",
  {
    server: String,
    code: Number,
    message: String,
    data: optional(Json)
  }
) {
}

export { EventStreamRejectedError, EventStreamTerminatedError, reopen };
