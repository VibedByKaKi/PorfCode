import * as Ripgrep from "./ripgrep.mjs";
import { Match, Entry } from '../../schema/src/filesystem.mjs';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { collectStream, waitForAbort } from '../../util/src/process.mjs';
import { tail, head } from '../../util/src/text-boundary.mjs';
import { RelativePath, NonNegativeInt, PositiveInt } from '../../schema/src/schema.mjs';
import { RipgrepBinary } from './ripgrep/binary.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, map, catchTag, fail, scoped, mapError, forkScoped, void as void_, raceFirst, flatMap, undefined as undefined_, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { decodeText, splitLines, filter, mapEffect, tap, take, runCollect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { join } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';
import { decodeUnknownEffect, TaggedError, String, optional, Defect, fromJsonString, Unknown, Struct, Array as ArraySchema, Literal, Union } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const ERROR_BYTES = 8 * 1024;
const MAX_SUBMATCHES = 100;
const MAX_LINE_CHARS = 2e3;
const RawData = Union([Struct({ text: String }), Struct({ bytes: String })]);
const RawMatch = Struct({
  type: Literal("match"),
  data: Struct({
    path: RawData,
    lines: RawData,
    line_number: PositiveInt,
    absolute_offset: NonNegativeInt,
    submatches: ArraySchema(
      Struct({
        match: RawData,
        start: NonNegativeInt,
        end: NonNegativeInt
      })
    )
  })
});
const decodeJsonRecord = decodeUnknownEffect(fromJsonString(Unknown));
const rawText = (data) => "text" in data ? data.text : Buffer.from(data.bytes, "base64").toString("utf8");
const around = (text, at) => {
  const start = Math.max(0, Math.min(at - MAX_LINE_CHARS / 2, text.length - MAX_LINE_CHARS));
  const rest = tail(text, text.length - start);
  return (start > 0 ? "..." : "") + head(rest, MAX_LINE_CHARS) + (rest.length > MAX_LINE_CHARS ? "..." : "");
};
const preview = (data, match = 0) => {
  if ("text" in data)
    return data.text.length <= MAX_LINE_CHARS ? data.text : around(
      data.text,
      Buffer.byteLength(data.text) === data.text.length ? match : new TextEncoder().encodeInto(data.text, new Uint8Array(match)).read
    );
  const bytes = Buffer.from(data.bytes, "base64");
  const text = bytes.toString("utf8");
  return text.length <= MAX_LINE_CHARS ? text : around(text, bytes.subarray(0, match).toString("utf8").length);
};
class Error extends TaggedError()("Ripgrep.Error", {
  message: String,
  cause: optional(Defect())
}) {
}
class InvalidGlobError extends Error {
}
class InvalidPatternError extends TaggedError()("Ripgrep.InvalidPatternError", {
  pattern: String,
  message: String
}) {
}
class Service extends Service$1()("@opencode/Ripgrep") {
}
const failure = (message, cause) => new Error({ message, cause });
const normalizePath = (value) => value.replace(/^(?:\.[\\/])+/u, "").replace(/^[\\/]+/u, "").replaceAll("\\", "/");
const isInvalidPattern = (stderr) => stderr.includes("regex parse error") || stderr.includes("error parsing regex");
const layer = effect(
  Service,
  gen(function* () {
    const binary = yield* RipgrepBinary.Service;
    const run = (input) => {
      const program = scoped(
        gen(function* () {
          const command = !input.environment.rg ? yield* failure(`Search is not available on ${input.environment.id} yet.`) : input.environment.local ? yield* binary.filepath : yield* input.environment.rg.pipe(
            mapError((cause) => failure(`Unable to resolve ripgrep on ${input.environment.id}`, cause))
          );
          const handle = yield* input.environment.spawner.spawn(
            make(command, input.args, { cwd: input.cwd, extendEnv: true, stdin: "ignore" })
          );
          const stderrFiber = yield* collectStream(handle.stderr, ERROR_BYTES).pipe(
            map((output) => output.buffer.toString("utf8")),
            forkScoped
          );
          let observed = 0;
          const rows = yield* decodeText(handle.stdout).pipe(
            splitLines,
            filter((line) => line.length > 0),
            mapEffect(input.parse),
            filter((row) => row !== void 0),
            tap((row) => {
              if (!input.onItem || observed++ >= input.limit) return void_;
              return input.onItem(row);
            }),
            take(input.limit + 1),
            runCollect
          );
          const truncated = rows.length > input.limit;
          if (truncated) return rows.slice(0, input.limit);
          const code = yield* handle.exitCode;
          const stderr = yield* join(stderrFiber);
          if (code === 2) {
            const prefix = /^(?:rg: )?error parsing glob /.exec(stderr);
            if (prefix) return yield* new InvalidGlobError({ message: stderr.slice(prefix[0].length).trimEnd() });
          }
          if (input.pattern && code === 2 && isInvalidPattern(stderr)) {
            return yield* new InvalidPatternError({ pattern: input.pattern, message: stderr.trim() });
          }
          if (code !== 0 && code !== 1 && code !== 2) {
            return yield* failure(stderr.trim() || `ripgrep failed with code ${code}`);
          }
          return code === 1 ? [] : rows;
        })
      );
      const abortable = input.signal ? program.pipe(raceFirst(waitForAbort(input.signal))) : program;
      return abortable.pipe(
        mapError(
          (cause) => cause instanceof Error || cause instanceof InvalidPatternError ? cause : failure("ripgrep execution failed", cause)
        )
      );
    };
    return Service.of({
      glob: (input) => run({
        environment: input.environment,
        cwd: input.cwd,
        limit: input.limit,
        signal: input.signal,
        args: [
          "--no-config",
          "--files",
          ...input.hidden ? ["--hidden"] : [],
          ...input.follow ? ["--follow"] : [],
          `--glob=${input.pattern}`,
          // Positive globs override rg's hidden-file filter; exclude before applying the result limit.
          ...input.hidden ? [] : ["--glob=!**/.*"],
          "--glob=!**/.git/**",
          "."
        ],
        parse: (line) => succeed(normalizePath(line))
      }).pipe(
        map(
          (result) => result.map(
            (relative) => Entry.make({
              path: RelativePath.make(relative),
              type: "file"
            })
          )
        ),
        catchTag("Ripgrep.InvalidPatternError", (cause) => fail(failure(cause.message, cause)))
      ),
      find: (input) => run({
        environment: input.environment,
        cwd: input.cwd,
        limit: input.limit,
        signal: input.signal,
        args: [
          "--no-config",
          "--files",
          ...input.hidden ? ["--hidden"] : [],
          ...input.follow ? ["--follow"] : [],
          ...input.pattern === "*" ? [] : [`--glob=${input.pattern}`],
          ...(input.exclude ?? []).map((pattern) => `--glob=!${pattern}`),
          "--glob=!**/.git/**",
          "."
        ],
        parse: (line) => {
          const relative = normalizePath(line);
          return succeed(
            Entry.make({
              path: RelativePath.make(relative),
              type: "file"
            })
          );
        },
        onItem: input.onEntry
      }).pipe(catchTag("Ripgrep.InvalidPatternError", (cause) => fail(failure(cause.message, cause)))),
      grep: (input) => run({
        ...input,
        args: [
          "--no-config",
          "--json",
          "--hidden",
          "--no-messages",
          ...input.literal ? ["--fixed-strings"] : [],
          ...input.caseSensitive === false ? ["--ignore-case"] : [],
          ...input.include ? [`--glob=${input.include}`] : [],
          "--glob=!**/.git/**",
          "--",
          input.pattern,
          input.file ?? "."
        ],
        parse: (line) => decodeJsonRecord(line).pipe(
          mapError((cause) => failure("Invalid ripgrep JSON output", cause)),
          flatMap((json) => {
            if (!json || typeof json !== "object" || !("type" in json) || json.type !== "match")
              return undefined_;
            return decodeUnknownEffect(RawMatch)(json).pipe(
              map((match) => ({
                ...match.data,
                lines: { text: preview(match.data.lines, match.data.submatches[0]?.start) },
                path: { text: normalizePath(rawText(match.data.path)) },
                submatches: match.data.submatches.slice(0, MAX_SUBMATCHES).map((submatch) => ({
                  ...submatch,
                  match: { text: rawText(submatch.match) }
                }))
              })),
              mapError((cause) => failure("Invalid ripgrep match output", cause))
            );
          })
        )
      }).pipe(
        map(
          (result) => result.map(
            (match) => Match.make({
              entry: Entry.make({
                path: RelativePath.make(match.path.text),
                type: "file"
              }),
              line: match.line_number,
              offset: match.absolute_offset,
              text: match.lines.text,
              submatches: match.submatches.map((submatch) => ({
                text: submatch.match.text,
                start: submatch.start,
                end: submatch.end
              }))
            })
          )
        )
      )
    });
  })
);
const node = makeLocationNode({ service: Service, layer, deps: [RipgrepBinary.node] });

export { Error, InvalidGlobError, InvalidPatternError, MAX_LINE_CHARS, MAX_SUBMATCHES, Service, node };
