import * as SessionInterruptTool from "./session-interrupt.mjs";
import '../../../../ai/src/decision.mjs';
import '../../../../ai/src/embedding.mjs';
import '../../../../ai/src/image.mjs';
import '../../../../ai/src/route/media.mjs';
import '../../../../ai/src/schema/ids.mjs';
import '../../../../ai/src/schema/options.mjs';
import '../../../../ai/src/schema/messages.mjs';
import '../../../../ai/src/schema/events.mjs';
import { ToolFailure } from '../../../../ai/src/schema/errors.mjs';
import '../../../../ai/src/route/client.mjs';
import '../../../../ai/src/utils/json.mjs';
import '../../../../ai/src/protocols/shared.mjs';
import '../../../../ai/src/speech.mjs';
import '../../../../ai/src/transcription.mjs';
import '../../../../ai/src/video.mjs';
import '../../../../ai/src/ai.mjs';
import '../../../../ai/src/route/executor.mjs';
import '../../../../ai/src/media.mjs';
import '../../../../ai/src/generation.mjs';
import '../../../../ai/src/provider-error.mjs';
import { Service as Service$2 } from '../../flag.mjs';
import { Service as Service$1 } from '../../job.mjs';
import { Service } from '../../session.mjs';
import { toolFailure } from '../runtime.mjs';
import { Struct, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { ID } from '../../session/schema.mjs';
import { fn, gen, mapError, orDie, forEach } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const Input = Struct({
  sessionID: ID.annotate({ description: "The session to interrupt." })
});
const Plugin = {
  id: "opencode.tool.session-interrupt",
  effect: fn("SessionInterruptTool.Plugin")(function* (ctx) {
    const sessions = yield* Service;
    const jobs = yield* Service$1;
    const flags = yield* Service$2;
    const stop = (sessionID) => gen(function* () {
      yield* jobs.cancelSession(sessionID);
      yield* sessions.interrupt(sessionID);
      yield* jobs.cancelSession(sessionID);
      const children = yield* sessions.list({ parentID: sessionID, limit: 1e3 }).pipe(orDie);
      yield* forEach(children.data, (child) => stop(child.id), { discard: true });
    });
    yield* ctx.tool.transform((editor) => {
      if (!flags.current().full_codemode.enabled) return;
      editor.add({
        name: "interrupt",
        description: "Interrupt a session, and stop its background commands and subagents too.",
        input: Input,
        output: String,
        options: { namespace: "opencode.session", codemode: true },
        execute: (input, context) => gen(function* () {
          yield* sessions.get(input.sessionID);
          let id = context.sessionID;
          while (id) {
            if (id === input.sessionID)
              return yield* new ToolFailure({ message: "A session can't interrupt itself or a session above it" });
            id = (yield* sessions.get(id)).parentID;
          }
          yield* stop(input.sessionID);
          return { output: `Interrupted session ${input.sessionID}.` };
        }).pipe(mapError(toolFailure(`Unable to interrupt session ${input.sessionID}`)))
      });
    }).pipe(orDie);
  })
};

export { Input, Plugin };
