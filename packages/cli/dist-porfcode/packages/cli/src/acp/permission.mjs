import * as ACPPermission from "./permission.mjs";
import { Info } from '../../../schema/src/file-diff.mjs';
import { derive } from '../../../util/src/patch.mjs';
import { applyPatch } from '../../../../node_modules/.bun/diff@8.0.4/node_modules/diff/libesm/patch/apply.mjs';
import { parsePatch } from '../../../../node_modules/.bun/diff@8.0.4/node_modules/diff/libesm/patch/parse.mjs';
import { reversePatch } from '../../../../node_modules/.bun/diff@8.0.4/node_modules/diff/libesm/patch/reverse.mjs';
import { structuredPatch } from '../../../../node_modules/.bun/diff@8.0.4/node_modules/diff/libesm/patch/create.mjs';
import { prefixTitle, toolCallID, meta } from './child.mjs';
import { classify } from './client.mjs';
import { pendingToolCall, canonicalName, patchHunks, absolutePath, filePath, stringValue, toLocations } from './tool.mjs';
import { fnUntraced, orElseSucceed, forEach, gen, tryPromise, try as try_, map, catchTag, void as void_, catch as catch_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const options = [
  { optionId: "once", kind: "allow_once", name: "Allow once" },
  { optionId: "always", kind: "allow_always", name: "Always allow" },
  { optionId: "reject", kind: "reject_once", name: "Reject" }
];
const decodeFiles = decodeUnknownOption(ArraySchema(Info));
const ask = fnUntraced(function* (input) {
  const toolName = input.tool?.name ?? input.event.data.action;
  const toolInput = input.tool?.input ?? input.event.data.metadata ?? {};
  const previews = yield* permissionPreviews(toolName, toolInput, input.event.data.metadata, input.cwd).pipe(
    orElseSucceed(() => [])
  );
  const title = permissionTitle(toolName, toolInput, previews);
  const toolCall = pendingToolCall({
    toolCallId: toolCallID(input.child, input.tool?.id ?? input.event.data.id),
    toolName,
    state: { input: toolInput, title: title ? prefixTitle(input.child, title) : input.child?.title },
    cwd: input.cwd
  });
  const result = yield* input.connection.requestPermission({
    sessionId: input.clientSessionID,
    toolCall: {
      ...toolCall,
      name: input.tool?.name,
      rawInput: input.tool ? toolCall.rawInput : void 0,
      locations: permissionLocations(toolName, toolInput, input.event.data, input.cwd),
      ...previews.length > 0 ? { content: previews } : {},
      ...input.child ? { _meta: meta(input.child) } : {}
    },
    options
  });
  const selected = result.outcome.outcome === "selected" ? result.outcome.optionId : void 0;
  return selected === "once" || selected === "always" ? selected : "reject";
});
function respond(input, decision) {
  return input.client.permission.reply({ sessionID: input.sessionID, requestID: input.event.data.id, decision }).pipe(
    catchTag("PermissionNotFoundError", () => void_),
    catch_(classify)
  );
}
const withCompletedDiffs = fnUntraced(function* (update, source, cwd) {
  if (!source || update.sessionUpdate !== "tool_call_update") return update;
  if (canonicalName(source.toolName) === "execute") return update;
  const hunks = canonicalName(source.toolName) === "patch" ? patchHunks(source.input) : [];
  const diffs = yield* forEach(
    getOrElse(decodeFiles(source.metadata?.files), () => []),
    (file) => gen(function* () {
      const path = absolutePath(file.file, cwd);
      const newText = file.status === "deleted" ? "" : yield* tryPromise(() => Bun.file(path).text());
      if (file.status === "added") return [diff(path, null, newText)];
      const recorded = (yield* try_(() => parsePatch(file.patch)))[0];
      if (!recorded) return [];
      const oldText = yield* try_(() => applyPatch(newText, reversePatch(recorded)));
      if (oldText !== false) return [diff(path, oldText, newText)];
      const hunk = hunks.find(
        (item) => item.type === "update" && absolutePath(item.movePath ?? item.path, cwd) === path
      );
      if (hunk?.type !== "update" || hunk.chunks.some((chunk) => !chunk.oldLines.length || !chunk.newLines.length))
        return [];
      const chunks = hunk.chunks.map((chunk) => ({ ...chunk, oldLines: chunk.newLines, newLines: chunk.oldLines }));
      const rebuilt = (yield* try_(() => derive(hunk.path, chunks, newText))).content;
      return ranges(yield* try_(() => structuredPatch(path, path, rebuilt, newText))) === ranges(recorded) ? [diff(path, rebuilt, newText)] : [];
    }).pipe(orElseSucceed(() => [])),
    { concurrency: "unbounded" }
  ).pipe(map((items) => items.flat()));
  return diffs.length === 0 ? update : { ...update, content: [...update.content ?? [], ...diffs] };
});
function ranges(patch) {
  return patch.hunks.map((hunk) => `${hunk.oldStart},${hunk.oldLines},${hunk.newStart},${hunk.newLines}`).join(" ");
}
const permissionPreviews = fnUntraced(function* (toolName, input, metadata, cwd) {
  if (canonicalName(toolName) === "patch") return yield* patchPreviews(input, cwd);
  const files = getOrElse(decodeFiles(metadata?.files), () => []);
  const previews = yield* forEach(
    files,
    (file) => gen(function* () {
      const path = absolutePath(file.file, cwd);
      const oldText = file.status === "added" ? null : yield* tryPromise(() => Bun.file(path).text());
      const newText = yield* try_(() => applyPatch(oldText ?? "", file.patch));
      return newText === false ? [] : [diff(path, oldText, newText)];
    }),
    { concurrency: "unbounded" }
  );
  return previews.flat();
});
function patchPreviews(input, cwd) {
  return forEach(
    patchHunks(input),
    (hunk) => gen(function* () {
      const path = absolutePath(hunk.path, cwd);
      if (hunk.type === "add") return diff(path, null, hunk.contents);
      const oldText = yield* tryPromise(() => Bun.file(path).text());
      if (hunk.type === "delete") return diff(path, oldText, "");
      const derived = yield* try_(() => derive(hunk.path, hunk.chunks, oldText));
      return diff(hunk.movePath ? absolutePath(hunk.movePath, cwd) : path, oldText, derived.content);
    }),
    { concurrency: "unbounded" }
  );
}
function diff(path, oldText, newText) {
  return { type: "diff", path, oldText, newText };
}
function permissionTitle(toolName, input, previews) {
  if (previews.length > 1) return `${previews.length} files`;
  switch (canonicalName(toolName)) {
    case "external_directory":
      return stringValue(input.description) ?? stringValue(input.command) ?? stringValue(input.parentDir);
    case "webfetch":
      return stringValue(input.url);
    case "websearch":
      return stringValue(input.query);
    case "grep":
    case "glob":
      return stringValue(input.pattern);
    case "read":
    case "edit":
    case "write":
    case "patch":
      return filePath(input) ?? previews[0]?.path;
    default:
      return void 0;
  }
}
function permissionLocations(toolName, input, ask2, cwd) {
  const locations = toLocations(toolName, input, cwd);
  if (locations.length > 0 || !PathActions.has(ask2.action)) return locations;
  const paths = ask2.resources.flatMap((resource) => {
    const path = resource.endsWith("/*") ? resource.slice(0, -2) : resource;
    return path && !/[*?]/.test(path) ? [absolutePath(path, cwd)] : [];
  });
  return Array.from(new Set(paths), (path) => ({ path }));
}
const PathActions = /* @__PURE__ */ new Set(["read", "edit", "external_directory"]);

export { ask, respond, withCompletedDiffs };
