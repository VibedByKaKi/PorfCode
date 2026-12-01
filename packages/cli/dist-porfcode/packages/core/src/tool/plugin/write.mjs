import * as WriteTool from "./write.mjs";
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
import { Service } from '../../file-write.mjs';
import { Service as Service$1 } from '../../flag.mjs';
import { Struct, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, map, mapError, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const name = "write";
const Input = Struct({
  path: String.annotate({
    description: "Path to the file to write to"
  }),
  content: String.annotate({ description: "Content to write to the file" })
});
const Output = String;
const Plugin = {
  id: "opencode.tool.write",
  effect: fn("WriteTool.Plugin")(function* (ctx) {
    const fileWrite = yield* Service;
    const flags = yield* Service$1;
    yield* ctx.tool.transform(
      (editor) => editor.add({
        name,
        options: flags.current().full_codemode.enabled ? {
          codemode: {
            pinned: true,
            description: "Create a new file or overwrite an existing file on the local filesystem, creating missing parent directories automatically. Prefer `edit` for partial changes to existing files."
          },
          permission: "edit"
        } : { codemode: false, permission: "edit" },
        description: "Writes a file to the local filesystem, overwriting if one exists.\n\nMissing parent directories are created automatically.\n\nUse this tool to create new files or overwrite existing files. For partial changes, use the edit tool instead.",
        input: Input,
        output: Output,
        execute: (input, context) => fileWrite.write(input, context).pipe(
          map((written) => ({
            output: `${written.existed ? "Wrote" : "Created"} file successfully: ${written.resource}`
          })),
          mapError((error) => new ToolFailure({ message: `Unable to write ${input.path}`, error }))
        )
      })
    ).pipe(orDie);
  })
};

export { Input, Output, Plugin, name };
