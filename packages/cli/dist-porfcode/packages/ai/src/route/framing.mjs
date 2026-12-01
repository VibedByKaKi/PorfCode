import * as Framing from "./framing.mjs";
import { makeParser } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Sse.mjs';
import '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { InvalidProviderOutputError, AIError } from '../schema/errors.mjs';
import { decodeText, mapAccumEffect, fromEffect, mkString } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { succeed, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const sseFraming = (bytes, events, includeDone = false) => bytes.pipe(
  decodeText(),
  mapAccumEffect(
    () => {
      const output = [];
      return {
        output,
        parser: makeParser((event) => {
          if (event._tag === "Event" && (events === void 0 || events.has(event.event)) && event.data.length > 0 && // Some OpenAI-compatible proxies serialize an empty flush as a bare
          // `data: null`, between events or after `[DONE]`. No protocol has a
          // null event, so it carries nothing and must not abort the stream.
          event.data !== "null" && // Vertex AI partner models (e.g. `xai/grok-4.6`) send their SSE
          // keepalive comment as `data: : keepalive` while reasoning.
          event.data !== ": keepalive" && (event.data !== "[DONE]" || includeDone || events !== void 0 && event.event !== "message"))
            output.push(event.data);
        })
      };
    },
    (state, chunk) => {
      const error = state.parser.feed(chunk);
      if (!error) return succeed([state, state.output.splice(0)]);
      const reason = new InvalidProviderOutputError({
        route: "sse",
        message: error.message,
        body: chunk,
        cause: error
      });
      return fail(new AIError({ reason }));
    }
  )
);
const sse = { id: "sse", frame: sseFraming };
const sseWithDone = {
  id: "sse",
  frame: (bytes) => sseFraming(bytes, void 0, true)
};
const sseEvents = (events) => ({
  id: "sse",
  frame: (bytes) => sseFraming(bytes, events)
});
const document = {
  id: "document",
  frame: (bytes) => fromEffect(mkString(bytes.pipe(decodeText())))
};

export { document, sse, sseEvents, sseFraming, sseWithDone };
