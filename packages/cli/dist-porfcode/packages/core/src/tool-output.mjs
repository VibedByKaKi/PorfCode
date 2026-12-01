import * as ToolOutput from "./tool-output.mjs";
import path__default from 'path';
import { makeLocationNode, makeGlobalNode } from '../../util/src/effect/app-node.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { node as node$1, Service as Service$1 } from '../../util/src/global.mjs';
import { create as create$1 } from '../../schema/src/identifier.mjs';
import { cleanup as cleanup$1 } from './file-retention.mjs';
import { create } from './state.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, andThen, tap, sync, as, catch as catch_, logWarning, orDie, asVoid, flatMap, void as void_, sleep, forever, forkScoped, fn, map, orElseSucceed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$2 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { sliding, clear, take, offerUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Queue.mjs';
import { hours, days } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const MAX_LINES = 2e3;
const MAX_BYTES = 50 * 1024;
const RETENTION = days(7);
const DIRECTORY = "tool-output";
const fileName = (timestamp) => "tool_" + create$1(false, timestamp);
class Service extends Service$2()("@opencode/ToolOutput") {
}
class Cleanup extends Service$2()("@opencode/ToolOutputCleanup") {
}
const listToolOutputs = (fs, directory) => fs.readDirectory(directory).pipe(
  map((entries) => entries.filter((entry) => /^tool_[0-9a-f]{12}/.test(entry))),
  orElseSucceed(() => [])
);
const cleanup = fn("ToolOutput.cleanup")(function* (fs, directory) {
  const entries = yield* listToolOutputs(fs, directory);
  if (entries.length === 0) return 0;
  yield* cleanup$1(
    fs,
    entries.map((entry) => path__default.join(directory, entry)),
    RETENTION
  );
  return (yield* listToolOutputs(fs, directory)).length;
});
const describe = (error) => {
  const cause = error._tag === "PlatformError" ? error.reason.cause : error.cause;
  return cause instanceof Error ? cause.message.split("\n")[0] : error.message;
};
const layer = effect(
  Service,
  gen(function* () {
    const fs = yield* FSUtil.Service;
    const global$1 = yield* Service$1;
    const sweeper = yield* Cleanup;
    const directory = path__default.join(global$1.data, DIRECTORY);
    const state = create({
      name: "tool-output",
      initial: () => ({ maxLines: MAX_LINES, maxBytes: MAX_BYTES }),
      editor: (editor) => ({
        configure: (limits) => {
          if (limits.maxLines !== void 0) editor.maxLines = limits.maxLines;
          if (limits.maxBytes !== void 0) editor.maxBytes = limits.maxBytes;
        }
      })
    });
    const truncate = fnUntraced(function* (result) {
      if (result.metadata?.truncated !== void 0) return result;
      const content = result.content;
      const text = content.reduce(
        (joined, item) => item.type !== "text" ? joined : joined === "" || joined.endsWith("\n") ? joined + item.text : `${joined}
${item.text}`,
        ""
      );
      const limits = state.get();
      const totalLines = countLines(text);
      if (totalLines <= limits.maxLines && Buffer.byteLength(text, "utf-8") <= limits.maxBytes)
        return { ...result, metadata: { ...result.metadata, truncated: false } };
      const end = Math.min(afterLines(text, limits.maxLines), byteBoundary(text, limits.maxBytes));
      const shown = text.slice(0, text.endsWith("\r\n", end) ? end - 2 : text.endsWith("\n", end) ? end - 1 : end);
      const file = path__default.join(directory, fileName());
      const failure = yield* fs.ensureDir(directory).pipe(
        andThen(fs.writeFileString(file, text)),
        tap(() => sync(sweeper.wake)),
        as(void 0),
        catch_(
          (error) => logWarning("failed to save full tool output", { file, cause: error }).pipe(as(describe(error)))
        )
      );
      const shownLines = countLines(text.slice(0, end));
      const lastLineCut = shownLines > 0 && shown.length < text.length && !text.startsWith("\n", shown.length) && !text.startsWith("\r\n", shown.length);
      const range = shownLines === 0 ? "0 lines" : `lines 1-${shownLines}`;
      const marker = `[showing ${range} of ${totalLines}${lastLineCut ? " (last line cut)" : ""}; ${failure === void 0 ? `full output saved to ${file}` : `full output could not be saved: ${failure}`}]`;
      const bounded = [];
      let remaining = shown.length;
      let separator = false;
      let marked = false;
      for (const item of content) {
        if (item.type === "file") {
          bounded.push(item);
          continue;
        }
        if (separator && remaining > 0) remaining--;
        separator = item.text !== "" && !item.text.endsWith("\n");
        if (!marked && remaining >= item.text.length) {
          bounded.push(item);
          remaining -= item.text.length;
          continue;
        }
        if (remaining > 0) bounded.push({ ...item, text: item.text.slice(0, remaining) });
        if (!marked) bounded.push({ type: "text", text: marker });
        remaining = 0;
        marked = true;
      }
      if (!marked) bounded.push({ type: "text", text: marker });
      return {
        ...result,
        content: bounded,
        metadata: { ...result.metadata, truncated: true, ...failure === void 0 && { outputPath: file } }
      };
    });
    const save = fnUntraced(function* (bytes, extension) {
      const file = path__default.join(directory, fileName() + extension);
      yield* fs.writeWithDirs(file, bytes).pipe(orDie);
      sweeper.wake();
      return file;
    });
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      truncate,
      save,
      cleanup: () => cleanup(fs, directory).pipe(asVoid)
    });
  })
);
const cleanupLayer = effect(
  Cleanup,
  gen(function* () {
    const fs = yield* FSUtil.Service;
    const global$1 = yield* Service$1;
    const directory = path__default.join(global$1.data, DIRECTORY);
    const wake = yield* sliding(1);
    const sweep = gen(function* () {
      yield* clear(wake);
      return yield* cleanup(fs, directory);
    });
    yield* sweep.pipe(
      flatMap((remaining) => remaining === 0 ? take(wake) : void_),
      andThen(sleep(hours(1))),
      forever,
      forkScoped
    );
    return Cleanup.of({ wake: () => offerUnsafe(wake, void 0) });
  })
);
const cleanupNode = makeGlobalNode({
  service: Cleanup,
  layer: cleanupLayer,
  deps: [FSUtil.node, node$1]
});
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [FSUtil.node, node$1, cleanupNode]
});
function countLines(text) {
  if (text === "") return 0;
  let count = 1;
  for (let index = text.indexOf("\n"); index !== -1 && index < text.length - 1; index = text.indexOf("\n", index + 1))
    count++;
  return count;
}
function afterLines(text, count) {
  let index = 0;
  for (let line = 0; line < count; line++) {
    const next = text.indexOf("\n", index);
    if (next === -1) return text.length;
    index = next + 1;
  }
  return index;
}
const encoder = new TextEncoder();
const graphemes = new Intl.Segmenter(void 0, { granularity: "grapheme" });
function byteBoundary(text, budget) {
  const index = encoder.encodeInto(text, new Uint8Array(Math.max(0, budget))).read;
  if (index === text.length || index === 0) return index;
  const before = text.charCodeAt(index - 1);
  const after = text.charCodeAt(index);
  if (before < 128 && after < 128) return before === 13 && after === 10 ? index - 1 : index;
  const start = text.lastIndexOf("\n", index - 1) + 1;
  return start + (graphemes.segment(text.slice(start, index + 2)).containing(index - start)?.index ?? index - start);
}

export { DIRECTORY, MAX_BYTES, MAX_LINES, RETENTION, Service, fileName, node };
