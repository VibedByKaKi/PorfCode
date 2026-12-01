import * as EditTool from "./edit.mjs";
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
import { Service as Service$3 } from '../../flag.mjs';
import { toolFailure } from '../runtime.mjs';
import { Service, readEditableText, readText } from '../../file-mutation.mjs';
import { Service as Service$1 } from '../../file-write.mjs';
import { Service as Service$2, invocation } from '../../permission.mjs';
import { fileDiff } from './file-diff.mjs';
import { Struct, optionalKey, Boolean, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, catchTag, fail, mapError, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const name = "edit";
const Input = Struct({
  path: String.annotate({
    description: "File to edit"
  }),
  oldString: String.annotate({ description: "Exact text to find and replace" }),
  newString: String.annotate({ description: "Text to replace oldString with (must differ from oldString)" }),
  replaceAll: optionalKey(Boolean).annotate({
    description: "Whether to replace every occurrence of oldString. When false, oldString must match exactly once. Defaults to false."
  })
});
const Output = String;
const crlf = "\r\n";
const normalizeForMatch = (value) => value.replace(/[‘’‚‛]/g, "'").replace(/[“”„‟]/g, '"').replace(/[‐‑‒–—―−]/g, "-").replace(/[\u00A0\u2002-\u200A\u202F\u205F\u3000]/g, " ");
const findOccurrences = (content, search) => {
  const result = [];
  let offset = 0;
  while ((offset = content.indexOf(search, offset)) !== -1) {
    result.push({ start: offset, end: offset + search.length });
    offset += search.length;
  }
  return result;
};
const findLineOccurrences = (content, search) => {
  const trailingNewline = search.endsWith("\n");
  const expected = search.split("\n");
  if (trailingNewline) expected.pop();
  const lines = [...content.matchAll(/[^\n]*(?:\n|$)/g)].filter((match) => match[0] !== "").map((match) => {
    const newline = match[0].endsWith("\n");
    const text = newline ? match[0].slice(0, -1) : match[0];
    return {
      start: match.index,
      end: match.index + match[0].length,
      text,
      contentEnd: match.index + text.length - (text.endsWith("\r") ? 1 : 0),
      newline
    };
  });
  const candidates = lines.flatMap((line, index) => {
    const actual = lines.slice(index, index + expected.length);
    if (actual.length !== expected.length) return [];
    if (!actual.every(
      (item, lineIndex) => normalizeForMatch(item.text.trimEnd()) === normalizeForMatch(expected[lineIndex].trimEnd())
    ))
      return [];
    const last = actual.at(-1);
    if (trailingNewline && !last.newline) return [];
    return [{ start: line.start, end: trailingNewline ? last.end : last.contentEnd }];
  });
  return candidates.reduce((result, candidate) => {
    if (result.some((match) => match.end > candidate.start && match.start < candidate.end)) return result;
    result.push(candidate);
    return result;
  }, []);
};
const lineEnding = (text, fallback) => {
  const crlfCount = text.split(crlf).length - 1;
  const lfCount = text.split("\n").length - 1 - crlfCount;
  if (crlfCount === lfCount) return fallback;
  return crlfCount > lfCount ? crlf : "\n";
};
const withRegionEndings = (region, replacement, fallback) => {
  const before = region.split(/\r?\n/);
  const endings = [...region.matchAll(/\r?\n/g)].map((match) => match[0]);
  const after = replacement.split("\n");
  const key = (line) => normalizeForMatch(line.trimEnd());
  const source = alignLines(before.map(key), after.map(key));
  return after.map((line, index) => index === after.length - 1 ? line : line + (endings[source[index]] ?? fallback)).join("");
};
const alignLines = (before, after) => {
  const width = after.length + 1;
  const table = new Uint32Array((before.length + 1) * width);
  for (let i2 = before.length - 1; i2 >= 0; i2--)
    for (let j2 = after.length - 1; j2 >= 0; j2--)
      table[i2 * width + j2] = before[i2] === after[j2] ? table[(i2 + 1) * width + j2 + 1] + 1 : Math.max(table[(i2 + 1) * width + j2], table[i2 * width + j2 + 1]);
  const result = [];
  const gap = { before: [], after: [] };
  const flush = () => {
    gap.after.forEach((j2, k) => result[j2] = gap.before[k]);
    gap.before = [];
    gap.after = [];
  };
  let i = 0;
  let j = 0;
  while (i < before.length && j < after.length) {
    if (before[i] === after[j]) {
      flush();
      result[j++] = i++;
      continue;
    }
    if (table[(i + 1) * width + j] >= table[i * width + j + 1]) gap.before.push(i++);
    else gap.after.push(j++);
  }
  while (i < before.length) gap.before.push(i++);
  while (j < after.length) gap.after.push(j++);
  flush();
  return result;
};
const matchView = (source, oldString, newString) => {
  const view = source.replaceAll(crlf, "\n");
  const removed = [...source.matchAll(/\r\n/g)].map((match, index) => match.index - index);
  const fileEnding = lineEnding(source, "\n");
  const search = oldString.replaceAll(crlf, "\n");
  const replacement = newString.replaceAll(crlf, "\n");
  const exact = findOccurrences(view, search);
  const unicode = exact.length > 0 ? [] : findOccurrences(normalizeForMatch(view), normalizeForMatch(search));
  const trailing = exact.length > 0 || unicode.length > 0 ? [] : findLineOccurrences(view, search);
  return {
    matches: (exact.length > 0 ? exact : unicode.length > 0 ? unicode : trailing).map((match) => ({
      start: match.start + countBefore(removed, match.start),
      end: match.end + countBefore(removed, match.end)
    })),
    replace: (match) => {
      const region = source.slice(match.start, match.end);
      return withRegionEndings(region, replacement, lineEnding(region, fileEnding));
    }
  };
};
const hintLines = 12;
const hintLineLength = 200;
const missHint = (source, oldString, newString) => {
  const view = source.replaceAll(crlf, "\n");
  const replacement = newString.replaceAll(crlf, "\n");
  if (replacement.trim().length >= 20 && normalizeForMatch(view).includes(normalizeForMatch(replacement)))
    return "newString is already in the file, so this edit may already be applied.";
  const key = (line) => normalizeForMatch(line).replace(/\s+/g, " ").trim();
  const distinct = (line) => /[\p{L}\p{N}]/u.test(line);
  const lines = view.split("\n");
  const search = oldString.replaceAll(crlf, "\n").split("\n");
  const positions = /* @__PURE__ */ new Map();
  lines.forEach((line, index) => {
    const value = key(line);
    if (!distinct(value)) return;
    const found = positions.get(value);
    if (found) found.push(index);
    else positions.set(value, [index]);
  });
  const votes = /* @__PURE__ */ new Map();
  const wanted = search.filter((line, offset) => {
    const value = key(line);
    if (!distinct(value)) return false;
    for (const index of positions.get(value) ?? []) votes.set(index - offset, (votes.get(index - offset) ?? 0) + 1);
    return true;
  }).length;
  const [start, count] = [...votes].reduce((best, vote) => vote[1] > best[1] ? vote : best, [0, 0]);
  if (count === 0 || count * 2 < wanted) return;
  const matched = search.flatMap((line, offset) => {
    const value = key(line);
    const index = start + offset;
    return value !== "" && index >= 0 && index < lines.length && key(lines[index]) === value ? [index] : [];
  });
  const from = matched[0];
  const to = Math.min(matched.at(-1) + 1, from + hintLines);
  return [
    "The closest lines in the file:",
    ...lines.slice(from, to).map(
      (line, index) => `${from + index + 1}: ${line.length > hintLineLength ? `${line.slice(0, hintLineLength)}…` : line}`
    )
  ].join("\n");
};
const countBefore = (positions, offset) => {
  let low = 0;
  let high = positions.length;
  while (low < high) {
    const middle = low + high >> 1;
    if (positions[middle] < offset) low = middle + 1;
    else high = middle;
  }
  return low;
};
const Plugin = {
  id: "opencode.tool.edit",
  effect: fn("EditTool.Plugin")(function* (ctx) {
    const fileMutation = yield* Service;
    const fileWrite = yield* Service$1;
    const permission = yield* Service$2;
    const flags = yield* Service$3;
    yield* ctx.tool.transform(
      (editor) => editor.add({
        name,
        options: flags.current().full_codemode.enabled ? {
          codemode: {
            pinned: true,
            description: "Edit a file by replacing `oldString` with `newString` (must differ). Preserve exact indentation without line-number prefixes. Use `\\n` for line breaks; existing LF/CRLF endings are preserved unless `oldString` and `newString` differ only in `\\r`. `oldString` must match once unless `replaceAll` is true; add context to disambiguate."
          },
          permission: "edit"
        } : { codemode: false, permission: "edit" },
        description: "Edit the contents of a file by finding and replacing exact text. When editing text from Read output, preserve the exact indentation (tabs or spaces) and omit the line-number prefix, such as `1: `. Never include the prefix in oldString or newString. Write line breaks as \\n; the file's existing CRLF or LF line endings are matched and preserved. To change line endings themselves, make oldString and newString differ only in \\r; that edit applies to the exact bytes. If there is no exact match, the edit retries while ignoring typographic quote, dash, and space variants, then trailing whitespace on each line. The edit fails if oldString is not found. By default, oldString must identify a UNIQUE location. Multiple matches FAIL unless replaceAll is true. Add more surrounding context to disambiguate, or set replaceAll to true to replace every occurrence. Use replaceAll when the change should apply to every occurrence, such as renaming a variable.",
        input: Input,
        output: Output,
        execute: (input, context) => {
          return gen(function* () {
            if (input.oldString === input.newString) {
              return yield* new ToolFailure({
                message: "No changes to apply: oldString and newString are identical."
              });
            }
            if (input.oldString === "") {
              return yield* new ToolFailure({
                message: "oldString must not be empty. Use write to create or overwrite a file."
              });
            }
            const target = yield* fileWrite.target(input.path, context);
            const original = yield* readEditableText(target.environment.files, target.absolute).pipe(
              catchTag(
                "Environment.NotFound",
                () => fail(new ToolFailure({ message: `File not found: ${input.path}` }))
              ),
              catchTag(
                "FileMutation.InvalidUtf8Error",
                (error) => fail(new ToolFailure({ message: `Unable to edit ${input.path}: ${error.message}` }))
              ),
              catchTag(
                "Environment.WrongKind",
                (error) => error.actual === "directory" ? fail(new ToolFailure({ message: `Path is a directory, not a file: ${input.path}` })) : fail(new ToolFailure({ message: `Unable to edit ${input.path}`, error }))
              )
            );
            const source = original.text;
            const endingsOnly = input.oldString.replaceAll("\r", "") === input.newString.replaceAll("\r", "");
            const { matches, replace } = endingsOnly ? { matches: findOccurrences(source, input.oldString), replace: () => input.newString } : matchView(source, input.oldString, input.newString);
            const replacements = matches.length;
            const selected = input.replaceAll === true ? matches : matches.slice(0, 1);
            const replaced = [
              ...selected.flatMap((match, index) => [
                source.slice(selected[index - 1]?.end ?? 0, match.start),
                replace(match)
              ]),
              source.slice(selected.at(-1)?.end ?? 0)
            ].join("");
            const preview = replacements > 0 && (replacements === 1 || input.replaceAll === true) ? fileDiff(target.resource, source, replaced) : void 0;
            yield* fileWrite.authorize(target, context, preview);
            if (replacements === 0) {
              const readable = yield* permission.allows({
                action: "read",
                resources: [target.resource],
                save: ["*"],
                ...invocation(context)
              });
              const hint = readable ? missHint(source, input.oldString, input.newString) : void 0;
              return yield* new ToolFailure({
                message: `Could not find oldString in ${input.path}. It must match exactly, including whitespace and indentation.${hint ? `

${hint}` : ""}`
              });
            }
            if (replacements > 1 && input.replaceAll !== true) {
              return yield* new ToolFailure({
                message: `Found ${replacements} matches for oldString, but expected exactly one. Add more surrounding context to make oldString unique, or set replaceAll to true to replace every occurrence.`
              });
            }
            if (replaced === source) {
              return yield* new ToolFailure({
                message: endingsOnly ? `No changes to apply: ${input.path} already has those line endings.` : `No changes to apply: the edit leaves ${input.path} unchanged. Line endings follow the file; to change them, write \\r explicitly in oldString or newString.`
              });
            }
            const result = yield* fileWrite.commit(target, replaced);
            const formatted = result.formatted ?? (yield* readText(target.environment.files, target.absolute)).text;
            return {
              output: `Edited ${result.resource} (${replacements} replacement${replacements === 1 ? "" : "s"})`,
              metadata: { files: [fileDiff(result.resource, source, formatted)] }
            };
          }).pipe(fileMutation.withLock([input.path]), mapError(toolFailure(`Unable to edit ${input.path}`)));
        }
      })
    ).pipe(orDie);
  })
};

export { Input, Output, Plugin, name };
