import * as GrepTool from "./grep.mjs";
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
import { Service as Service$4, latest } from '../../config.mjs';
import { GrepInput, DEFAULT_SEARCH_LIMIT } from '../../filesystem.mjs';
import { Service as Service$1 } from '../../location.mjs';
import { Service as Service$2 } from '../../file-access.mjs';
import { Service as Service$3, invocation } from '../../permission.mjs';
import { Service, InvalidGlobError, InvalidPatternError, MAX_LINE_CHARS, MAX_SUBMATCHES } from '../../ripgrep.mjs';
import { MAX_BYTES } from '../../tool-output.mjs';
import { RelativePath } from '../../../../schema/src/schema.mjs';
import { available, pathType, bounded } from '../search.mjs';
import { Struct, optionalKey, isMinLength, Array as ArraySchema } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Match, Entry } from '../../../../schema/src/filesystem.mjs';
import { fn, gen, map, mapError, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const name = "grep";
const Input = Struct({
  pattern: GrepInput.fields.pattern.check(isMinLength(1, { message: "Pattern must not be empty" })).annotate({
    description: "Regular expression or literal text to match in file contents."
  }),
  path: optionalKey(RelativePath).annotate({
    description: "File or directory to search. Defaults to the current working directory."
  }),
  include: GrepInput.fields.include.annotate({
    description: 'Glob pattern to filter files (for example, "*.js" or "*.{ts,tsx}")'
  }),
  literal: GrepInput.fields.literal.annotate({
    description: "Treat `pattern` as exact text instead of a regular expression (default: false)."
  }),
  caseSensitive: GrepInput.fields.caseSensitive.annotate({
    description: "Use case-sensitive matching (default: true)."
  }),
  limit: GrepInput.fields.limit.annotate({
    description: `Maximum number of matching lines to return (default: ${DEFAULT_SEARCH_LIMIT})`
  })
});
const Output = ArraySchema(Match);
const note = (match) => {
  const count = match.submatches.length;
  if (count < 2 || match.text.length <= MAX_LINE_CHARS) return "";
  return ` (${count < MAX_SUBMATCHES ? count : `${count}+`} matches, showing the first)`;
};
const notice = (shown) => `(Results are truncated: showing first ${shown} results. Consider using a more specific path or pattern.)`;
const render = (matches, truncated, maxBytes = MAX_BYTES) => {
  const lines = matches.length === 0 ? ["No matches found"] : [`Found ${matches.length} matches`];
  const budget = maxBytes - Buffer.byteLength(`

${notice(matches.length)}`);
  let bytes = Buffer.byteLength(lines[0]);
  let current = "";
  let shown = 0;
  for (const match of matches) {
    const next = current === match.entry.path ? [] : [...current ? [""] : [], `${match.entry.path}:`];
    next.push(`  Line ${match.line}${note(match)}: ${match.text}`);
    const size = next.reduce((total, line) => total + Buffer.byteLength(line) + 1, 0);
    if (bytes + size > budget) break;
    bytes += size;
    lines.push(...next);
    current = match.entry.path;
    shown++;
  }
  const cut = truncated || shown < matches.length;
  if (cut) lines.push("", notice(shown));
  return { content: lines.join("\n"), truncated: cut };
};
const Plugin = {
  id: "opencode.tool.grep",
  effect: fn("GrepTool.Plugin")(function* (ctx) {
    const ripgrep = yield* Service;
    const location$1 = yield* Service$1;
    const access = yield* Service$2;
    const permission = yield* Service$3;
    const config = yield* Service$4;
    yield* ctx.tool.transform(
      (editor) => editor.add({
        name,
        options: { codemode: false },
        description: "Search file contents using ripgrep's regular expression syntax or literal text matching. Use it to locate specific code, symbols, or text patterns, and narrow searches with `path` or `include`. Returns matching file paths, line numbers, and line previews.",
        input: Input,
        output: Output,
        execute: (input, context) => gen(function* () {
          const target = yield* access.resolve({ path: input.path ?? "." });
          yield* available(target.environment);
          yield* access.authorizeExternal([target], context);
          yield* permission.assert({
            action: name,
            resources: [input.pattern],
            save: ["*"],
            metadata: {
              root: ".",
              path: input.path,
              include: input.include,
              literal: input.literal,
              caseSensitive: input.caseSensitive,
              limit: input.limit
            },
            ...invocation(context)
          });
          const root = target.absolute;
          const type = yield* pathType(target.environment.files, root, input.path ?? ".");
          const cwd = type === "directory" ? root : path__default.dirname(root);
          const result = yield* bounded(
            input.limit ?? DEFAULT_SEARCH_LIMIT,
            (limit) => ripgrep.grep({
              environment: target.environment,
              cwd,
              pattern: input.pattern,
              file: type === "file" ? path__default.basename(root) : void 0,
              include: input.include,
              literal: input.literal,
              caseSensitive: input.caseSensitive,
              limit
            })
          );
          return {
            matches: result.items.map(
              (match) => Match.make({
                ...match,
                entry: Entry.make({
                  ...match.entry,
                  path: RelativePath.make(path__default.relative(location$1.directory, path__default.resolve(cwd, match.entry.path)))
                })
              })
            ),
            truncated: result.truncated,
            maxBytes: latest(yield* config.entries(), "tool_output")?.max_bytes
          };
        }).pipe(
          map((result) => {
            const rendered = render(
              result.matches.map((match) => ({
                ...match,
                entry: { ...match.entry, path: path__default.resolve(location$1.directory, match.entry.path) }
              })),
              result.truncated,
              result.maxBytes
            );
            return {
              output: result.matches,
              content: rendered.content,
              metadata: { matches: result.matches.length, truncated: rendered.truncated }
            };
          }),
          mapError((error) => {
            if (error instanceof ToolFailure) return error;
            if (error instanceof InvalidGlobError)
              return new ToolFailure({ message: `Invalid glob in include ${error.message}` });
            if (error instanceof InvalidPatternError)
              return new ToolFailure({ message: `Invalid regex pattern: ${error.message}` });
            return new ToolFailure({ message: `Unable to grep for ${input.pattern}`, error });
          })
        )
      })
    ).pipe(orDie);
  })
};

export { Input, Output, Plugin, name };
