import * as Npm from "./npm.mjs";
import path__default from 'path';
import { randomUUID, createHash } from 'node:crypto';
import { FSUtil } from './fs-util.mjs';
import { Service as Service$2, node as node$1 } from './global.mjs';
import { EffectFlock } from './effect-flock.mjs';
import { makeGlobalNode } from './effect/app-node.mjs';
import { filesystem } from './effect/app-node-platform.mjs';
import { load } from './npm-config.mjs';
import { TaggedError, String as String$1, optional, Defect, Array as ArraySchema, Struct, Record, decodeUnknownEffect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect, succeed as succeed$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, orElseSucceed, map, flatMap, option, mapError, onError, ignore, promise, forEach, tryPromise, void as void_, catchCause, logWarning, fn, scoped, withSpan, undefined as undefined_, succeed, fail } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { FileSystem } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/FileSystem.mjs';
import { isSome, none, some, getOrUndefined } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';

class InstallFailedError extends TaggedError()("NpmInstallFailedError", {
  add: ArraySchema(String$1).pipe(optional),
  dir: String$1,
  cause: optional(Defect())
}) {
  get message() {
    const summary = `Failed to install ${this.add?.join(", ") || this.dir}`;
    if (!(this.cause instanceof Error)) return summary;
    const stderr = "stderr" in this.cause && typeof this.cause.stderr === "string" ? this.cause.stderr.trim() : "";
    if (!stderr) return `${summary}: ${this.cause.message}`;
    return `${summary}: ${this.cause.message}
${stderr}`;
  }
}
class Service extends Service$1()("@opencode/Npm") {
}
const illegal = process.platform === "win32" ? /* @__PURE__ */ new Set(["<", ">", ":", '"', "|", "?", "*"]) : void 0;
function sanitize(pkg) {
  if (!illegal) return pkg;
  return Array.from(pkg, (char) => illegal.has(char) || char.charCodeAt(0) < 32 ? "_" : char).join("");
}
async function isInstallablePackage(pkg) {
  return await parse(pkg) !== void 0;
}
async function parse(pkg) {
  const { default: npa } = await import('../../../_virtual/npa.mjs').then(n => n.n);
  try {
    const result = npa(pkg);
    if (result.type === "git") {
      const mutable = !isCommit(result.gitCommittish);
      return {
        type: "git",
        ...result.name ? { name: result.name } : {},
        slug: gitSlug(pkg),
        mutable,
        follows: Boolean(result.gitRange),
        ...mutable && result.gitCommittish ? { ref: result.gitCommittish } : {}
      };
    }
    if (!result.name || !["version", "range", "tag"].includes(result.type)) return;
    return {
      type: "registry",
      name: result.name,
      spec: result.raw === result.name ? "latest" : result.rawSpec,
      mutable: result.type !== "version",
      // npm parses a bare name as the range `*`; only a written `@latest` or range follows.
      follows: result.raw !== result.name && (result.type === "range" || result.type === "tag" && result.rawSpec === "latest")
    };
  } catch {
    return;
  }
}
function key(pkg, target) {
  if (target?.type === "git")
    return `git-${target.slug}-${createHash("sha256").update(pkg).digest("hex").slice(0, 12)}`;
  if (target?.type === "registry") return sanitize(`${target.name}@${target.spec}`);
  return sanitize(pkg);
}
function gitSlug(pkg) {
  const target = (() => {
    try {
      return decodeURIComponent(pkg.split("#")[0]);
    } catch {
      return pkg.split("#")[0];
    }
  })();
  return target.replace(/\.git$/i, "").split(/[/:\\]/).at(-1)?.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "repository";
}
const PackageJson = Struct({
  dependencies: optional(Record(String$1, String$1)),
  version: optional(String$1)
});
const PackageLock = Struct({
  packages: optional(Record(String$1, Struct({ resolved: optional(String$1) })))
});
const retention = 7 * 24 * 60 * 60 * 1e3;
const stagingRetention = 60 * 60 * 1e3;
const layer = effect(
  Service,
  gen(function* () {
    const afs = yield* FSUtil.Service;
    const global$1 = yield* Service$2;
    const fs = yield* FileSystem;
    const flock = yield* EffectFlock.Service;
    const directory = (pkg, target) => path__default.join(global$1.cache, "npm", key(pkg, target));
    const generations = fnUntraced(function* (dir) {
      return yield* fs.readDirectory(dir).pipe(
        orElseSucceed(() => []),
        map(
          (entries) => entries.filter((entry) => /^\d+$/.test(entry) && !entries.includes(`${entry}.rejected`)).toSorted((a, b) => Number(a) - Number(b))
        )
      );
    });
    const current = fnUntraced(function* (dir) {
      const latest = (yield* generations(dir)).at(-1);
      return latest ? path__default.join(dir, latest) : void 0;
    });
    const mkdir = (dir) => fs.makeDirectory(dir, { recursive: true }).pipe(
      mapError((cause) => new InstallFailedError({ dir, cause }))
    );
    const remove = (target, dir) => fs.remove(target, { recursive: true, force: true }).pipe(
      mapError((cause) => new InstallFailedError({ dir, cause }))
    );
    const rename = (from, to, dir) => fs.rename(from, to).pipe(mapError((cause) => new InstallFailedError({ dir, cause })));
    const installedName = fnUntraced(function* (pkg, dir, target) {
      if (target?.name) return target.name;
      const manifest = yield* afs.readJson(path__default.join(dir, "package.json")).pipe(flatMap(decodeUnknownEffect(PackageJson)), option);
      if (isSome(manifest)) {
        const name = Object.keys(manifest.value.dependencies ?? {})[0];
        if (name) return name;
      }
      return pkg;
    });
    const installedRevision = fnUntraced(function* (root, name, target) {
      const dir = path__default.join(root, "node_modules", name);
      if (target.type === "registry") {
        const manifest = yield* afs.readJson(path__default.join(dir, "package.json")).pipe(flatMap(decodeUnknownEffect(PackageJson)), option);
        return isSome(manifest) ? manifest.value.version : void 0;
      }
      for (const file of [path__default.join(root, "package-lock.json"), path__default.join(root, "node_modules", ".package-lock.json")]) {
        const lock = yield* afs.readJson(file).pipe(flatMap(decodeUnknownEffect(PackageLock)), option);
        const revision = gitRevision(
          isSome(lock) ? lock.value.packages?.[`node_modules/${name}`]?.resolved : void 0
        );
        if (revision) return revision;
      }
    });
    const metadata = fnUntraced(function* (root, name, dir, target) {
      const manifest = yield* afs.readJson(path__default.join(dir, "package.json")).pipe(flatMap(decodeUnknownEffect(PackageJson)), option);
      const manifestVersion = isSome(manifest) ? manifest.value.version : void 0;
      const revision = target ? (yield* installedRevision(root, name, target)) ?? manifestVersion : void 0;
      const version = target?.type === "git" ? revision : manifestVersion;
      return {
        directory: dir,
        name,
        ...version ? { version } : {},
        ...revision ? { revision } : {}
      };
    });
    const reify = (input) => gen(function* () {
      const { Arborist } = yield* promise(() => import('../../../_virtual/index.mjs').then(n => n.i));
      const add2 = input.add ?? [];
      const options = {
        ...yield* load(input.config ?? input.dir),
        ...input.update ? { preferOnline: true, noGitRevCache: true } : {},
        // Audit reports are unused here, but Arborist waits for them before completing an install.
        audit: false,
        windowsHide: true
      };
      const arborist = new Arborist({
        ...options,
        path: input.dir,
        binLinks: true,
        progress: false,
        savePrefix: "",
        ignoreScripts: true
      });
      return yield* tryPromise({
        try: () => arborist.reify({
          ...options,
          add: add2,
          update: input.update,
          save: true,
          saveType: "prod"
        }),
        catch: (cause) => new InstallFailedError({
          cause,
          add: add2,
          dir: input.dir
        })
      });
    }).pipe(
      withSpan("Npm.reify", {
        attributes: input
      })
    );
    const install = fnUntraced(function* (pkg, target, dir, update2) {
      yield* flock.acquire(`npm-install:${dir}`);
      const active = yield* current(dir);
      const name = yield* installedName(pkg, active ?? dir, target);
      if (active && !update2 && (yield* afs.existsSafe(path__default.join(active, "node_modules", name)))) {
        return yield* metadata(active, name, path__default.join(active, "node_modules", name), target);
      }
      yield* mkdir(dir);
      const startedAt = yield* currentTimeMillis;
      const root = yield* fs.realPath(dir).pipe(mapError((cause) => new InstallFailedError({ dir, cause })));
      const staging = path__default.join(root, `.staging-${startedAt}-${randomUUID()}`);
      const staged = yield* gen(function* () {
        const tree = yield* reify({ dir: staging, config: dir, add: [pkg], update: update2 });
        const installed = tree.edgesOut.values().next().value?.to;
        const installedNameValue = installed?.name ?? (yield* installedName(pkg, staging, target));
        const result = yield* metadata(
          staging,
          installedNameValue,
          installed?.path ?? path__default.join(staging, "node_modules", installedNameValue),
          target
        );
        if (!installed && !(yield* afs.isDir(result.directory)))
          return yield* new InstallFailedError({ add: [pkg], dir: staging });
        const links = process.platform === "win32" ? Array.from(tree.inventory.values()).filter(
          (node2) => node2.isLink && FSUtil.contains(staging, node2.path) && FSUtil.contains(staging, node2.realpath)
        ) : [];
        return { result, links };
      }).pipe(onError(() => remove(staging, dir).pipe(ignore)));
      if (active) {
        const activeEntry = yield* metadata(active, name, path__default.join(active, "node_modules", name), target);
        if (activeEntry.revision && activeEntry.revision === staged.result.revision) {
          yield* remove(staging, dir);
          return activeEntry;
        }
      }
      const completedAt = yield* currentTimeMillis;
      const newest = Number((yield* generations(dir)).at(-1) ?? 0);
      const generation = path__default.join(dir, String(Math.max(completedAt, newest + 1)));
      if (staged.links.length > 0) {
        const { unlink, symlink } = yield* promise(() => import('node:fs/promises'));
        yield* forEach(
          staged.links,
          (link) => tryPromise({
            try: async () => {
              await unlink(link.path);
              await symlink(path__default.join(generation, path__default.relative(staging, link.realpath)), link.path, "junction");
            },
            catch: (cause) => new InstallFailedError({ dir, cause })
          }),
          { discard: true }
        ).pipe(onError(() => remove(staging, dir).pipe(ignore)));
      }
      yield* rename(staging, generation, dir);
      return { ...staged.result, directory: path__default.join(generation, "node_modules", staged.result.name) };
    });
    const collect = fnUntraced(function* (dir) {
      const now = yield* currentTimeMillis;
      const completed = yield* generations(dir);
      const keep = new Set(completed.slice(-2));
      const entries = yield* fs.readDirectory(dir).pipe(orElseSucceed(() => []));
      yield* forEach(
        entries,
        (name) => {
          const timestamp = /^\d+(\.rejected)?$/.test(name) ? Number(name.split(".")[0]) : Number(name.match(/^\.staging-(\d+)-/)?.[1] ?? Number.NaN);
          const maximumAge = name.startsWith(".staging-") ? stagingRetention : retention;
          if (!Number.isFinite(timestamp) || keep.has(name) || now - timestamp <= maximumAge) return void_;
          return remove(path__default.join(dir, name), dir).pipe(
            catchCause((cause) => logWarning("failed to remove stale npm generation", { dir, name, cause }))
          );
        },
        { concurrency: "unbounded", discard: true }
      );
    });
    const add = fn("Npm.add")(function* (pkg) {
      const target = yield* promise(() => parse(pkg));
      const dir = directory(pkg, target);
      return yield* install(pkg, target, dir, false);
    }, scoped);
    const resolve = fn("Npm.resolve")(function* (pkg) {
      const target = yield* promise(() => parse(pkg));
      const root = directory(pkg, target);
      const generation = yield* current(root);
      const name = yield* installedName(pkg, generation ?? root, target);
      const dir = path__default.join(generation ?? root, "node_modules", name);
      if (!(yield* afs.existsSafe(dir))) return { directory: dir, name };
      return yield* metadata(generation ?? root, name, dir, target);
    });
    const check = fn("Npm.check")(function* (pkg) {
      const target = yield* promise(() => parse(pkg));
      const root = directory(pkg, target);
      if (!target)
        return yield* new InstallFailedError({
          dir: root,
          cause: new Error("Package checks only support registry and Git package specs")
        });
      if (!target.mutable) return false;
      const generation = yield* current(root);
      const name = yield* installedName(pkg, generation ?? root, target);
      const installed = generation ? yield* installedRevision(generation, name, target) : void 0;
      if (!installed)
        return yield* new InstallFailedError({ dir: root, cause: new Error(`Package is not installed: ${pkg}`) });
      const { manifest, resolve: resolve2 } = yield* promise(() => import('../../../_virtual/index2.mjs').then(n => n.i));
      const options = {
        ...yield* load(root),
        preferOnline: true,
        noGitRevCache: true,
        ignoreScripts: true,
        // Pacote spawns Git directly rather than through AppProcess.
        windowsHide: true
      };
      const available = yield* tryPromise({
        try: async () => target.type === "git" ? gitRevision(await resolve2(pkg, options)) : (await manifest(pkg, options)).version,
        catch: (cause) => new InstallFailedError({ dir: root, cause })
      });
      if (!available)
        return yield* new InstallFailedError({ dir: root, cause: new Error(`Package revision not found: ${pkg}`) });
      return installed !== available;
    });
    const update = fn("Npm.update")(function* (pkg) {
      const target = yield* promise(() => parse(pkg));
      const dir = directory(pkg, target);
      if (!target)
        return yield* new InstallFailedError({
          dir,
          cause: new Error("Package updates only support registry and Git package specs")
        });
      if (!target.mutable) return yield* add(pkg);
      const installed = yield* install(pkg, target, dir, true);
      yield* collect(dir);
      return installed;
    }, scoped);
    const follows = fn("Npm.follows")(function* (pkg) {
      const target = yield* promise(() => parse(pkg));
      if (target?.type !== "git" || !target.ref) return target?.follows ?? false;
      const root = directory(pkg, target);
      const { GitFetcher } = yield* promise(() => import('../../../_virtual/index2.mjs').then(n => n.i));
      const fetcher = new GitFetcher(pkg, { ...yield* load(root), ignoreScripts: true, windowsHide: true });
      yield* tryPromise({
        try: () => fetcher.resolve(),
        catch: (cause) => new InstallFailedError({ dir: root, cause })
      });
      return fetcher.resolvedRef?.type === "branch";
    });
    const reject = fn("Npm.reject")(function* (pkg, version) {
      const target = yield* promise(() => parse(pkg));
      const dir = directory(pkg, target);
      yield* flock.acquire(`npm-install:${dir}`);
      const completed = yield* generations(dir);
      const newest = completed.at(-1);
      if (completed.length < 2 || !newest) return false;
      const root = path__default.join(dir, newest);
      const name = yield* installedName(pkg, root, target);
      if ((yield* metadata(root, name, path__default.join(root, "node_modules", name), target)).version !== version) return false;
      yield* fs.writeFileString(path__default.join(dir, `${newest}.rejected`), "").pipe(mapError((cause) => new InstallFailedError({ dir, cause })));
      return true;
    }, scoped);
    const which = fn("Npm.which")(function* (pkg, bin) {
      const target = yield* promise(() => parse(pkg));
      const root = directory(pkg, target);
      const pick = fnUntraced(function* (dir) {
        const binDir = path__default.join(dir, "node_modules", ".bin");
        const files = yield* fs.readDirectory(binDir).pipe(orElseSucceed(() => []));
        if (files.length === 0) return none();
        if (bin) return files.includes(bin) ? some(path__default.join(binDir, bin)) : none();
        if (files.length === 1) return some(path__default.join(binDir, files[0]));
        const packageName = target?.name ?? pkg;
        const pkgJson = yield* afs.readJson(path__default.join(dir, "node_modules", packageName, "package.json")).pipe(option);
        if (isSome(pkgJson)) {
          const parsed = pkgJson.value;
          if (parsed?.bin) {
            const unscoped = packageName.startsWith("@") ? packageName.split("/")[1] : packageName;
            const parsedBin = parsed.bin;
            if (typeof parsedBin === "string") return some(path__default.join(binDir, unscoped));
            const keys = Object.keys(parsedBin);
            const selected = parsedBin[unscoped] ? unscoped : keys[0];
            return selected ? some(path__default.join(binDir, selected)) : none();
          }
        }
        return some(path__default.join(binDir, files[0]));
      });
      return getOrUndefined(
        yield* gen(function* () {
          const generation = yield* current(root);
          const selected = generation ? yield* pick(generation) : none();
          if (isSome(selected)) return selected;
          yield* add(pkg);
          const installed = yield* current(root);
          if (!installed) return none();
          return yield* pick(installed);
        }).pipe(
          scoped,
          orElseSucceed(() => none())
        )
      );
    });
    return Service.of({
      add,
      resolve,
      check,
      update,
      follows,
      reject,
      which
    });
  })
);
const unsupported = (what, pkg) => fail(
  new InstallFailedError({
    add: [pkg],
    dir: "",
    cause: new Error(`${what} is not supported in this runtime`)
  })
);
const unsupportedService = Service.of({
  add: (pkg) => unsupported("Npm.add", pkg),
  resolve: (name) => succeed({ directory: "", name }),
  check: () => succeed(false),
  update: (pkg) => unsupported("Npm.update", pkg),
  follows: () => succeed(false),
  reject: () => succeed(false),
  which: () => undefined_
});
succeed$1(Service, unsupportedService);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [FSUtil.node, node$1, filesystem, EffectFlock.node]
});
function gitRevision(resolved) {
  return resolved?.match(/#([a-f0-9]{40}|[a-f0-9]{64})(?=::|$)/i)?.[1];
}
function isCommit(value) {
  return /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(value ?? "");
}

export { InstallFailedError, Service, isInstallablePackage, node, sanitize, unsupportedService };
