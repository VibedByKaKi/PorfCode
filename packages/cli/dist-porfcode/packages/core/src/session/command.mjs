import * as SessionCommand from "./command.mjs";
import { Service as Service$1 } from '../command.mjs';
import { Service } from '../instance/service.mjs';
import { awaitActivation } from '../plugin/service.mjs';
import { fn, gen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const execute = fn("SessionCommand.execute")(function* (input) {
  const instances = yield* Service;
  yield* gen(function* () {
    yield* awaitActivation;
    const commands = yield* Service$1;
    yield* commands.execute({
      name: input.command,
      invocation: {
        sessionID: input.session.id,
        prompt: {
          text: input.text,
          files: input.files,
          agents: input.agents,
          skills: input.skills
        },
        delivery: input.delivery ?? "steer"
      }
    });
  }).pipe(instances.provide(input.session));
});

export { execute };
