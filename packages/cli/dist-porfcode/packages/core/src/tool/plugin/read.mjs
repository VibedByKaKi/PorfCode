import * as ReadTool from "./read.mjs";
import { dirname, join, relative, isAbsolute, extname } from 'path';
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
import { FSUtil } from '../../../../util/src/fs-util.mjs';
import { Service as Service$5 } from '../../flag.mjs';
import { Service } from '../../file-access.mjs';
import { Service as Service$6, filenames } from '../../instruction-discovery.mjs';
import { Service as Service$1, invocation } from '../../permission.mjs';
import { Service as Service$3 } from '../../session/instructions.mjs';
import { AbsolutePath } from '../../../../schema/src/schema.mjs';
import { Service as Service$2, isUri, parseAddress, locate, manifest } from '../../skill.mjs';
import { PageInput, Output, read, BinaryFileError, MediaIngestLimitError, PathKindError, DirectoryOffsetError, MAX_READ_LINES, MAX_READ_BYTES, EXCERPT_CHARS } from '../read-filesystem.mjs';
import { makeFiles } from '../../environment/exec-defaults.mjs';
import { NotFound, exists } from '../../environment/files.mjs';
import { makeMemoryDriver } from '../../environment/memory.mjs';
import { Service as Service$4, workingDirectoryResolver } from '../../environment/environment.mjs';
import { Struct, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, forEach, succeed, mapError, flatMap, catchIf, fail, map, orElseSucceed, catch as catch_, void as void_, catchDefect, orDie, catchTag } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const name = "read";
const LocationInput = Struct({
  path: String.annotate({ description: "File or directory to read" }),
  offset: PageInput.fields.offset.annotate({
    description: "The line or directory entry to start reading from (1-based)"
  }),
  limit: PageInput.fields.limit.annotate({
    description: "The maximum number of lines or directory entries to read (defaults to and capped at 2000)"
  })
});
const Input = LocationInput;
const description = (codemode) => codemode ? [
  "Read a file or directory: text, images, and PDFs.",
  "An image or PDF is attached to the execute result even if the program doesn't return it.",
  `A call returns one page, at most ${MAX_READ_LINES} lines or ${MAX_READ_BYTES / 1024} KB, and \`next\` is where the following page starts.`,
  "Use `Bun.file` to read files without these limits."
].join(" ") : [
  "Read the contents of a file or directory. Supports text files, images, and PDFs.",
  "Each text line is prefixed by its 1-based line number as <line>: <content>. The prefix is for reference and is not part of the file content. Directory entries are returned one per line.",
  "Use offset and limit to read large files or directories in sections. Prefer one larger read over many small slices, and use grep to find specific content in large files."
].join(" ");
const Plugin = {
  id: "opencode.tool.read",
  effect: fn("ReadTool.Plugin")(function* (ctx) {
    const access = yield* Service;
    const permission = yield* Service$1;
    const skills = yield* Service$2;
    const sessionInstructions = yield* Service$3;
    const environment = yield* Service$4;
    const currentWorkingDirectory = yield* workingDirectoryResolver;
    const flags = yield* Service$5;
    const discovery = yield* Service$6;
    yield* ctx.tool.transform(
      (editor) => editor.add({
        name,
        options: flags.current().full_codemode.enabled ? { codemode: { pinned: true, description: description(true) } } : { codemode: false },
        description: description(false),
        input: Input,
        output: Output,
        execute: (input, context) => {
          return gen(function* () {
            const workingDirectory = yield* currentWorkingDirectory;
            if (input.limit === 0) return yield* new ToolFailure({ message: "Limit must be a positive integer" });
            if (isUri(input.path)) {
              const parsed = parseAddress(input.path);
              if (!parsed) return yield* new ToolFailure({ message: `File not found: ${input.path}` });
              const id = parsed.id;
              const skill = yield* skills.get(id);
              if (!skill || locate(skill)._tag !== "virtual")
                return yield* new ToolFailure({ message: `File not found: ${input.path}` });
              const files = [manifest, ...(yield* skills.files(id)) ?? []];
              yield* permission.assert({
                action: "skill",
                ...yield* skills.approval(skill.id),
                ...invocation(context)
              });
              yield* permission.assert({
                action: "read",
                resources: [parsed.uri],
                save: ["*"],
                ...invocation(context)
              });
              const virtualFs = makeFiles(makeMemoryDriver());
              yield* forEach(
                files,
                (file) => (file === parsed.file ? skills.read(id, file) : succeed(new Uint8Array())).pipe(
                  mapError(
                    (error) => new ToolFailure({
                      message: error._tag === "Skill.LoadError" ? `Unable to read ${input.path}: ${error.message}` : `File not found: ${input.path}`
                    })
                  ),
                  flatMap((bytes) => virtualFs.write(AbsolutePath.make(`/${file}`), bytes))
                ),
                { discard: true }
              );
              const output = yield* read(
                virtualFs,
                AbsolutePath.make(`/${parsed.file ?? ""}`),
                input.path,
                {
                  offset: input.offset,
                  limit: input.limit
                }
              ).pipe(
                catchIf(
                  (error) => error instanceof NotFound,
                  () => fail(new ToolFailure({ message: `File not found: ${input.path}` }))
                )
              );
              return { output, path: input.path };
            }
            const read$1 = (target) => read(target.environment.files, target.absolute, target.resource, {
              offset: input.offset,
              limit: input.limit
            });
            const requested = yield* access.authorizeRead(input.path, context);
            const result = yield* read$1(requested).pipe(
              map((content) => ({ content, target: requested, path: input.path })),
              catchIf(
                (error) => error instanceof NotFound,
                () => gen(function* () {
                  const alternate = yield* alternatePath(requested).pipe(orElseSucceed(() => void 0));
                  if (!alternate) return yield* missing({ input: input.path, requested, context });
                  const target = yield* access.authorizeRead(alternate, context, { siblingOf: requested });
                  const content = yield* read$1(target).pipe(
                    catchIf(
                      (error) => error instanceof NotFound,
                      () => missing({ input: input.path, requested, context })
                    )
                  );
                  if (content.type === "directory") return yield* missing({ input: input.path, requested, context });
                  const rules = requested.environment.path;
                  return {
                    content,
                    target,
                    path: rules.join(rules.dirname(input.path), rules.basename(alternate))
                  };
                })
              )
            );
            yield* sessionInstructions.discover({
              sessionID: context.sessionID,
              target: result.target,
              workingDirectory,
              isDirectory: result.content.type === "directory",
              names: filenames(discovery)
            }).pipe(
              catch_(() => void_),
              catchDefect(() => void_)
            );
            return { output: result.content, path: result.path };
          }).pipe(
            flatMap((result) => {
              const page = result.output.type === "text" ? result.output : void 0;
              if (page?.oversized && context.codemode)
                return fail(new ToolFailure({ message: tooLarge(page.oversized, page.next) }));
              return succeed({
                output: toOutput(result.output),
                content: toModelContent(result.path, input.offset, result.output),
                metadata: {
                  truncated: result.output.type !== "media" && (result.output.next !== void 0 || !!page?.oversized)
                }
              });
            }),
            mapError((error) => {
              if (error instanceof ToolFailure) return error;
              const message = error instanceof BinaryFileError || error instanceof MediaIngestLimitError || error instanceof PathKindError || error instanceof DirectoryOffsetError ? error.message : `Unable to read ${input.path}`;
              return new ToolFailure({ message, error });
            })
          );
        }
      })
    ).pipe(orDie);
    const alternatePath = fn("ReadTool.alternatePath")(function* (target) {
      const rules = target.environment.path;
      const base = canonical(rules.basename(target.absolute));
      const matches = (yield* target.environment.files.list(AbsolutePath.make(rules.dirname(target.absolute)))).filter(
        (entry) => entry.type === "file" && canonical(entry.name) === base
      );
      if (matches.length !== 1) return;
      return rules.join(rules.dirname(target.absolute), matches[0].name);
    });
    const listing = (files, path) => files.list(AbsolutePath.make(path)).pipe(
      map((entries) => ({ type: "found", names: entries.map((entry) => entry.name) })),
      catchTag("Environment.NotFound", () => succeed({ type: "missing" })),
      orElseSucceed(() => ({ type: "unknown" }))
    );
    const reroot = fn("ReadTool.reroot")(function* (miss) {
      const root = (yield* currentWorkingDirectory).absolute;
      if (miss.requested.environment.id !== environment.id) return [];
      if (FSUtil.contains(root, miss.requested.absolute) || !FSUtil.contains(dirname(root), miss.requested.absolute))
        return [];
      const target = yield* access.resolve({ path: join(root, relative(dirname(root), miss.requested.absolute)) });
      if (!(yield* exists(target.environment.files, target.absolute))) return [];
      const readable = yield* permission.allows({
        action: "read",
        resources: [target.resource],
        save: ["*"],
        ...invocation(miss.context)
      });
      if (!readable) return [];
      return [isAbsolute(miss.input) || miss.input.startsWith("~/") ? target.absolute : target.resource];
    });
    const didYouMean = (suggestions) => suggestions.length === 0 ? [] : [`Did you mean one of these?
${suggestions.slice(0, 3).join("\n")}`];
    const missingFolder = fn("ReadTool.missingFolder")(function* (miss, folder, moved) {
      const rules = miss.requested.environment.path;
      let child = folder;
      let parent = rules.dirname(folder);
      while (parent !== child) {
        const found = yield* listing(miss.requested.environment.files, parent);
        if (found.type === "unknown") break;
        if (found.type === "found") {
          const suggestions = [
            ...moved,
            ...similar(found.names, rules.basename(child)).map((entry) => rules.join(parent, entry))
          ];
          const message = [
            `File not found: ${miss.input}`,
            `The folder ${child} does not exist. The nearest folder that does is ${parent}.`,
            ...didYouMean(suggestions)
          ].join("\n\n");
          return yield* new ToolFailure({ message });
        }
        child = parent;
        parent = rules.dirname(parent);
      }
      return yield* new ToolFailure({
        message: [`File not found: ${miss.input}`, ...didYouMean(moved)].join("\n\n")
      });
    });
    const missing = fn("ReadTool.missing")(function* (miss) {
      const moved = yield* reroot(miss).pipe(orElseSucceed(() => []));
      const rules = miss.requested.environment.path;
      const folder = rules.dirname(miss.requested.absolute);
      const found = yield* listing(miss.requested.environment.files, folder);
      if (found.type === "missing") return yield* missingFolder(miss, folder, moved);
      const suggestions = [
        ...moved,
        ...found.type === "found" ? similar(found.names, rules.basename(miss.input)).map(
          (entry) => rules.join(rules.dirname(miss.input), entry)
        ) : []
      ];
      return yield* new ToolFailure({
        message: [`File not found: ${miss.input}`, ...didYouMean(suggestions)].join("\n\n")
      });
    });
  })
};
const similar = (names, requested) => {
  const name2 = requested.toLowerCase();
  const wanted = stem(name2);
  const typos = wanted.length < 3 ? 0 : wanted.length < 5 ? 1 : 2;
  const tier = (candidate) => {
    if (candidate === name2) return 1;
    if (canonical(candidate) === canonical(name2)) return;
    const found = stem(candidate);
    if (found === wanted) return 2;
    if (Math.min(found.length, wanted.length) >= 3 && (candidate.includes(name2) || name2.includes(candidate) || found.includes(wanted) || wanted.includes(found)))
      return 3;
    if (typos > 0 && Math.abs(found.length - wanted.length) <= typos && editDistance(found, wanted) <= typos) return 4;
  };
  return names.filter((entry) => entry !== requested).flatMap((entry) => {
    const rank = tier(entry.toLowerCase());
    return rank === void 0 ? [] : [{ entry, rank, distance: editDistance(entry.toLowerCase(), name2) }];
  }).sort((a, b) => a.rank - b.rank || a.distance - b.distance || a.entry.localeCompare(b.entry)).slice(0, 3).map((match) => match.entry);
};
const canonical = (name2) => name2.normalize("NFC").replace(/[\u00a0\u202f]/g, " ").replace(/[\u2018\u2019]/g, "'");
const stem = (name2) => name2.slice(0, name2.length - extname(name2).length) || name2;
const editDistance = (a, b) => {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++)
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    previous = current;
  }
  return previous[b.length];
};
const toOutput = (output) => {
  if (output.type === "media") return { type: output.type, uri: output.uri, mime: output.mime, name: output.name };
  if (output.type === "directory") return output;
  return {
    type: output.type,
    offset: output.offset,
    content: output.content,
    ...output.next === void 0 ? {} : { next: output.next }
  };
};
const excerptChars = EXCERPT_CHARS.toLocaleString("en-US");
const size = (bytes) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
const tooLarge = (line, next) => `Line ${line.line} is ${size(line.bytes)}, more than the ${size(MAX_READ_BYTES)} one read returns, so it isn't shown.` + (next === void 0 ? "" : ` Continue reading with offset: ${next}.`);
const toModelContent = (path, offset, output) => {
  if (output.type === "media")
    return [
      { type: "text", text: output.mime === "application/pdf" ? "PDF read successfully" : "Image read successfully" },
      {
        type: "file",
        uri: `data:${output.mime};base64,${Buffer.from(output.bytes).toString("base64")}`,
        mime: output.mime,
        name: path
      }
    ];
  if (output.type === "directory") {
    const start2 = offset || 1;
    const content2 = [
      output.entries.length === 0 ? `Read directory ${path}, 0 entries` : `Read directory ${path}, entries ${start2}-${start2 + output.entries.length - 1}`,
      ...output.entries
    ];
    if (output.next !== void 0) content2.push(`[Output truncated. Continue reading with offset: ${output.next}]`);
    return content2.join("\n");
  }
  const start = output.offset;
  const pastEnd = offset !== void 0 && start < offset;
  if (output.oversized) {
    const oversized = output.oversized;
    const content2 = [
      `Read file ${path}, line ${oversized.line}` + (pastEnd ? ` (offset ${offset} is past the end; the file has ${oversized.line} ${oversized.line === 1 ? "line" : "lines"})` : ""),
      `${oversized.line}: [line ${oversized.line} is ${size(oversized.bytes)}; only its first ${excerptChars} characters are shown below]`,
      oversized.excerpt
    ];
    if (output.next !== void 0) content2.push(`[Output truncated. Continue reading with offset: ${output.next}]`);
    return content2.join("\n");
  }
  const lines = output.lineCount === 0 ? [] : output.content.split("\n").slice(0, output.lineCount);
  const total = start + lines.length - 1;
  const content = [
    (lines.length === 0 ? `Read file ${path}, 0 lines` : `Read file ${path}, lines ${start}-${total}`) + (pastEnd ? ` (offset ${offset} is past the end; the file has ${total} ${total === 1 ? "line" : "lines"})` : "")
  ];
  lines.forEach((line, index) => content.push(`${start + index}: ${line}`));
  if (output.next !== void 0) content.push(`[Output truncated. Continue reading with offset: ${output.next}]`);
  return content.join("\n");
};

export { Input, Plugin, name, toModelContent };
