import * as SkillTool from "./skill.mjs";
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
import { FSUtil } from '../../../../util/src/fs-util.mjs';
import { ID, Service, prepare } from '../../skill.mjs';
import { Service as Service$1, invocation } from '../../permission.mjs';
import { Struct, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, mapError, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const name = "skill";
const Input = Struct({
  id: ID.annotate({ description: "The ID of an available skill or a skill explicitly referenced by the user" })
});
const Output = Struct({
  directory: String,
  content: String
});
const description = [
  "Load a specialized skill's instructions and resources into the current conversation when the task at hand matches its description.",
  "",
  "The skill ID must match an available skill or a skill explicitly referenced by the user."
].join("\n");
const unableToLoad = (name2, error) => new ToolFailure({ message: `Unable to load skill ${name2}`, error });
const Plugin = {
  id: "opencode.tool.skill",
  effect: fn("SkillTool.Plugin")(function* (ctx) {
    const fs = yield* FSUtil.Service;
    const skills = yield* Service;
    const permission = yield* Service$1;
    yield* ctx.tool.transform(
      (editor) => editor.add({
        name,
        options: { codemode: false },
        description,
        input: Input,
        output: Output,
        execute: (input, context) => gen(function* () {
          const skill = yield* skills.resolve(input.id).pipe(mapError((error) => unableToLoad(input.id, error)));
          if (!skill) return yield* unableToLoad(input.id);
          return yield* gen(function* () {
            yield* permission.assert({
              action: name,
              ...yield* skills.approval(skill.id),
              ...invocation(context)
            });
            const { directory, output: content } = yield* prepare(
              fs,
              { ...skill, content: yield* skills.instructions(skill.id) },
              yield* skills.files(skill.id)
            );
            return {
              output: { directory, content },
              content,
              metadata: { name: skill.name, directory }
            };
          }).pipe(mapError((error) => unableToLoad(input.id, error)));
        })
      })
    ).pipe(orDie);
  })
};

export { Input, Output, Plugin, description, name };
