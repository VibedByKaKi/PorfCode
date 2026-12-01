import * as GlobTool from "./glob.mjs";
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
import path__default from 'path';
import { toolFailure } from '../runtime.mjs';
import { available, pathType, bounded } from '../search.mjs';
import { GlobInput, DEFAULT_SEARCH_LIMIT } from '../../filesystem.mjs';
import { Service as Service$1 } from '../../location.mjs';
import { Service as Service$2 } from '../../file-access.mjs';
import { Service, InvalidGlobError } from '../../ripgrep.mjs';
import { RelativePath } from '../../../../schema/src/schema.mjs';
import { Service as Service$3, invocation } from '../../permission.mjs';
import { Struct, optionalKey, Array as ArraySchema } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Entry } from '../../../../schema/src/filesystem.mjs';
import { fn, gen, fail, map, mapError, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const name = "glob";
const Input = Struct({
  pattern: GlobInput.fields.pattern.annotate({ description: "Glob pattern to match files against" }),
  path: optionalKey(RelativePath).annotate({
    description: "Directory to search. Defaults to the current working directory."
  }),
  hidden: GlobInput.fields.hidden.annotate({
    description: "Include hidden files and directories (default: false)."
  }),
  limit: GlobInput.fields.limit.annotate({
    description: `Maximum number of matching files to return (default: ${DEFAULT_SEARCH_LIMIT})`
  })
});
const Output = ArraySchema(Entry);
const toModelContent = (entries, truncated = false) => {
  const lines = entries.length === 0 ? ["No files found"] : entries.map((item) => item.path);
  if (truncated)
    lines.push(
      "",
      `(Results are truncated: showing first ${entries.length} results. Consider using a more specific path or pattern.)`
    );
  return lines.join("\n");
};
const Plugin = {
  id: "opencode.tool.glob",
  effect: fn("GlobTool.Plugin")(function* (ctx) {
    const ripgrep = yield* Service;
    const location$1 = yield* Service$1;
    const access = yield* Service$2;
    const permission = yield* Service$3;
    yield* ctx.tool.transform(
      (editor) => editor.add({
        name,
        options: { codemode: false },
        description: 'Search file paths using a glob pattern (examples: "**/*.ts", "src/**/*.tsx").',
        input: Input,
        output: Output,
        execute: (input, context) => gen(function* () {
          const searchPath = input.path === "undefined" || input.path === "null" ? void 0 : input.path;
          const target = yield* access.resolve({ path: searchPath ?? ".", kind: "directory" });
          yield* available(target.environment);
          yield* access.authorizeExternal([target], context);
          yield* permission.assert({
            action: name,
            resources: [input.pattern],
            save: ["*"],
            metadata: {
              root: searchPath ?? ".",
              path: searchPath,
              hidden: input.hidden,
              limit: input.limit
            },
            ...invocation(context)
          });
          const type = yield* pathType(target.environment.files, target.absolute, searchPath ?? ".");
          if (type !== "directory")
            return yield* fail(
              new ToolFailure({ message: `Search path is not a directory: ${searchPath ?? "."}` })
            );
          const root = target.absolute;
          const result = yield* bounded(
            input.limit ?? DEFAULT_SEARCH_LIMIT,
            (limit) => ripgrep.glob({
              environment: target.environment,
              cwd: root,
              pattern: input.pattern,
              hidden: input.hidden,
              limit
            })
          );
          return {
            entries: result.items.map(
              (entry) => Entry.make({
                ...entry,
                path: RelativePath.make(path__default.relative(location$1.directory, path__default.resolve(root, entry.path)))
              })
            ),
            truncated: result.truncated
          };
        }).pipe(
          map((result) => ({
            output: result.entries,
            content: toModelContent(
              result.entries.map((entry) => ({ ...entry, path: path__default.resolve(location$1.directory, entry.path) })),
              result.truncated
            ),
            metadata: { count: result.entries.length, truncated: result.truncated }
          })),
          mapError(
            (error) => error instanceof InvalidGlobError ? new ToolFailure({ message: `Invalid glob in pattern ${error.message}` }) : toolFailure(`Unable to find files matching ${input.pattern}`)(error)
          )
        )
      })
    ).pipe(orDie);
  })
};

export { Input, Output, Plugin, name, toModelContent };
