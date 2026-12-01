import * as ReferenceInstructions from "./instructions.mjs";
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$1, Service as Service$1 } from '../reference.mjs';
import { make, removed, Key, listUpdate } from '../instructions/index.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { toCodecJson, Array as ArraySchema, Struct, String, optional } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service as Service$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const Summary = Struct({
  name: String,
  path: String,
  description: String.pipe(optional)
});
const entries = (references) => references.flatMap((reference) => [
  "  <reference>",
  `    <name>${reference.name}</name>`,
  `    <path>${reference.path}</path>`,
  ...reference.description === void 0 ? [] : [`    <description>${reference.description}</description>`],
  "  </reference>"
]);
const render = (references) => [
  "Project references provide additional directories that can be accessed when relevant.",
  "<available_references>",
  ...entries(references),
  "</available_references>"
].join("\n");
const update = listUpdate({
  key: (reference) => reference.name,
  changed: (before, after) => before.path !== after.path || before.description !== after.description,
  entries,
  render,
  text: {
    replaced: "The available project references have changed. This list supersedes the previous reference list.",
    added: "New project references are available in addition to those previously listed:",
    changed: "The following project references have changed. Each entry replaces the previously listed reference with the same name:",
    removed: (names) => `The following project references are no longer available and must not be used: ${names}.`
  }
});
class Service extends Service$2()("@opencode/ReferenceInstructions") {
}
const layer = effect(
  Service,
  gen(function* () {
    const references = yield* Service$1;
    return Service.of({
      load: fn("ReferenceInstructions.load")(function* () {
        const available = (yield* references.list()).filter((reference) => reference.description !== void 0).map((reference) => ({
          name: reference.name,
          path: reference.path,
          description: reference.description
        })).toSorted((a, b) => a.name.localeCompare(b.name));
        return make({
          key: Key.make("core/reference-guidance"),
          codec: toCodecJson(ArraySchema(Summary)),
          read: succeed(available.length === 0 ? removed : available),
          render: {
            initial: render,
            changed: update,
            removed: () => "Project reference guidance is no longer available. Do not use previously listed references."
          }
        });
      })
    });
  })
);
const node = makeLocationNode({ service: Service, layer, deps: [node$1] });

export { Service, node };
