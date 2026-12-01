import * as InstructionDiscovery from "./instruction-discovery.mjs";
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { createPatch } from '../../../node_modules/.bun/diff@8.0.4/node_modules/diff/libesm/patch/create.mjs';
import { node as node$1, Service as Service$2, ephemeral } from './bus.mjs';
import { unavailable, removed, make, Key, diffByKey } from './instructions/index.mjs';
import { create } from './state.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, asVoid, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { toCodecJson, Class, String, Array as ArraySchema, Struct, optional, Boolean } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class File extends Class("InstructionDiscovery.File")({
  // An absolute file path, or the URL of a configured remote instruction.
  path: String,
  content: String
}) {
}
const Files = ArraySchema(File);
const key = Key.make("core/instructions");
const Event = {
  Updated: ephemeral({ type: "instruction-discovery.updated", schema: {} })
};
Struct({
  project: optional(Boolean),
  global: optional(Boolean),
  claude: optional(Boolean)
});
class Service extends Service$1()("@opencode/InstructionDiscovery") {
}
const layer = (options) => effect(
  Service,
  gen(function* () {
    const bus = yield* Service$2;
    const state = create({
      name: "instruction-discovery",
      initial: () => ({ files: /* @__PURE__ */ new Map(), available: true }),
      editor: (editor) => ({
        list: () => Array.from(editor.files.values()),
        add: (file) => editor.files.set(file.path, new File(file)),
        update: (path, update) => {
          const current = editor.files.get(path);
          if (!current) return;
          update(current);
          current.path = path;
        },
        remove: (path) => editor.files.delete(path),
        unavailable: () => {
          editor.available = false;
        }
      }),
      notify: () => bus.publish(Event.Updated, {}).pipe(asVoid)
    });
    const source = (value) => make({
      key,
      codec: toCodecJson(Files),
      read: succeed(value),
      render: {
        initial: render,
        changed: renderUpdate,
        removed: () => "Previously loaded instructions no longer apply."
      }
    });
    const list = fn("InstructionDiscovery.list")(function* () {
      const current = state.get();
      if (!current.available) return unavailable;
      return Array.from(current.files.values());
    });
    return Service.of({
      project: options?.project !== false,
      global: options?.global !== false,
      claude: options?.claude !== false,
      transform: state.transform,
      reload: state.reload,
      list,
      load: fn("InstructionDiscovery.load")(function* () {
        const files = yield* list();
        if (!Array.isArray(files)) return source(files);
        return source(files.length === 0 ? removed : files);
      })
    });
  })
);
function configured(options) {
  return makeLocationNode({
    service: Service,
    layer: layer(options),
    deps: [node$1]
  });
}
const node = configured();
function filenames(discovery) {
  return discovery.claude ? ["AGENTS.md", "CLAUDE.md"] : ["AGENTS.md"];
}
function render(files) {
  return files.map((file) => `Instructions from: ${file.path}
${file.content}`).join("\n\n");
}
function renderUpdate(previous, current) {
  const changes = diffByKey(
    previous,
    current,
    (file) => file.path,
    (before, after) => before.content !== after.content
  );
  const parts = [
    ...changes.removed.map((file) => `The instructions from ${file.path} no longer apply.`),
    ...changes.added.map((file) => `New instructions apply from:
${render([file])}`),
    ...changes.changed.map(({ previous: before, current: after }) => {
      const patch = createPatch(after.path, before.content, after.content, "", "", { context: 3 });
      const diff = [
        `The instructions from ${after.path} changed. Here's the diff:`,
        "```diff",
        patch.slice(patch.indexOf("@@")).trimEnd(),
        "```"
      ].join("\n");
      const replacement = `The instructions changed:
${render([after])}`;
      return diff.length < replacement.length ? diff : replacement;
    })
  ];
  return parts.length === 0 ? void 0 : parts.join("\n\n");
}

export { Event, File, Service, configured, filenames, layer, node, render };
