import * as ConfigDiscovery from "./discovery.mjs";
import os__default from 'os';
import path__default from 'path';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { Service } from '../../../util/src/global.mjs';
import { Service as Service$1 } from '../location.mjs';
import { ID } from '../project.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { fn, forEach, orDie, gen, map, orElseSucceed, succeed, filter, try as try_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const names = ["opencode.json", "opencode.jsonc"];
function systemDirectory(platform = process.platform, env = process.env) {
  if (platform === "darwin") return AbsolutePath.make("/Library/Application Support/opencode");
  if (platform === "win32") return AbsolutePath.make(path__default.join(env.ProgramData || "C:\\ProgramData", "opencode"));
  return AbsolutePath.make("/etc/opencode");
}
function preferencePaths(user) {
  return [
    AbsolutePath.make(path__default.join("/Library/Managed Preferences", user, "ai.opencode.managed.plist")),
    AbsolutePath.make("/Library/Managed Preferences/ai.opencode.managed.plist")
  ];
}
const preferenceMetadata = /* @__PURE__ */ new Set([
  "PayloadDisplayName",
  "PayloadIdentifier",
  "PayloadType",
  "PayloadUUID",
  "PayloadVersion",
  "_manualProfile"
]);
function stripPreferenceMetadata(json) {
  const parsed = JSON.parse(json);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json;
  return JSON.stringify(Object.fromEntries(Object.entries(parsed).filter(([key]) => !preferenceMetadata.has(key))));
}
const overlay = fn("ConfigDiscovery.overlay")(function* (options) {
  const fs = yield* FSUtil.Service;
  const global$1 = yield* Service;
  const location$1 = yield* Service$1;
  if (options?.global === false || options?.project === false || location$1.project.id === ID.global) return;
  const directory = AbsolutePath.make(path__default.join(global$1.config, "project", location$1.project.id));
  return { path: directory, present: yield* fs.isDir(directory) };
});
const discover = fn("ConfigDiscovery.discover")(function* (options) {
  const fs = yield* FSUtil.Service;
  const global$1 = yield* Service;
  const location$1 = yield* Service$1;
  const system = (() => {
    if (options?.system === false) return;
    if (typeof options?.system === "string") return AbsolutePath.make(path__default.resolve(options.system));
    return systemDirectory();
  })();
  const globalDirectory = AbsolutePath.make(global$1.config);
  const globalAgentsDirectory = AbsolutePath.make(path__default.join(global$1.home, ".agents"));
  const globalClaudeDirectory = AbsolutePath.make(path__default.join(global$1.home, ".claude"));
  const configDirectories = [...system ? [system] : [], globalDirectory];
  const globalRoots = yield* forEach(
    [...configDirectories, globalClaudeDirectory, globalAgentsDirectory],
    (item) => fs.resolve(item),
    { concurrency: "unbounded" }
  );
  const current = yield* fs.resolve(location$1.directory);
  const directories = globalRoots.slice(0, configDirectories.length).includes(current) || options?.project === false ? [] : yield* fs.up({ targets: ["."], start: location$1.directory }).pipe(orDie);
  const candidates = [".claude", ".agents", ".opencode", ...names.toReversed()];
  const discovered = yield* forEach(
    directories,
    (directory) => gen(function* () {
      const parent = directory === location$1.directory ? current : yield* fs.resolve(directory);
      const entries = yield* fs.readDirectory(parent).pipe(
        map((list) => new Set(list.map((entry) => entry.toLowerCase()))),
        orElseSucceed(() => void 0)
      );
      return yield* forEach(
        candidates,
        (name) => {
          const item = AbsolutePath.make(path__default.join(directory, name));
          if (entries && !entries.has(name.toLowerCase())) {
            return succeed({ item, resolved: path__default.resolve(parent, name), missing: true });
          }
          return fs.resolve(path__default.join(parent, name)).pipe(map((resolved) => ({ item, resolved, missing: false })));
        },
        { concurrency: "unbounded" }
      );
    }),
    { concurrency: "unbounded" }
  ).pipe(
    map((items) => items.flat()),
    orDie
  );
  const globalEnabled = options?.global !== false;
  const globalFiles = yield* forEach(
    configDirectories.flatMap((directory) => names.map((name) => path__default.join(directory, name))),
    (file) => fs.resolve(file),
    { concurrency: "unbounded" }
  );
  const visibleEntries = discovered.filter(
    (entry) => globalEnabled ? !globalRoots.includes(entry.resolved) && !globalFiles.includes(entry.resolved) : !globalRoots.some((root) => entry.resolved === root || entry.resolved.startsWith(root + path__default.sep))
  );
  const visible = visibleEntries.map((entry) => entry.item);
  const preferences = globalEnabled && (options?.system ?? true) === true && process.platform === "darwin" ? (yield* filter(
    preferencePaths(yield* try_(() => os__default.userInfo().username).pipe(orElseSucceed(() => "user"))),
    fs.isFile
  )).at(0) : void 0;
  return {
    system: globalEnabled && system ? { path: system, present: yield* fs.isDir(system) } : void 0,
    preferences,
    global: globalEnabled ? globalDirectory : void 0,
    explicit: options?.file ? AbsolutePath.make(path__default.resolve(options.file)) : void 0,
    direct: visible.filter((item) => ![".agents", ".claude", ".opencode"].includes(path__default.basename(item))).toReversed(),
    project: yield* forEach(
      visibleEntries.filter((entry) => path__default.basename(entry.item) === ".opencode").toReversed(),
      (entry) => entry.missing ? succeed({ path: entry.item, present: false }) : fs.isDir(entry.item).pipe(map((present) => ({ path: entry.item, present }))),
      { concurrency: "unbounded" }
    ),
    claude: options?.claude === false ? [] : [
      .../* @__PURE__ */ new Set([
        ...globalEnabled ? [globalClaudeDirectory] : [],
        ...visible.filter((item) => path__default.basename(item) === ".claude").toReversed()
      ])
    ],
    agents: [
      .../* @__PURE__ */ new Set([
        ...globalEnabled ? [globalAgentsDirectory] : [],
        ...visible.filter((item) => path__default.basename(item) === ".agents").toReversed()
      ])
    ]
  };
});

export { discover, names, overlay, preferencePaths, stripPreferenceMetadata, systemDirectory };
