import * as ReadToolFileSystem from "./read-filesystem.mjs";
import path__default from 'path';
import { pathToFileURL } from 'url';
import { head } from '../../../util/src/text-boundary.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import '../environment/environment.mjs';
import { detectMedia } from '../mime.mjs';
import { NonNegativeInt, PositiveInt } from '../../../schema/src/schema.mjs';
import { TaggedError, String, Number as Number$1, Literals, Struct, optionalKey, Int, Literal, Array as ArraySchema, Union } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, catchTag, gen, map, fail, fnUntraced } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const MAX_READ_LINES = 2e3;
const MAX_READ_BYTES = 50 * 1024;
const MAX_MEDIA_INGEST_BYTES = 20 * 1024 * 1024;
const FIRST_CHUNK = 256 * 1024;
const MAX_SCAN_CHUNK = 4 * 1024 * 1024;
const TAIL_LINES = 100;
const EXCERPT_CHARS = 2e3;
const EXCERPT_BYTES = 4 * (EXCERPT_CHARS + 1);
const MEDIA_MIMES = /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "application/pdf"]);
class BinaryFileError extends TaggedError()("ReadTool.BinaryFileError", {
  resource: String
}) {
  get message() {
    return `Cannot read binary file: ${this.resource}`;
  }
}
class MediaIngestLimitError extends TaggedError()(
  "ReadTool.MediaIngestLimitError",
  {
    resource: String,
    maximumBytes: Number$1
  }
) {
  get message() {
    return `Media exceeds ${this.maximumBytes} byte ingestion limit: ${this.resource}`;
  }
}
class PathKindError extends TaggedError()("ReadTool.PathKindError", {
  resource: String,
  expected: Literals(["a file", "a file or directory"])
}) {
  get message() {
    return `Path is not ${this.expected}: ${this.resource}`;
  }
}
class DirectoryOffsetError extends TaggedError()("ReadTool.DirectoryOffsetError", {
  resource: String
}) {
  get message() {
    return `A negative offset only works for files, and ${this.resource} is a directory`;
  }
}
const PageInput = Struct({
  offset: optionalKey(Int),
  limit: optionalKey(NonNegativeInt)
});
const TextContent = Struct({
  type: Literal("text"),
  offset: PositiveInt,
  next: optionalKey(PositiveInt).annotate({
    description: "The line to continue reading from. Absent when the content reaches the end of the file."
  }),
  content: String
}).annotate({ identifier: "ReadTool.TextContent" });
const DirectoryContent = Struct({
  type: Literal("directory"),
  next: optionalKey(PositiveInt).annotate({
    description: "The entry to continue reading from. Absent when the listing reaches the last entry."
  }),
  entries: ArraySchema(String)
}).annotate({ identifier: "ReadTool.DirectoryContent" });
const MediaContent = Struct({
  type: Literal("media"),
  mime: String,
  name: optionalKey(String),
  uri: String
}).annotate({ identifier: "ReadTool.MediaContent" });
const Output = Union([TextContent, DirectoryContent, MediaContent]);
const read = fn("ReadTool.read")(function* (files, input, resource, page = {}) {
  const virtual = resource.startsWith("skill://");
  const first = yield* files.read(input, { offset: 0, length: FIRST_CHUNK }).pipe(
    catchTag(
      "Environment.WrongKind",
      (error) => gen(function* () {
        if (error.actual !== "directory") return yield* new PathKindError({ resource, expected: "a file or directory" });
        if (page.offset !== void 0 && page.offset < 0) return yield* new DirectoryOffsetError({ resource });
        return yield* files.list(input).pipe(
          map((entries) => list(entries, page, virtual ? "/" : path__default.sep)),
          catchTag(
            "Environment.WrongKind",
            () => fail(new PathKindError({ resource, expected: "a file or directory" }))
          )
        );
      })
    )
  );
  if ("type" in first) return first;
  const media = detectMedia(first.bytes);
  if (media && MEDIA_MIMES.has(media)) {
    if (first.info.size > MAX_MEDIA_INGEST_BYTES)
      return yield* new MediaIngestLimitError({ resource, maximumBytes: MAX_MEDIA_INGEST_BYTES });
    const whole = yield* readFile(files, input, resource);
    return {
      type: "media",
      uri: virtual ? resource : pathToFileURL(input).href,
      mime: media,
      name: virtual ? path__default.posix.basename(input) : path__default.basename(input),
      bytes: whole.bytes
    };
  }
  const paged = first.info.size > MAX_READ_BYTES || page.offset !== void 0 || page.limit !== void 0;
  if (!paged) {
    if (first.bytes.includes(0)) return yield* new BinaryFileError({ resource });
    const content = new TextDecoder().decode(first.bytes);
    const lines = content.split("\n");
    const count = lines.at(-1) === "" ? lines.length - 1 : lines.length;
    if (count <= MAX_READ_LINES && Buffer.byteLength(content) <= MAX_READ_BYTES)
      return { type: "text", content, offset: 1, lineCount: count };
  }
  return yield* textPage(files, input, resource, first, page);
});
const readFile = (files, input, resource, range) => files.read(input, range).pipe(
  catchTag("Environment.WrongKind", () => fail(new PathKindError({ resource, expected: "a file" })))
);
const textPage = fnUntraced(function* (files, input, resource, first, page) {
  const requested = page.offset || 1;
  const limit = Math.min(page.limit || MAX_READ_LINES, MAX_READ_LINES);
  const checkpoints = [];
  const entries = [];
  let size = 0;
  let from = requested;
  let tail = false;
  let consumed = 0;
  let next;
  let firstNul = Infinity;
  let oversized;
  const decoder = new TextDecoder("utf-8", { ignoreBOM: true });
  const range = (offset, length) => readFile(files, input, resource, { offset, length });
  const reread = fnUntraced(function* (offset, length) {
    const { bytes } = yield* range(offset, length);
    if (bytes.length === length) return bytes;
    const result = new Uint8Array(length);
    result.set(bytes);
    let filled = bytes.length;
    while (filled < length) {
      const more = yield* range(offset + filled, length - filled);
      if (more.bytes.length === 0) break;
      result.set(more.bytes, filled);
      filled += more.bytes.length;
    }
    return result.subarray(0, filled);
  });
  const collect = fnUntraced(function* (point, chunk2) {
    let start2 = point.start;
    let local = Math.max(0, start2 - point.byte);
    for (let line = point.firstLine; line < from && local < chunk2.length; local++) {
      if (chunk2[local] !== 10) continue;
      line++;
      start2 = point.byte + local + 1;
    }
    for (let line = Math.max(point.firstLine, from); line <= point.lastLine; line++) {
      if (!tail && (entries.length >= limit || size >= MAX_READ_BYTES)) {
        next = line;
        return;
      }
      const lf = chunk2.indexOf(10, local);
      const end = point.byte + (lf < 0 ? chunk2.length : lf);
      const bytes = end - start2;
      const tooLarge = bytes > MAX_READ_BYTES;
      if (tooLarge && !tail && entries.length > 0) {
        next = line;
        return;
      }
      const length = tooLarge ? EXCERPT_BYTES : bytes;
      const data = start2 >= point.byte ? chunk2.subarray(start2 - point.byte, start2 - point.byte + length) : start2 + length <= first.bytes.length ? first.bytes.subarray(start2, start2 + length) : yield* reread(start2, length);
      let text = decoder.decode(data);
      if (text.startsWith("\uFEFF") && (start2 === 0 || !tail && line === from && first.bytes.length < first.info.size))
        text = text.slice(1);
      if (tooLarge) {
        oversized = { line, bytes, excerpt: head(text, EXCERPT_CHARS) };
        consumed = end + Number(lf >= 0);
        if (!tail) {
          if (consumed < first.info.size) next = line + 1;
          return;
        }
        entries.length = 0;
        size = 0;
        from = line + 1;
      } else {
        if (text.endsWith("\r")) text = text.slice(0, -1);
        const cost = Buffer.byteLength(text) + (entries.length > 0 ? 1 : 0);
        if (!tail && entries.length > 0 && size + cost > MAX_READ_BYTES) {
          next = line;
          return;
        }
        entries.push(text);
        size += cost;
        consumed = end + Number(lf >= 0);
      }
      local = lf + 1;
      start2 = end + 1;
    }
  });
  let byte = 0;
  let total = 0;
  let start = 0;
  let chunk = first.bytes;
  let lastByte = 0;
  while (chunk.length > 0) {
    lastByte = byte;
    if (firstNul === Infinity) {
      const nul = chunk.indexOf(0);
      if (nul >= 0) firstNul = byte + nul;
    }
    let count = 0;
    for (let i = 0; i < chunk.length; i++) count += Number(chunk[i] === 10);
    if (count > 0) {
      const point = { byte, length: chunk.length, firstLine: total + 1, start, lastLine: total + count };
      checkpoints.push(point);
      total += count;
      if (requested > 0 && total >= requested) yield* collect(point, chunk);
      start = byte + chunk.lastIndexOf(10) + 1;
    }
    byte += chunk.length;
    if (next === void 0 && (entries.length >= limit || size >= MAX_READ_BYTES || entries.length > 0 && byte - start > MAX_READ_BYTES) && consumed < byte)
      next = requested + entries.length;
    if (next !== void 0 || byte >= first.info.size) break;
    const length = entries.length > 0 || requested > 0 && total >= requested - 1 && byte - start <= MAX_READ_BYTES ? FIRST_CHUNK : Math.max(FIRST_CHUNK, Math.min(chunk.length * 4, MAX_SCAN_CHUNK));
    const more = yield* range(byte, Math.min(length, first.info.size - byte));
    if (more.bytes.length === 0) break;
    chunk = more.bytes;
  }
  if (next === void 0 && start < byte) {
    total++;
    const point = { byte: lastByte, length: chunk.length, firstLine: total, start, lastLine: total };
    checkpoints.push(point);
    if (requested > 0 && total >= requested) yield* collect(point, chunk);
  }
  if (requested < 0 || requested > total) {
    tail = requested > total;
    from = Math.max(1, total + 1 + (tail ? -Math.min(page.limit || TAIL_LINES, TAIL_LINES) : requested));
    for (const point of checkpoints) {
      if (point.lastLine < from) continue;
      const bytes = point.byte === 0 ? first.bytes : point.byte === lastByte ? chunk : yield* reread(point.byte, point.length);
      yield* collect(point, bytes);
      if (next !== void 0) break;
    }
    if (tail) {
      while (size > MAX_READ_BYTES && entries.length > 1) {
        size -= Buffer.byteLength(entries.shift() ?? "") + 1;
        from++;
      }
      consumed = byte;
    }
  }
  if (firstNul < consumed) return yield* new BinaryFileError({ resource });
  const shown = entries.length === 0 ? oversized : void 0;
  return {
    type: "text",
    content: entries.join("\n"),
    offset: shown?.line ?? from,
    lineCount: entries.length,
    ...next === void 0 ? {} : { next },
    ...shown === void 0 ? {} : { oversized: shown }
  };
});
const list = (items, page, sep = path__default.sep) => {
  const offset = page.offset || 1;
  const limit = Math.min(page.limit || MAX_READ_LINES, MAX_READ_LINES);
  const visible = items.flatMap(
    (item) => item.type === "other" ? [] : [{ name: item.name + (item.type === "directory" ? sep : ""), directory: item.type === "directory" }]
  ).sort((a, b) => Number(b.directory) - Number(a.directory) || a.name.localeCompare(b.name));
  const selected = visible.slice(offset - 1, offset - 1 + limit);
  return {
    type: "directory",
    entries: selected.map((entry) => entry.name),
    ...offset - 1 + selected.length < visible.length ? { next: offset + selected.length } : {}
  };
};

export { BinaryFileError, DirectoryContent, DirectoryOffsetError, EXCERPT_CHARS, MAX_MEDIA_INGEST_BYTES, MAX_READ_BYTES, MAX_READ_LINES, MEDIA_MIMES, MediaContent, MediaIngestLimitError, Output, PageInput, PathKindError, TextContent, read };
