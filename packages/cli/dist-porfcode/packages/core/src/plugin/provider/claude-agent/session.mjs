import * as ClaudeSessionHooks from "./session.mjs";
import '../../../../../ai/src/decision.mjs';
import '../../../../../ai/src/embedding.mjs';
import '../../../../../ai/src/image.mjs';
import '../../../../../ai/src/route/media.mjs';
import '../../../../../ai/src/schema/ids.mjs';
import '../../../../../ai/src/schema/options.mjs';
import { ToolMessage, AssistantMessage } from '../../../../../ai/src/schema/messages.mjs';
import '../../../../../ai/src/schema/events.mjs';
import '../../../../../ai/src/schema/errors.mjs';
import '../../../../../ai/src/route/client.mjs';
import '../../../../../ai/src/utils/json.mjs';
import '../../../../../ai/src/protocols/shared.mjs';
import '../../../../../ai/src/speech.mjs';
import '../../../../../ai/src/transcription.mjs';
import '../../../../../ai/src/video.mjs';
import '../../../../../ai/src/ai.mjs';
import '../../../../../ai/src/route/executor.mjs';
import '../../../../../ai/src/media.mjs';
import '../../../../../ai/src/generation.mjs';
import '../../../../../ai/src/provider-error.mjs';
import { HEADER, FORK_HEADER } from './language-model/request-kind.mjs';
import { ID } from './provider.mjs';
import { is, Struct, Literal } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, orDie, sync } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const isAborted = is(Struct({ error: Struct({ type: Literal("aborted") }) }));
const flagToolError = (part) => {
  if (part.result.type !== "error") return part;
  const flags = {
    ...part.providerMetadata?.[ID],
    toolError: true,
    toolAborted: isAborted(part.result.value)
  };
  return { ...part, providerMetadata: { ...part.providerMetadata, [ID]: flags } };
};
const register = fn("ClaudeSessionHooks.register")(function* (ctx) {
  yield* ctx.session.hook(
    "model.request",
    (event) => gen(function* () {
      event.headers[HEADER] = event.kind;
      if (event.kind !== "primary") return;
      const session = yield* ctx.session.get({ sessionID: event.sessionID }).pipe(orDie);
      if (session.fork) event.headers[FORK_HEADER] = session.fork.sessionID;
    }),
    { providerID: ID }
  );
  yield* ctx.session.hook(
    "context",
    (event) => sync(() => {
      delete event.options.maxTokens;
      event.messages = event.messages.map((message) => {
        if (message.role === "tool")
          return new ToolMessage({ ...message, content: message.content.map(flagToolError) });
        if (message.role !== "assistant") return message;
        const content = message.content.map((part) => part.type === "tool-result" ? flagToolError(part) : part);
        return new AssistantMessage({ ...message, content });
      });
    }),
    { providerID: ID }
  );
  yield* ctx.session.hook(
    "retry",
    (event) => sync(() => {
      event.decision = { retry: false };
    }),
    { providerID: ID }
  );
});

export { register };
