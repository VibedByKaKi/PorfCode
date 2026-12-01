import * as Artifact from "./artifact.mjs";
import { randomUUID } from 'node:crypto';
import fs__default from 'node:fs/promises';
import path__default from 'node:path';
import { m as mimeTypesExports } from '../../../_virtual/index6.mjs';
import { Event, Info, Content, ID, Provider, ProviderID } from '../../schema/src/artifact.mjs';
export { Capability, CreateInput, UpdateInput } from '../../schema/src/artifact.mjs';
import { node as node$3, Service as Service$3 } from '../../util/src/global.mjs';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { node as node$1, Service as Service$1 } from './bus.mjs';
import { node as node$2, Service as Service$2 } from './flag.mjs';
import { node as node$4, Service as Service$4, scanAll } from './kv.mjs';
import { node as node$5, Service as Service$5 } from './location.mjs';
import { detect } from './mime.mjs';
import { node as node$6, Service as Service$6 } from './session.mjs';
import { create, changes } from './state.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, asVoid, fn, promise, mapError, flatMap, succeed, fail, as, void as void_, map, tryPromise } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { currentTimeMillis } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { Service as Service$7 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { TaggedError, String, optional, Defect, encodeSync, Struct, decodeUnknownOption } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { isSome, getOrUndefined } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const LocalProviderID = ProviderID.make("local");
const ItemPrefix = "artifact:item:";
class DisabledError extends TaggedError()("Artifact.DisabledError", {}) {
  get message() {
    return "Artifacts are disabled; set experimental.artifacts in config";
  }
}
class NotFoundError extends TaggedError()("Artifact.NotFoundError", {
  artifactID: ID
}) {
  get message() {
    return `Artifact not found: ${this.artifactID}`;
  }
}
class FileMissingError extends TaggedError()("Artifact.FileMissingError", {
  artifactID: ID,
  path: String
}) {
  get message() {
    return `Artifact file not found: ${this.path}`;
  }
}
class ProviderNotFoundError extends TaggedError()(
  "Artifact.ProviderNotFoundError",
  {
    providerID: ProviderID
  }
) {
  get message() {
    return `Artifact provider not found: ${this.providerID}`;
  }
}
class InvalidError extends TaggedError()("Artifact.InvalidError", {
  reason: String,
  field: optional(String)
}) {
  get message() {
    return this.reason;
  }
}
class ProviderError extends TaggedError()("Artifact.ProviderError", {
  providerID: ProviderID,
  cause: Defect()
}) {
  get message() {
    return this.cause instanceof Error && this.cause.message ? `Artifact provider ${this.providerID} failed: ${this.cause.message}` : `Artifact provider ${this.providerID} failed`;
  }
}
class Service extends Service$7()("@opencode/Artifact") {
}
const StoredRecord = Struct({
  info: Info,
  directory: String,
  projectID: String
});
const decodeStoredRecord = decodeUnknownOption(StoredRecord);
const encodeStoredRecord = encodeSync(StoredRecord);
const encoder = new TextEncoder();
const locate = (kv, id) => kv.get(ItemPrefix + id).pipe(
  map((stored) => {
    if (stored === void 0) return void 0;
    const decoded = decodeStoredRecord(stored);
    return isSome(decoded) ? decoded.value.directory : void 0;
  })
);
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$1;
    const flags = yield* Service$2;
    const global$1 = yield* Service$3;
    const kv = yield* Service$4;
    const location$1 = yield* Service$5;
    const sessions = yield* Service$6;
    const rootDir = path__default.join(global$1.data, "artifacts");
    const itemDir = (id) => path__default.join(rootDir, id);
    const requireRecord = (id) => loadProjectRecord(kv, id, location$1.project.id).pipe(
      flatMap(
        (existing) => existing ? succeed(existing) : fail(new NotFoundError({ artifactID: id }))
      )
    );
    const localProvider = {
      id: LocalProviderID,
      name: "Local",
      capabilities: ["static"],
      prompt: "Artifacts are served as HTML by this OpenCode server. Only people who can reach this server can open them.",
      create: (input) => replaceDirectoryFiles(itemDir(input.id), input.files).pipe(as({ url: viewURL(input.id) })),
      read: (id) => readDirectoryFiles(itemDir(id)),
      update: (id, input) => replaceDirectoryFiles(itemDir(id), input.files).pipe(as({ url: viewURL(id) })),
      delete: (id) => promise(() => fs__default.rm(itemDir(id), { recursive: true, force: true }))
    };
    const snapshotProviders = (data) => Array.from(data.providers.values(), (provider) => ({
      id: provider.id,
      name: provider.name,
      capabilities: provider.capabilities,
      selection: data.selection
    })).toSorted((a, b) => a.id.localeCompare(b.id));
    const state = create({
      initial: () => ({
        providers: /* @__PURE__ */ new Map([[LocalProviderID, localProvider]])
      }),
      editor: (draft) => ({
        add: (provider) => {
          draft.providers.set(provider.id, provider);
        },
        remove: (id) => {
          if (id === LocalProviderID) return;
          draft.providers.delete(id);
          if (draft.selection === id) draft.selection = void 0;
        },
        default: {
          get: () => draft.selection,
          set: (providerID) => {
            draft.selection = providerID;
          }
        }
      }),
      notify: changes(snapshotProviders, () => bus.publish(Event.Updated, {}).pipe(asVoid))
    });
    const isEnabled = fn("Artifact.enabled")(() => flags.enabled("artifacts"));
    const requireEnabled = () => isEnabled().pipe(flatMap((on) => on ? void_ : fail(new DisabledError())));
    const activeDefaultID = () => {
      const data = state.get();
      return data.selection && data.providers.has(data.selection) ? data.selection : LocalProviderID;
    };
    const resolveProvider = (requested) => {
      const data = state.get();
      const target = requested ?? activeDefaultID();
      const found = data.providers.get(target);
      return found ? succeed(found) : fail(new ProviderNotFoundError({ providerID: target }));
    };
    const checkSession = (sessionID) => sessionID === void 0 ? void_ : sessions.get(sessionID).pipe(asVoid);
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      enabled: isEnabled,
      providers: fn("Artifact.providers")(function* () {
        yield* requireEnabled();
        const defaultID = activeDefaultID();
        return Array.from(
          state.get().providers.values(),
          (provider) => Provider.make({
            id: provider.id,
            name: provider.name,
            capabilities: [...provider.capabilities],
            default: provider.id === defaultID
          })
        ).toSorted((a, b) => Number(b.default) - Number(a.default) || a.name.localeCompare(b.name));
      }),
      prompts: fn("Artifact.prompts")(function* () {
        const defaultID = activeDefaultID();
        const defaultProvider = state.get().providers.get(defaultID) ?? localProvider;
        const others = Array.from(state.get().providers.values()).filter((item) => item.id !== defaultProvider.id).toSorted((a, b) => a.name.localeCompare(b.name)).map((item) => ({ id: item.id, name: item.name, capabilities: item.capabilities }));
        return {
          defaultProvider: {
            id: defaultProvider.id,
            name: defaultProvider.name,
            capabilities: defaultProvider.capabilities,
            prompt: defaultProvider.prompt
          },
          others
        };
      }),
      list: fn("Artifact.list")(function* (filter) {
        yield* requireEnabled();
        if (filter?.sessionID !== void 0) yield* checkSession(filter.sessionID);
        const items = yield* scanProjectInfos(kv, location$1.project.id);
        return items.filter(
          (item) => (filter?.sessionID === void 0 || item.sessionID === filter.sessionID) && (filter?.provider === void 0 || item.provider === filter.provider)
        ).toSorted((a, b) => b.time.updated - a.time.updated || b.id.localeCompare(a.id));
      }),
      create: fn("Artifact.create")(function* (input) {
        yield* requireEnabled();
        yield* checkSession(input.sessionID);
        const title = input.title.trim();
        if (!title) return yield* new InvalidError({ reason: "Artifact title must not be empty", field: "title" });
        const files = yield* normalizeFiles(encodeStringFiles(input.files));
        const entry = yield* resolveEntry(files, input.entry);
        const provider = yield* resolveProvider(input.provider);
        const id = ID.create();
        const now = yield* currentTimeMillis;
        const created = yield* provider.create({ id, title, entry, files, sessionID: input.sessionID }).pipe(mapError((cause) => new ProviderError({ providerID: provider.id, cause })));
        const info = Info.make({
          id,
          provider: provider.id,
          ...input.sessionID === void 0 ? {} : { sessionID: input.sessionID },
          title,
          entry,
          url: created.url ?? viewURL(id),
          time: { created: now, updated: now }
        });
        yield* kv.set(
          ItemPrefix + id,
          encodeStoredRecord({
            info,
            directory: location$1.directory,
            projectID: location$1.project.id
          })
        );
        return info;
      }),
      info: fn("Artifact.info")(function* (id) {
        yield* requireEnabled();
        const existing = yield* requireRecord(id);
        return existing.info;
      }),
      get: fn("Artifact.get")(function* (id) {
        yield* requireEnabled();
        const existing = yield* requireRecord(id);
        const provider = yield* resolveProvider(existing.info.provider);
        const raw = yield* provider.read(id).pipe(mapError((cause) => new ProviderError({ providerID: provider.id, cause })));
        return Content.make({
          info: existing.info,
          files: decodeReadFiles(raw)
        });
      }),
      update: fn("Artifact.update")(function* (id, input) {
        yield* requireEnabled();
        yield* checkSession(input.sessionID);
        const existing = yield* requireRecord(id);
        const title = input.title === void 0 ? existing.info.title : input.title.trim();
        if (!title) return yield* new InvalidError({ reason: "Artifact title must not be empty", field: "title" });
        const files = yield* normalizeFiles(encodeStringFiles(input.files));
        const entry = yield* resolveEntry(
          files,
          input.entry ?? (files[existing.info.entry] ? existing.info.entry : void 0)
        );
        const provider = yield* resolveProvider(existing.info.provider);
        const now = yield* currentTimeMillis;
        const sessionID = input.sessionID ?? existing.info.sessionID;
        const updated = yield* provider.update(id, { title, entry, files, sessionID }).pipe(mapError((cause) => new ProviderError({ providerID: provider.id, cause })));
        const info = Info.make({
          id,
          provider: existing.info.provider,
          ...sessionID === void 0 ? {} : { sessionID },
          title,
          entry,
          url: updated.url ?? existing.info.url,
          time: { created: existing.info.time.created, updated: now }
        });
        yield* kv.set(
          ItemPrefix + id,
          encodeStoredRecord({
            info,
            directory: existing.directory,
            projectID: existing.projectID
          })
        );
        return info;
      }),
      remove: fn("Artifact.remove")(function* (id) {
        yield* requireEnabled();
        const existing = yield* requireRecord(id);
        const provider = state.get().providers.get(existing.info.provider);
        if (provider) {
          yield* provider.delete(id).pipe(mapError((cause) => new ProviderError({ providerID: provider.id, cause })));
        }
        yield* kv.remove(ItemPrefix + id);
      }),
      readLocalFile: fn("Artifact.readLocalFile")(function* (id, subpath) {
        yield* requireEnabled();
        const existing = yield* requireRecord(id);
        if (existing.info.provider !== LocalProviderID) {
          return yield* new InvalidError({
            reason: `Artifact ${id} is hosted by provider "${existing.info.provider}", not the local server`,
            field: "artifactID"
          });
        }
        const requested = subpath?.trim() ? yield* normalizePath(subpath) : existing.info.entry;
        const target = path__default.join(itemDir(id), ...requested.split("/"));
        const exists = yield* promise(
          () => fs__default.stat(target).then((stat) => stat.isFile()).catch(() => false)
        );
        if (!exists) return yield* new FileMissingError({ artifactID: id, path: requested });
        const bytes = yield* promise(() => fs__default.readFile(target).then((buf) => new Uint8Array(buf)));
        return { bytes, mime: detectFileMime(requested, bytes) };
      })
    });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, node$4, node$5, node$6]
});
function encodeStringFiles(files) {
  return Object.fromEntries(Object.entries(files).map(([filePath, content]) => [filePath, encoder.encode(content)]));
}
function decodeReadFiles(files) {
  const decoder = new TextDecoder();
  return Object.fromEntries(Object.entries(files).map(([filePath, bytes]) => [filePath, decoder.decode(bytes)]));
}
function detectFileMime(filePath, bytes) {
  const byName = mimeTypesExports.lookup(filePath);
  if (typeof byName === "string") {
    return byName.startsWith("text/") || byName === "application/javascript" || byName === "application/json" ? `${byName}; charset=utf-8` : byName;
  }
  return detect(bytes);
}
function normalizePath(raw) {
  const trimmed = raw.replaceAll("\\", "/").replace(/^(?:\.\/)+/u, "").replace(/^\/+/u, "");
  if (!trimmed || trimmed.includes("\0")) {
    return fail(
      new InvalidError({ reason: `Invalid artifact file path: ${JSON.stringify(raw)}`, field: "files" })
    );
  }
  const segments = trimmed.split("/");
  if (segments.some((part) => !part || part === "." || part === "..")) {
    return fail(
      new InvalidError({ reason: `Artifact file path must stay relative: ${JSON.stringify(raw)}`, field: "files" })
    );
  }
  return succeed(segments.join("/"));
}
function normalizeFiles(files) {
  return gen(function* () {
    const entries = Object.entries(files);
    if (entries.length === 0) {
      return yield* new InvalidError({ reason: "Artifact must include at least one file", field: "files" });
    }
    const normalized = /* @__PURE__ */ new Map();
    for (const [rawPath, content] of entries) {
      const clean = yield* normalizePath(rawPath);
      normalized.set(clean, content);
    }
    return Object.fromEntries(normalized);
  });
}
function resolveEntry(files, requested) {
  if (requested !== void 0) {
    return normalizePath(requested).pipe(
      flatMap(
        (clean) => files[clean] !== void 0 ? succeed(clean) : fail(new InvalidError({ reason: `Entry file not found in files: ${clean}`, field: "entry" }))
      )
    );
  }
  if (files["index.html"] !== void 0) return succeed("index.html");
  if (files["index.md"] !== void 0) return succeed("index.md");
  const keys = Object.keys(files);
  if (keys.length === 1 && keys[0] !== void 0) return succeed(keys[0]);
  return fail(
    new InvalidError({
      reason: 'Include "index.html" or "index.md", or specify "entry" when publishing multiple files',
      field: "entry"
    })
  );
}
function viewURL(id) {
  return `/api/experimental/artifacts/${encodeURIComponent(id)}/view/`;
}
function loadProjectRecord(kv, id, projectID) {
  return kv.get(ItemPrefix + id).pipe(
    map((stored) => {
      if (stored === void 0) return void 0;
      const decoded = getOrUndefined(decodeStoredRecord(stored));
      return decoded?.projectID === projectID ? decoded : void 0;
    })
  );
}
function scanProjectInfos(kv, projectID) {
  return scanAll(kv, ItemPrefix, 500).pipe(
    map(
      (entries) => entries.flatMap((entry) => {
        const decoded = decodeStoredRecord(entry.value);
        return isSome(decoded) && decoded.value.projectID === projectID ? [decoded.value.info] : [];
      })
    )
  );
}
function replaceDirectoryFiles(baseDir, files) {
  return tryPromise(async () => {
    const parent = path__default.dirname(baseDir);
    await fs__default.mkdir(parent, { recursive: true });
    const nonce = randomUUID();
    const staging = `${baseDir}.staging-${nonce}`;
    const backup = `${baseDir}.backup-${nonce}`;
    try {
      await fs__default.mkdir(staging, { recursive: true });
      await Promise.all(
        Object.entries(files).map(async ([rel, bytes]) => {
          const dest = path__default.join(staging, ...rel.split("/"));
          await fs__default.mkdir(path__default.dirname(dest), { recursive: true });
          await fs__default.writeFile(dest, bytes);
        })
      );
      const hadExisting = await fs__default.stat(baseDir).then(() => true).catch(() => false);
      if (hadExisting) await fs__default.rename(baseDir, backup);
      try {
        await fs__default.rename(staging, baseDir);
      } catch (err) {
        if (hadExisting) await fs__default.rename(backup, baseDir).catch(() => void 0);
        throw err;
      }
      if (hadExisting) await fs__default.rm(backup, { recursive: true, force: true }).catch(() => void 0);
    } catch (err) {
      await fs__default.rm(staging, { recursive: true, force: true }).catch(() => void 0);
      throw err;
    }
  });
}
function readDirectoryFiles(baseDir) {
  return promise(async () => {
    const out = {};
    const walk = async (current, prefix) => {
      const entries = await fs__default.readdir(current, { withFileTypes: true }).catch(() => []);
      await Promise.all(
        entries.map(async (entry) => {
          const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
          const full = path__default.join(current, entry.name);
          if (entry.isDirectory()) return walk(full, rel);
          if (entry.isFile()) out[rel] = new Uint8Array(await fs__default.readFile(full));
        })
      );
    };
    await walk(baseDir, "");
    return out;
  });
}

export { Content, DisabledError, Event, FileMissingError, ID, Info, InvalidError, LocalProviderID, NotFoundError, Provider, ProviderError, ProviderID, ProviderNotFoundError, Service, locate, node };
