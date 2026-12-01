import * as PatchTool from "./patch.mjs";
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
import '../../../../schema/src/file-diff.mjs';
import { split, join } from '../../../../util/src/bom.mjs';
import { Service as Service$4 } from '../../flag.mjs';
import { toolFailure } from '../runtime.mjs';
import '../../../../util/src/process.mjs';
import { NotFound, WrongKind, Failed } from '../../environment/files.mjs';
import '../../environment/environment.mjs';
import { Service as Service$2 } from '../../formatter.mjs';
import { Service as Service$1, readText, readEditableText, syncTextBom } from '../../file-mutation.mjs';
import { Service, key, always } from '../../file-access.mjs';
import { parse, derive, joinBom } from '../../../../util/src/patch.mjs';
import { Service as Service$3, invocation } from '../../permission.mjs';
import DESCRIPTION from '../patch.txt.mjs';
import GRAMMAR from '../patch-grammar.txt.mjs';
import { fileDiff } from './file-diff.mjs';
import { Struct, String as String$1, Record, Never } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, fromResult, mapError, fnUntraced, try as try_, forEach, map, orElseSucceed, as, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSuccess } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

const name = "patch";
const Input = Struct({
  patchText: String$1.annotate({
    description: "The full patch text describing add, update, and delete operations"
  })
});
const Output = Record(String$1, Never);
const Plugin = {
  id: "opencode.tool.patch",
  effect: fn("PatchTool.Plugin")(function* (ctx) {
    const access = yield* Service;
    const fileMutation = yield* Service$1;
    const formatter = yield* Service$2;
    const permission = yield* Service$3;
    const flags = yield* Service$4;
    yield* ctx.tool.transform(
      (editor) => editor.add({
        name,
        options: flags.current().full_codemode.enabled ? {
          codemode: {
            pinned: true,
            description: "Apply multi-file edits inside `*** Begin Patch` ... `*** End Patch`. Start each operation with `*** Add File: <path>` (every content line prefixed with `+`), `*** Delete File: <path>`, or `*** Update File: <path>` (optional `*** Move to: <path>`, then `@@ [context]` hunks with space/`-`/`+` line prefixes)."
          },
          permission: "edit"
        } : { codemode: false, permission: "edit" },
        description: DESCRIPTION,
        input: Input,
        freeform: { type: "lark", grammar: GRAMMAR },
        output: Output,
        execute: (input, context) => {
          const completed = [];
          const parsed = parse(input.patchText);
          const lockTargets = isSuccess(parsed) ? parsed.success.flatMap((hunk) => [
            hunk.path,
            ...hunk.type === "update" && hunk.movePath ? [hunk.movePath] : []
          ]) : [];
          const fail = (operation, error) => {
            return new ToolFailure({
              message: `${operation}: ${errorMessage(error)}${completed.length ? `. Completed before failure: ${completed.join(", ")}` : ""}`
            });
          };
          return gen(function* () {
            if (!input.patchText) return yield* new ToolFailure({ message: "patchText is required" });
            const hunks = yield* fromResult(parsed).pipe(
              mapError((error) => new ToolFailure({ message: `patch verification failed: ${error.message}` }))
            );
            if (hunks.length === 0) {
              return yield* new ToolFailure({ message: "patch rejected: empty patch" });
            }
            const prepared = [];
            const updates = /* @__PURE__ */ new Map();
            const resolveTarget = fnUntraced(function* (value) {
              const target = yield* access.resolve({ path: value, kind: "file" });
              if (!target.externalDirectory) return target;
              yield* access.authorizeExternal([target], context, {
                filepath: target.absolute,
                parentDir: target.externalDirectory.directory
              });
              return target;
            });
            for (const hunk of hunks) {
              yield* gen(function* () {
                const target = yield* resolveTarget(hunk.path);
                const file = key(target);
                if (hunk.type === "add") {
                  prepared.push({
                    ...hunk,
                    target,
                    content: hunk.contents,
                    before: "",
                    after: split(hunk.contents).text
                  });
                  updates.set(file, { target, content: hunk.contents });
                  return;
                }
                if (hunk.type === "delete") {
                  const previous2 = updates.get(file)?.content;
                  if (previous2 === null) {
                    return yield* new ToolFailure({
                      message: `patch verification failed: Failed to delete ${target.resource}: file does not exist`
                    });
                  }
                  const before2 = previous2 !== void 0 ? split(previous2).text : (yield* readText(target.environment.files, target.absolute).pipe(
                    mapError(
                      (error) => new ToolFailure({
                        message: `patch verification failed: Failed to delete ${target.resource}: ${errorMessage(error)}`
                      })
                    )
                  )).text;
                  prepared.push({ ...hunk, target, before: before2, after: "" });
                  updates.set(file, { target, content: null });
                  return;
                }
                const previous = updates.get(file)?.content;
                if (previous === null) {
                  return yield* new ToolFailure({
                    message: `patch verification failed: Failed to read file to update ${target.absolute}: file does not exist`
                  });
                }
                const original = previous ?? (yield* gen(function* () {
                  const content = yield* readEditableText(
                    target.environment.files,
                    target.absolute
                  ).pipe(
                    mapError(
                      (error) => new ToolFailure({
                        message: `patch verification failed: Failed to read file to update ${target.absolute}: ${errorMessage(error)}`
                      })
                    )
                  );
                  return join(content.text, content.bom);
                }));
                const before = split(original).text;
                const update = yield* try_({
                  try: () => derive(hunk.path, hunk.chunks, original),
                  catch: (error) => new ToolFailure({ message: `patch verification failed: ${errorMessage(error)}` })
                });
                const move = hunk.movePath ? yield* resolveTarget(hunk.movePath) : void 0;
                const moveTarget = move && key(move) !== file ? move : void 0;
                const next = joinBom(update.content, update.bom);
                prepared.push({
                  ...hunk,
                  target,
                  content: next,
                  before,
                  after: update.content,
                  moveTarget
                });
                if (moveTarget) {
                  updates.set(file, { target, content: null });
                  updates.set(key(moveTarget), { target: moveTarget, content: next });
                } else {
                  updates.set(file, { target, content: next });
                }
              }).pipe(mapError(toolFailure(`Unable to prepare patch at ${hunk.path}`)));
            }
            const patchFiles = prepared.map((change) => patchFile(change));
            const targets = prepared.flatMap((change) => [
              change.target,
              ...change.type === "update" && change.moveTarget ? [change.moveTarget] : []
            ]);
            yield* permission.assert({
              action: "edit",
              resources: [...new Set(targets.map((target) => target.resource))],
              save: [...new Set(targets.map(always))],
              metadata: {
                filepath: targets.map((target) => target.resource).join(", "),
                diff: patchFiles.map((file) => `${file.patch}
`).join(""),
                files: patchFiles
              },
              ...invocation(context)
            });
            yield* forEach(
              prepared,
              (change) => gen(function* () {
                const moveTarget = change.type === "update" ? change.moveTarget : void 0;
                const target = moveTarget ?? change.target;
                const recased = moveTarget !== void 0 && moveTarget.environment.id === change.target.environment.id && moveTarget.absolute.toLowerCase() === change.target.absolute.toLowerCase() && (yield* change.target.environment.files.stat(change.target.absolute).pipe(
                  map((info) => info.type === "file"),
                  orElseSucceed(() => false)
                )) && (yield* moveTarget.environment.files.stat(moveTarget.absolute).pipe(
                  as(true),
                  orElseSucceed(() => false)
                ));
                if (change.type === "delete")
                  yield* change.target.environment.files.remove(change.target.absolute).pipe(mapError((error) => fail(`Failed to delete ${change.target.resource}`, error)));
                if (change.type !== "delete") {
                  const written = recased ? change.target : target;
                  yield* written.environment.files.write(written.absolute, new TextEncoder().encode(change.content)).pipe(mapError((error) => fail(`Failed to write ${target.resource}`, error)));
                }
                if (moveTarget && recased)
                  yield* change.target.environment.files.move(change.target.absolute, moveTarget.absolute).pipe(mapError((error) => fail(`Failed to rename ${change.target.resource}`, error)));
                if (moveTarget && !recased)
                  yield* change.target.environment.files.remove(change.target.absolute).pipe(
                    mapError(
                      (error) => fail(`Wrote ${moveTarget.resource} but failed to remove ${change.target.resource}`, error)
                    )
                  );
                completed.push(target.resource);
              }),
              { discard: true }
            );
            const formatted = /* @__PURE__ */ new Map();
            yield* forEach(
              [...updates.values()].flatMap((update) => update.content === null ? [] : [update.target]),
              (target) => gen(function* () {
                const current = yield* readText(target.environment.files, target.absolute).pipe(
                  mapError((error) => fail(`Failed to read ${target.absolute}`, error))
                );
                formatted.set(
                  key(target),
                  (yield* formatter.file(target)) ? yield* syncTextBom(target.environment.files, target.absolute, current.bom).pipe(
                    mapError((error) => fail(`Failed to sync ${target.absolute}`, error))
                  ) : current.text
                );
              }),
              { discard: true }
            );
            const files = prepared.map((change) => {
              if (change.type === "delete") return patchFile(change);
              const target = change.type === "update" && change.moveTarget ? change.moveTarget : change.target;
              return patchFile(change, formatted.get(key(target)));
            });
            return {
              // The multi-file patch contract intentionally leaves structured output empty.
              output: {},
              content: [
                "Success. Updated the following files:",
                ...files.map(
                  (file) => `${file.status === "added" ? "A" : file.status === "deleted" ? "D" : "M"} ${file.file}`
                )
              ].join("\n"),
              metadata: { files }
            };
          }).pipe(fileMutation.withLock(lockTargets), mapError(toolFailure("Unable to apply patch")));
        }
      })
    ).pipe(orDie);
  })
};
function errorMessage(error) {
  if (error instanceof NotFound) return "file does not exist";
  if (error instanceof WrongKind)
    return error.actual === "directory" ? "path is a directory" : `path is ${error.actual}`;
  if (error instanceof Failed) return errorMessage(error.cause);
  return error instanceof Error ? error.message : String(error);
}
function patchFile(change, after = change.after) {
  const target = (change.type === "update" ? change.moveTarget : void 0)?.resource ?? change.target.resource;
  const diff = fileDiff(
    change.target.absolute,
    change.before,
    after,
    change.type === "add" ? "added" : change.type === "delete" ? "deleted" : "modified"
  );
  return {
    ...diff,
    file: target,
    patch: trimDiff(diff.patch)
  };
}
function trimDiff(diff) {
  const lines = diff.split("\n");
  const content = lines.filter(
    (line) => (line.startsWith("+") || line.startsWith("-") || line.startsWith(" ")) && !line.startsWith("---") && !line.startsWith("+++")
  );
  if (content.length === 0) return diff;
  const indent = content.reduce((result, line) => {
    const value = line.slice(1);
    if (value.trim().length === 0) return result;
    return Math.min(result, value.match(/^(\s*)/)?.[1].length ?? result);
  }, Infinity);
  if (indent === Infinity || indent === 0) return diff;
  return lines.map((line) => {
    if ((line.startsWith("+") || line.startsWith("-") || line.startsWith(" ")) && !line.startsWith("---") && !line.startsWith("+++")) {
      return line[0] + line.slice(1 + indent);
    }
    return line;
  }).join("\n");
}

export { Input, Output, Plugin, name };
