import * as CodeModeDiffs from "./diffs.mjs";
import { fileDiff } from '../tool/plugin/file-diff.mjs';
import { void as void_, tap, flatMap, serviceOption } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { match, toArray, getOrUndefined, isNone } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, Struct, Array as ArraySchema, Unknown, String, optional, Number as Number$1, Literals } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const MAX_PATCH_BYTES = 2e5;
const MAX_FILES = 50;
class Service extends Service$1()("@opencode/CodeModeDiffs") {
}
const make = (changed = void_) => {
  const entries = [];
  let budget = MAX_PATCH_BYTES;
  return {
    record: (change) => {
      if (entries.length >= MAX_FILES) return;
      const { patch, ...counts } = change;
      const size = patch === void 0 ? 0 : Buffer.byteLength(patch);
      if (patch === void 0 || size > budget) return void entries.push(counts);
      budget -= size;
      entries.push(change);
    },
    files: () => entries.slice(),
    /** Reports the changes recorded so far, as the program runs. */
    changed
  };
};
const record = (change) => flatMap(serviceOption(Service), (found) => {
  if (isNone(found)) return void_;
  found.value.record(change);
  return found.value.changed;
});
const written = (target, status, preview) => status === "modified" && preview && preview.additions === 0 && preview.deletions === 0 ? void_ : record(
  preview ? {
    file: target.resource,
    status,
    additions: preview.additions,
    deletions: preview.deletions,
    patch: preview.patch
  } : { file: target.resource, status }
);
const appended = (target, status, text) => record(
  text === void 0 ? { file: target.resource, status } : { file: target.resource, status, additions: lines(text), deletions: 0 }
);
const lines = (text) => {
  if (text === "") return 0;
  let count = 1;
  for (let index = text.indexOf("\n"); index !== -1; index = text.indexOf("\n", index + 1)) count++;
  return count - Number(text.endsWith("\n"));
};
const ChangedFile = Struct({
  file: String,
  status: optional(Literals(["added", "deleted", "modified"])),
  additions: optional(Number$1),
  deletions: optional(Number$1),
  patch: optional(String)
});
const decodeFiles = decodeUnknownOption(Struct({ files: ArraySchema(Unknown) }));
const decodeFile = decodeUnknownOption(ChangedFile);
const decodeWrite = decodeUnknownOption(Struct({ path: String, content: String }));
const changes = (tool, input, result) => {
  if (tool === "edit" || tool === "patch")
    return match(decodeFiles(result.metadata), {
      onNone: () => [],
      onSome: ({ files }) => files.flatMap(
        (value) => toArray(decodeFile(value)).map(({ status = "modified", ...file2 }) => ({ ...file2, status }))
      )
    });
  if (tool !== "write") return [];
  const args = getOrUndefined(decodeWrite(input));
  const match$1 = typeof result.output === "string" ? /^(Created|Wrote) file successfully: (.+)$/.exec(result.output) : null;
  if (!args || !match$1) return [];
  const file = match$1[2];
  if (match$1[1] === "Wrote") return [{ file, status: "modified" }];
  const diff = fileDiff(file, "", args.content, "added");
  return [{ file, status: "added", additions: diff.additions, deletions: 0, patch: diff.patch }];
};
const around = (collector, tool, input, effect) => tap(effect, (result) => {
  const found = changes(tool, input, result);
  found.forEach(collector.record);
  return found.length > 0 ? collector.changed : void_;
});

export { MAX_FILES, MAX_PATCH_BYTES, Service, appended, around, changes, make, record, written };
