import * as Skill from "./skill.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { FSUtil } from '../../util/src/fs-util.mjs';
import path__default from 'path';
import { Event, ID as ID$1, Name as Name$1, Info as Info$1, Source as Source$1, DirectorySource as DirectorySource$1, UrlSource as UrlSource$1 } from '../../schema/src/skill.mjs';
import { node as node$1, Service as Service$1 } from './bus.mjs';
import { evaluate } from './permission/policy.mjs';
import { create, changes } from './state.mjs';
import { isSafeRelativePath, isSafeSegment } from './skill/discovery.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, asVoid, isEffect, fn } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$2 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { TaggedError, String, Union, TaggedStruct, Literals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { nominal } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Brand.mjs';

const DirectorySource = DirectorySource$1;
const UrlSource = UrlSource$1;
const Source = Source$1;
const Info = Info$1;
const ID = ID$1;
const Name = Name$1;
class NotFoundError extends TaggedError()("Skill.NotFoundError", {
  skill: String
}) {
}
class FileNotFoundError extends TaggedError()("Skill.FileNotFoundError", {
  skill: String,
  file: String
}) {
}
const LoadReason = Union([
  /** The server failed or couldn't be reached. */
  TaggedStruct("Unavailable", { file: String, detail: String }),
  /** The file the server served doesn't match what it listed. */
  TaggedStruct("Mismatch", {
    file: String,
    check: Literals(["unlisted", "size", "digest", "frontmatter"]),
    detail: String
  }),
  /** The server didn't confirm a skill named by address. */
  TaggedStruct("NotConfirmed", { server: String, uri: String, detail: String })
]);
class LoadError extends TaggedError()("Skill.LoadError", {
  skill: String,
  reason: LoadReason
}) {
  get message() {
    switch (this.reason._tag) {
      case "Unavailable":
        return `Failed to load ${this.reason.file} of skill ${this.skill}: ${this.reason.detail}`;
      case "Mismatch":
        return `Failed to load ${this.reason.file} of skill ${this.skill}: ${this.reason.detail}`;
      case "NotConfirmed":
        return `MCP server "${this.reason.server}" did not confirm ${this.reason.uri}: ${this.reason.detail}`;
    }
  }
}
const available = (skills, policy) => skills.filter((skill) => evaluate(policy, "skill", skill.id).effect !== "deny");
const uri = (id, file) => file ? `skill://${id}/${file}` : `skill://${id}`;
const isUri = (value) => value.startsWith("skill://");
const locate = (skill) => isUri(skill.path) ? { _tag: "virtual" } : { _tag: "disk", directory: path__default.dirname(skill.path) };
const FilePath = nominal();
const manifest = FilePath("SKILL.md");
const parseFilePath = (value) => isSafeRelativePath(value) ? FilePath(value) : void 0;
const parseAddress = (value) => {
  if (!isUri(value)) return void 0;
  const trimmed = value.slice("skill://".length).replace(/\/+$/, "");
  const slash = trimmed.indexOf("/");
  const id = slash === -1 ? trimmed : trimmed.slice(0, slash);
  if (!isSafeSegment(id)) return void 0;
  if (slash === -1) return { id: ID.make(id), uri: uri(id) };
  const file = parseFilePath(trimmed.slice(slash + 1));
  return file && { id: ID.make(id), file, uri: uri(id, file) };
};
const toModelOutput = (skill, files) => {
  const location = locate(skill);
  const directory = location._tag === "virtual" ? uri(skill.id) : location.directory;
  return [
    `<skill_content name="${skill.name}">`,
    `# Skill: ${skill.name}`,
    "",
    skill.content.trim(),
    "",
    `Base directory for this skill: ${directory}`,
    "Relative paths in this skill (e.g., scripts/, reference/) are relative to this base directory.",
    "Note: file list is sampled.",
    "",
    "<skill_files>",
    ...files.map((file) => `<file>${file}</file>`),
    "</skill_files>",
    "</skill_content>"
  ].join("\n");
};
const prepare = fn("Skill.prepare")(function* (fs, skill, virtualFiles) {
  const location = locate(skill);
  if (location._tag === "virtual") {
    const directory2 = uri(skill.id);
    const files2 = (virtualFiles ?? []).filter((file) => file !== manifest).toSorted().slice(0, 10).map((file) => uri(skill.id, file));
    return {
      directory: directory2,
      output: toModelOutput(skill, files2)
    };
  }
  const directory = location.directory;
  const files = path__default.basename(skill.path) === "SKILL.md" ? (yield* fs.scan("**/*", {
    cwd: directory,
    absolute: true,
    include: "file",
    dot: true,
    ignore: FSUtil.ignoreGlobs
  })).filter((file) => path__default.basename(file) !== "SKILL.md").toSorted().slice(0, 10) : [];
  return {
    directory,
    output: toModelOutput(skill, files)
  };
});
class Service extends Service$2()("@opencode/Skill") {
}
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$1;
    const state = create({
      name: "skill",
      initial: () => ({ entries: /* @__PURE__ */ new Map(), resolvers: [] }),
      editor: (editor) => ({
        list: () => Array.from(editor.entries.values(), (entry) => entry.info),
        get: (id) => editor.entries.get(ID.make(id))?.info,
        add: (skill, files, origin) => {
          const content2 = skill.content;
          editor.entries.set(skill.id, {
            info: { ...skill, content: typeof content2 === "string" ? content2 : "" },
            ...typeof content2 === "string" ? {} : { load: content2 },
            // Files are named by whoever adds the skill, so unsafe paths are dropped here.
            files: new Map(
              Object.entries(files ?? {}).flatMap(([file, value]) => {
                const parsed = parseFilePath(file);
                return parsed && parsed !== manifest ? [[parsed, value]] : [];
              }).toSorted(([a], [b]) => a.localeCompare(b))
            ),
            origin
          });
        },
        update: (id, update) => {
          const key = ID.make(id);
          const entry = editor.entries.get(key);
          if (!entry) return;
          update(entry.info);
          entry.info.id = key;
        },
        remove: (id) => {
          editor.entries.delete(ID.make(id));
        },
        resolve: (resolver) => {
          editor.resolvers.push(resolver);
        }
      }),
      notify: changes(
        (data) => Array.from(data.entries.values(), (entry) => [
          entry.info,
          Array.from(entry.files, ([file, value]) => [file, isEffect(value) ? null : value])
        ]),
        () => bus.publish(Event.Updated, {}).pipe(asVoid)
      )
    });
    const content = fn("Skill.content")(function* (id) {
      const entry = state.get().entries.get(id);
      if (!entry) return "";
      if (!entry.load || entry.info.content) return entry.info.content;
      return yield* entry.load;
    });
    return Service.of({
      transform: state.transform,
      reload: state.reload,
      get: fn("Skill.get")(function* (id) {
        return state.get().entries.get(id)?.info;
      }),
      content,
      files: fn("Skill.files")(function* (id) {
        const entry = state.get().entries.get(id);
        return entry && Array.from(entry.files.keys());
      }),
      read: fn("Skill.read")(function* (id, file) {
        const entry = state.get().entries.get(id);
        if (!entry) return yield* new NotFoundError({ skill: id });
        const value = file === manifest ? yield* content(id) : entry.files.get(file);
        if (value === void 0) return yield* new FileNotFoundError({ skill: id, file });
        const loaded = typeof value === "string" || value instanceof Uint8Array ? value : yield* value;
        return typeof loaded === "string" ? new TextEncoder().encode(loaded) : loaded;
      }),
      list: fn("Skill.list")(function* () {
        return Array.from(state.get().entries.values(), (entry) => entry.info);
      }),
      resolve: fn("Skill.resolve")(function* (id) {
        const known = state.get().entries.get(ID.make(id));
        if (known) return known.info;
        for (const resolver of state.get().resolvers) {
          const found = yield* resolver(id);
          if (found) return state.get().entries.get(found)?.info;
        }
        return void 0;
      }),
      approval: fn("Skill.approval")(function* (id) {
        const origin = state.get().entries.get(id)?.origin;
        if (!origin) return { resources: [id], save: [id] };
        const versioned = `${id}@${origin.version}`;
        return { resources: [id, versioned], save: [versioned] };
      }),
      instructions: fn("Skill.instructions")(function* (id) {
        const body = yield* content(id);
        const origin = state.get().entries.get(id)?.origin;
        if (!origin) return body;
        return `This skill comes from MCP server "${origin.server}", not from this machine.

${body}`;
      })
    });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1]
});

export { DirectorySource, Event, FileNotFoundError, ID, Info, LoadError, LoadReason, Name, NotFoundError, Service, Source, UrlSource, available, isUri, locate, manifest, node, parseAddress, parseFilePath, prepare, toModelOutput, uri };
