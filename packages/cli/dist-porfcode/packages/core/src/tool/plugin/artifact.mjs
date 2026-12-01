import * as ArtifactTools from "./artifact.mjs";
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
import { optional } from '../../../../schema/src/schema.mjs';
import { Service } from '../../artifact.mjs';
import { Service as Service$1 } from '../../flag.mjs';
import { Struct, String, Record, Boolean } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { ID, Event, Info, ProviderID, Content } from '../../../../schema/src/artifact.mjs';
import { fn, gen, forkScoped, map, mapError, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { runForEach } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const CreateToolInput = Struct({
  title: String.annotate({ description: "Human-readable artifact title." }),
  files: Record(String, String).annotate({
    description: "UTF-8 file map keyed by relative path (for example index.html and assets/app.js)."
  }),
  entry: String.pipe(optional).annotate({
    description: "Entry file path relative to the artifact root. Defaults to index.html, index.md, or the sole file."
  }),
  provider: String.pipe(optional).annotate({
    description: "Artifact provider ID to override the default provider for this request."
  })
});
const ReadToolInput = Struct({
  id: ID.annotate({ description: "Artifact ID (art_...) to read." })
});
const UpdateToolInput = Struct({
  id: ID.annotate({ description: "Artifact ID (art_...) to update." }),
  title: String.pipe(optional).annotate({ description: "Updated title, or omit to keep the current title." }),
  files: Record(String, String).annotate({
    description: "Replacement UTF-8 file map keyed by relative path."
  }),
  entry: String.pipe(optional).annotate({ description: "Updated entry file path." })
});
const DeleteToolInput = Struct({
  id: ID.annotate({ description: "Artifact ID (art_...) to delete." })
});
const DeleteToolOutput = Struct({
  id: ID,
  deleted: Boolean
});
const Plugin = {
  id: "opencode.tool.artifact",
  effect: fn("ArtifactTools.Plugin")(function* (ctx) {
    const artifacts = yield* Service;
    const promptSnapshot = { text: yield* renderCreateDescription(artifacts) };
    const refreshTools = gen(function* () {
      promptSnapshot.text = yield* renderCreateDescription(artifacts);
      yield* ctx.tool.reload();
    });
    yield* ctx.event.subscribe({ types: [Event.Updated.type] }).pipe(
      runForEach(() => refreshTools),
      forkScoped({ startImmediately: true })
    );
    const flags = yield* Service$1;
    const enabled = () => flags.current().artifacts.enabled;
    const failure = (error) => new ToolFailure({ message: error.message, error });
    yield* ctx.tool.transform((editor) => {
      if (!enabled()) return;
      editor.add({
        name: "artifact_create",
        description: promptSnapshot.text,
        input: CreateToolInput,
        output: Info,
        options: { namespace: "opencode", codemode: true },
        execute: (input, context) => artifacts.create({
          title: input.title,
          files: input.files,
          entry: input.entry,
          provider: input.provider === void 0 ? void 0 : ProviderID.make(input.provider),
          sessionID: context.sessionID
        }).pipe(
          map((info) => ({
            output: info,
            content: `Published ${info.title} (${info.id} via ${info.provider}): ${info.url}`
          })),
          mapError(failure)
        )
      });
      editor.add({
        name: "artifact_read",
        description: "Read an artifact's metadata and file contents so you can inspect or update it.",
        input: ReadToolInput,
        output: Content,
        options: { namespace: "opencode", codemode: true },
        execute: (input) => artifacts.get(input.id).pipe(
          map((content) => ({
            output: content,
            content: `${content.info.title} (${content.info.id} · ${Object.keys(content.files).length} files)`
          })),
          mapError(failure)
        )
      });
      editor.add({
        name: "artifact_update",
        description: "Replace an existing artifact's files at the same ID and URL.",
        input: UpdateToolInput,
        output: Info,
        options: { namespace: "opencode", codemode: true },
        execute: (input, context) => artifacts.update(input.id, {
          title: input.title,
          files: input.files,
          entry: input.entry,
          sessionID: context.sessionID
        }).pipe(
          map((info) => ({
            output: info,
            content: `Updated ${info.title} (${info.id}): ${info.url}`
          })),
          mapError(failure)
        )
      });
      editor.add({
        name: "artifact_delete",
        description: "Delete an artifact and remove its stored copy.",
        input: DeleteToolInput,
        output: DeleteToolOutput,
        options: { namespace: "opencode", codemode: true },
        execute: (input) => artifacts.remove(input.id).pipe(
          map(() => ({
            output: { id: input.id, deleted: true },
            content: `Deleted ${input.id}`
          })),
          mapError(failure)
        )
      });
    }).pipe(orDie);
  })
};
function renderCreateDescription(artifacts) {
  return artifacts.prompts().pipe(
    map(({ defaultProvider, others }) => {
      const lines = [
        "Publish a new artifact to the default artifact provider or a named override.",
        `Default provider (${defaultProvider.id} [${defaultProvider.capabilities.join(", ")}]): ${defaultProvider.prompt}`
      ];
      if (others.length > 0) {
        lines.push(
          `Other active providers (pass provider to override): ${others.map((item) => `${item.id} [${item.capabilities.join(", ")}]`).join(", ")}.`
        );
      }
      return lines.join("\n");
    })
  );
}

export { CreateToolInput, DeleteToolInput, Plugin, ReadToolInput, UpdateToolInput };
