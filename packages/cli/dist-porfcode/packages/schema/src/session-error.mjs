import * as SessionError from "./session-error.mjs";
import { NonNegativeInt, optional } from './schema.mjs';
import { Struct, String, Int, isBetween } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Error = Struct({
  type: String,
  message: String,
  status: Int.check(isBetween({ minimum: 100, maximum: 599 })).pipe(optional),
  response: Struct({ body: String }).pipe(optional),
  /** How long the provider asked to wait before trying again, counted from when the failure was recorded. */
  retryAfterMs: NonNegativeInt.pipe(optional)
}).annotate({ identifier: "Session.StructuredError" });

export { Error };
