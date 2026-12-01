import * as SessionInstructions from "./instructions.mjs";
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { containsDirectory, sameDirectory, comparablePathKey } from '../../../util/src/path.mjs';
import { node as node$1, Service as Service$1 } from '../bus.mjs';
import { node as node$2, Service as Service$2 } from '../database/database.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { node as node$3, Service as Service$3 } from '../environment/environment.mjs';
import { format, parse } from '../environment/path.mjs';
import { File, render } from '../instruction-discovery.mjs';
import { unavailable } from '../instructions/index.mjs';
import { node as node$4, Service as Service$4 } from '../location.mjs';
import { Synthetic } from '../../../schema/src/session-event.mjs';
import './error.mjs';
import { synthetics } from './history.mjs';
import '../../../schema/src/session-message.mjs';
import '../../../schema/src/session.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, catchCause, undefined as undefined_, forEach, ensuring, succeed, map, result } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make, modify, update } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Ref.mjs';
import { Service as Service$5 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, Struct, Array as ArraySchema, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { isFailure } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

const MAX_BYTES = 512 * 1024;
const decoder = new TextDecoder();
const InjectedMetadata = Struct({
  instruction: Struct({ paths: ArraySchema(String) })
});
class Service extends Service$5()("@opencode/SessionInstructions") {
}
function ancestors(start, stop, rules) {
  const dirs = [];
  let current = start;
  while (true) {
    dirs.push(current);
    if (stop !== void 0 && sameDirectory(current, stop)) break;
    const parent = rules.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return dirs;
}
const readFile = (environment, target, displayPath = target) => !environment.available ? undefined_ : (
  // One bounded read follows symlinks and rejects oversized targets before decoding.
  result(environment.files.read(target, { offset: 0, length: MAX_BYTES + 1 })).pipe(
    map((file) => {
      if (isFailure(file))
        return file.failure._tag === "Environment.Failed" && !isAccessDenied(file.failure.cause) ? unavailable : void 0;
      if (file.success.info.size > MAX_BYTES || file.success.bytes.byteLength > MAX_BYTES) return void 0;
      return new File({
        path: displayPath,
        content: decoder.decode(file.success.bytes)
      });
    })
  )
);
const readFirst = (environment, targets, formatPath = (filepath) => filepath) => forEach(targets, (target) => readFile(environment, target, formatPath(target)), {
  concurrency: "unbounded"
}).pipe(map((outcomes) => outcomes.find((outcome) => outcome !== void 0)));
const discoverUp = fn("SessionInstructions.discoverUp")(function* (options) {
  const outcomes = yield* forEach(
    ancestors(options.start, options.stop, options.environment.path),
    (dir) => readFirst(
      options.environment,
      options.names.map((name) => options.environment.path.join(dir, name)).filter((target) => !options.exclude?.has(target)),
      options.formatPath
    ),
    { concurrency: "unbounded" }
  );
  return {
    files: outcomes.filter((item) => item instanceof File),
    unavailable: outcomes.some((item) => item === unavailable)
  };
});
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$1;
    const database = yield* Service$2;
    const environment = yield* Service$3;
    const fs = yield* FSUtil.Service;
    const location$1 = yield* Service$4;
    const root = environment.local ? yield* fs.resolve(location$1.project.directory) : environment.path.resolve(location$1.project.directory);
    const inFlight = yield* make(/* @__PURE__ */ new Map());
    const discover = fn("SessionInstructions.discover")(function* (input) {
      const targetEnv = input.target.environment;
      if (targetEnv.id === environment.id && input.target.externalDirectory !== void 0) return;
      const rules = targetEnv.path;
      const resolve = (value) => targetEnv.local ? fs.resolve(value) : succeed(rules.resolve(value));
      const resolved = yield* resolve(input.target.absolute);
      const start = input.isDirectory ? resolved : rules.dirname(resolved);
      const exclusiveStop = targetEnv.id === input.workingDirectory.environment.id ? yield* resolve(input.workingDirectory.absolute) : void 0;
      const resolvedLocation = targetEnv.id === environment.id ? yield* resolve(location$1.directory) : void 0;
      const home = targetEnv.id !== environment.id && targetEnv.home ? yield* targetEnv.home.pipe(catchCause(() => undefined_)) : void 0;
      const resolvedHome = home ? yield* resolve(home) : void 0;
      const inclusiveStop = resolvedHome !== void 0 && containsDirectory(resolvedHome, start) ? resolvedHome : void 0;
      const format$1 = (filepath) => targetEnv.id === environment.id ? filepath : format(targetEnv.id, filepath);
      const isExcluded = (dir) => exclusiveStop !== void 0 && containsDirectory(dir, exclusiveStop) || resolvedLocation !== void 0 && containsDirectory(dir, resolvedLocation);
      const walked = [];
      let current = start;
      while (true) {
        if (isExcluded(current)) break;
        walked.push(current);
        if (inclusiveStop !== void 0 && sameDirectory(current, inclusiveStop)) break;
        const parent = rules.dirname(current);
        if (parent === current) break;
        current = parent;
      }
      const dirs = walked.filter(
        (dir) => input.isDirectory || input.names.length === 0 || !sameDirectory(rules.join(dir, input.names[0]), resolved)
      ).map((dir) => ({ dir, key: normalizeKey(format$1(dir)) }));
      if (dirs.length === 0) return;
      const claimed = yield* modify(inFlight, (map) => {
        const existing = map.get(input.sessionID) ?? /* @__PURE__ */ new Set();
        const newlyClaimed = dirs.filter((entry) => !existing.has(entry.key));
        if (newlyClaimed.length === 0) return [newlyClaimed, map];
        const next = new Map(map);
        next.set(input.sessionID, /* @__PURE__ */ new Set([...existing, ...newlyClaimed.map((entry) => entry.key)]));
        return [newlyClaimed, next];
      });
      if (claimed.length === 0) return;
      yield* gen(function* () {
        const alreadyInjected = yield* previouslyInjected(database.db, input.sessionID);
        const pending = claimed.map((entry) => {
          const injected = input.names.findIndex(
            (name) => alreadyInjected.has(normalizeKey(format$1(rules.join(entry.dir, name))))
          );
          return (injected < 0 ? input.names : input.names.slice(0, injected)).map((name) => rules.join(entry.dir, name)).filter((target) => input.isDirectory || !sameDirectory(target, resolved));
        }).filter((targets) => targets.length > 0);
        if (pending.length === 0) return;
        const outcomes = yield* forEach(pending, (targets) => readFirst(targetEnv, targets, format$1), {
          concurrency: "unbounded"
        });
        const readable = outcomes.filter(
          (item) => item instanceof File
        );
        if (readable.length === 0) return;
        yield* bus.publish(Synthetic, {
          sessionID: input.sessionID,
          text: render(readable),
          description: `Loaded ${readable.map((file) => describePath(root, file.path, environment.path)).join(", ")}`,
          metadata: { instruction: { paths: readable.map((file) => file.path) } }
        });
      }).pipe(
        ensuring(
          update(inFlight, (map) => {
            const existing = map.get(input.sessionID);
            if (!existing) return map;
            const keys = new Set(claimed.map((entry) => entry.key));
            const remaining = new Set([...existing].filter((key) => !keys.has(key)));
            const next = new Map(map);
            if (remaining.size === 0) {
              next.delete(input.sessionID);
              return next;
            }
            next.set(input.sessionID, remaining);
            return next;
          })
        )
      );
    });
    return Service.of({ discover });
  })
);
function isAccessDenied(cause) {
  return cause !== null && typeof cause === "object" && "code" in cause && (cause.code === "EPERM" || cause.code === "EACCES");
}
function normalizeKey(filepath) {
  const parsed = parse(filepath);
  return parsed ? `${parsed.environment}:${comparablePathKey(parsed.path)}` : comparablePathKey(filepath);
}
function previouslyInjected(db, sessionID) {
  return gen(function* () {
    const history = yield* synthetics(db, sessionID);
    return new Set(
      history.filter((message) => message.type === "synthetic").flatMap(
        (message) => getOrUndefined(decodeUnknownOption(InjectedMetadata)(message.metadata))?.instruction.paths ?? []
      ).map(normalizeKey)
    );
  });
}
function describePath(root, filepath, rules) {
  return !parse(filepath) && containsDirectory(root, filepath) ? rules.relative(root, filepath) : filepath;
}
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, FSUtil.node, node$4]
});

export { MAX_BYTES, Service, ancestors, discoverUp, node, readFile, readFirst };
