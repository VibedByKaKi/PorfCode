import * as FileAccess from "./file-access.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import { Path } from '../../util/src/global.mjs';
import path__default from 'path';
import { node as node$2, Service as Service$6 } from './environment/environments.mjs';
import '../../util/src/process.mjs';
import { Failed, typeFollowing, exists } from './environment/files.mjs';
import { node as node$1, Service as Service$2, workingDirectoryResolver, localID, Place } from './environment/environment.mjs';
import { typed, NotAbsolute, local, format } from './environment/path.mjs';
import { node as node$3, Service as Service$5 } from './flag.mjs';
import { node as node$4, Service as Service$3 } from './location.mjs';
import { node as node$5, Service as Service$4, invocation } from './permission.mjs';
import { root } from './project.mjs';
import { AbsolutePath } from '../../schema/src/schema.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, catchTag, flatMap, fail, mapError, catch as catch_, undefined as undefined_, fn } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { dedupeWith } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Array.mjs';
import { Literals, Struct, String, optional } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Kind = Literals(["file", "directory"]);
Struct({
  path: String,
  /** Selects the external approval boundary; it does not validate the target type. */
  kind: Kind.pipe(optional),
  /** The directory and machine the text was written in, for a path derived from an existing target. */
  base: Place.pipe(optional)
});
function externalDirectoryRequest(targets) {
  const external = dedupeWith(
    targets.flatMap((target) => target.externalDirectory ? [target.externalDirectory] : []),
    (left, right) => left.resource === right.resource
  );
  if (external.length === 0) return;
  return {
    action: "external_directory",
    resources: external.map((item) => item.resource),
    save: external.map((item) => item.save)
  };
}
const key = (target) => `${target.environment.id.length}:${target.environment.id}:${target.absolute}`;
const always = (target) => target.machine ? format(target.machine, "*") : "*";
class Service extends Service$1()("@opencode/FileAccess") {
}
const resolvePath = (directory, input, home = Path.home) => {
  const normalized = FSUtil.windowsPath(input);
  return path__default.resolve(
    directory,
    normalized === "~" ? home : normalized.startsWith("~/") || process.platform === "win32" && normalized.startsWith("~\\") ? path__default.join(home, normalized.slice(2)) : normalized
  );
};
const slash = (value) => value.replaceAll("\\", "/");
const layer = effect(
  Service,
  gen(function* () {
    const environment = yield* Service$2;
    const exists$1 = (file) => exists(environment.files, file);
    const location$1 = yield* Service$3;
    const currentWorkingDirectory = yield* workingDirectoryResolver;
    const permission = yield* Service$4;
    const flags = yield* Service$5;
    const environments = yield* Service$6;
    const isServerLocation = environment.id === localID;
    const reachable = fnUntraced(function* (id, text) {
      const availability = yield* environments.availability(id);
      if (availability._tag === "Unavailable")
        return yield* new Failed({ path: text, cause: availability.error });
      return availability._tag === "Ready";
    });
    const place = fnUntraced(function* (text, base, enabled, workingDirectory) {
      const crossEnvironment = enabled && isServerLocation;
      const parsed = !base && crossEnvironment ? yield* typed(text, environments.has).pipe(
        catchTag(
          "Machine.NotAbsolute",
          (cause) => flatMap(
            environments.get(cause.machine),
            (known) => fail(
              known.path === path__default.win32 ? new NotAbsolute({ machine: cause.machine, windows: true }) : cause
            )
          )
        ),
        mapError((cause) => new Failed({ path: text, cause }))
      ) : void 0;
      const from = base ?? workingDirectory;
      const id = parsed?.environment ?? from.environment.id;
      const sameEnvironment = id === environment.id;
      const written = parsed?.path ?? text;
      const origin = sameEnvironment && parsed ? location$1.directory : from.absolute;
      if (sameEnvironment && environment.local) {
        return {
          absolute: AbsolutePath.make(resolvePath(origin, written)),
          environment: { id }
        };
      }
      const isHome = written === "~" || written.startsWith("~/") || written.startsWith("~\\");
      const target = sameEnvironment ? environment : crossEnvironment ? yield* environments.lookup(id).pipe(
        catch_(
          (cause) => isHome ? fail(new Failed({ path: text, cause })) : undefined_
        )
      ) : void 0;
      if (!sameEnvironment && target) yield* reachable(id, text);
      const rules = target ? target.path : path__default.posix;
      const windows = rules === path__default.win32;
      const home = (sameEnvironment || crossEnvironment) && isHome && target?.home && (windows || !written.startsWith("~\\")) ? yield* target.home.pipe(mapError((cause) => new Failed({ path: text, cause }))) : void 0;
      const rooted = home !== void 0 ? rules.join(home, written.slice(1)) : written;
      const winRoot = windows ? rules.parse(rooted).root.length : 0;
      const absolute = windows ? winRoot > 2 : rules.isAbsolute(rooted);
      if (rooted.startsWith("~") || parsed && !absolute || winRoot === 2)
        return yield* new Failed({
          path: text,
          cause: new NotAbsolute({ machine: id, ...windows ? { windows } : {} })
        });
      return {
        absolute: AbsolutePath.make(rules.resolve(origin, rooted)),
        environment: { id }
      };
    });
    const locate = fn("FileAccess.locate")(function* (text, base) {
      const enabled = yield* flags.enabled("machines");
      return yield* place(text, base, enabled, yield* currentWorkingDirectory);
    });
    const resolve = fn("FileAccess.resolve")(function* (input) {
      const enabled = yield* flags.enabled("machines");
      const workingDirectory = yield* currentWorkingDirectory;
      const located = yield* place(input.path, input.base, enabled, workingDirectory);
      if (located.environment.id !== environment.id) {
        const rules2 = workingDirectory.environment.path;
        const relative = located.environment.id === workingDirectory.environment.id ? rules2.relative(workingDirectory.absolute, located.absolute) : void 0;
        const inside = relative !== void 0 && relative !== ".." && !relative.startsWith(`..${rules2.sep}`) && !rules2.isAbsolute(relative);
        return yield* machineTarget(located, input.kind, inside);
      }
      const rules = environment.path;
      const format = (value) => rules === path__default.win32 ? slash(value) : value;
      const absolute = located.absolute;
      const worktree = rules.resolve(location$1.project.directory);
      const internal = located.environment.id === workingDirectory.environment.id && FSUtil.contains(workingDirectory.absolute, absolute, rules) || worktree !== rules.parse(worktree).root && FSUtil.contains(worktree, absolute, rules);
      if (internal) {
        const base = located.environment.id === workingDirectory.environment.id ? workingDirectory.absolute : location$1.directory;
        const relative = format(rules.relative(base, absolute) || ".");
        return {
          absolute,
          // Keep local folders named like environment paths distinct from cross-environment resources; reserved prefixes
          // (`local:`, `wrk_...:`) stay escaped even with `machines` off so saved rules never collide if it turns on.
          resource: local(relative, { reservedOnly: !enabled }),
          environment
        };
      }
      const type = input.kind ?? (yield* typeFollowing(environment.files, absolute).pipe(
        catchTag("Environment.NotFound", () => undefined_)
      ));
      const directory = AbsolutePath.make(type === "directory" ? absolute : rules.dirname(absolute));
      return {
        absolute,
        resource: format(absolute),
        externalDirectory: {
          action: "external_directory",
          directory,
          resource: format(rules.join(directory, "*")),
          save: format(rules.join((yield* root({ exists: exists$1 }, directory, void 0, rules)) ?? directory, "*"))
        },
        environment
      };
    });
    const machineTarget = fnUntraced(function* (place2, kind, insideWorkingDirectory) {
      const targetEnvironment = yield* environments.lookup(place2.environment.id).pipe(mapError((cause) => new Failed({ path: place2.absolute, cause })));
      const rules = targetEnvironment.path;
      const ready = yield* reachable(place2.environment.id, place2.absolute);
      const resource = (value) => format(
        place2.environment.id,
        rules === path__default.win32 && /^[A-Za-z]:[\\/]/.test(value) ? slash(value) : value
      );
      const type = kind ?? (ready ? yield* typeFollowing(targetEnvironment.files, place2.absolute).pipe(
        catchTag("Environment.NotFound", () => undefined_)
      ) : void 0);
      const narrowCold = !ready && type === void 0;
      const directory = AbsolutePath.make(
        type === "directory" || narrowCold ? place2.absolute : rules.dirname(place2.absolute)
      );
      const contents = resource(narrowCold ? place2.absolute : rules.join(directory, "*"));
      return {
        absolute: place2.absolute,
        resource: resource(place2.absolute),
        ...insideWorkingDirectory ? {} : { externalDirectory: { action: "external_directory", directory, resource: contents, save: contents } },
        environment: targetEnvironment,
        machine: place2.environment.id
      };
    });
    const authorizeExternal = fn("FileAccess.authorizeExternal")(function* (targets, context, metadata) {
      const request = externalDirectoryRequest(targets);
      if (!request) return;
      yield* permission.assert({
        ...request,
        ...metadata === void 0 ? {} : { metadata },
        ...invocation(context)
      });
    });
    const authorizeRead = fn("FileAccess.authorizeRead")(function* (file, context, options) {
      const base = options === void 0 || options.siblingOf.environment.id === environment.id ? void 0 : {
        absolute: AbsolutePath.make(options.siblingOf.environment.path.dirname(options.siblingOf.absolute)),
        environment: options.siblingOf.environment
      };
      const target = yield* resolve({ path: file, base, kind: options ? "file" : void 0 });
      const sibling = options !== void 0 && target.environment.id === options.siblingOf.environment.id && target.environment.path.dirname(target.absolute) === options.siblingOf.environment.path.dirname(options.siblingOf.absolute);
      if (!sibling) yield* authorizeExternal([target], context);
      yield* permission.assert({
        action: "read",
        resources: [target.resource],
        save: [always(target)],
        ...invocation(context)
      });
      return target;
    });
    return Service.of({ locate, resolve, authorizeExternal, authorizeRead });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4, node$5]
});

export { Kind, Service, always, externalDirectoryRequest, key, node, resolvePath };
