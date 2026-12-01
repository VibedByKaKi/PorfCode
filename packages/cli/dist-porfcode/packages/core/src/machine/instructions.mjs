import * as MachineInstructions from "./instructions.mjs";
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { node as node$1, Service as Service$1, localID } from '../environment/environment.mjs';
import { node as node$2, Service as Service$2 } from '../flag.mjs';
import { make, removed, Key, listUpdate } from '../instructions/index.mjs';
import { node as node$3, Service as Service$3 } from './machines.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { toCodecJson, Array as ArraySchema, Struct, String, Literals } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service as Service$4 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const Entry = Struct({ name: String, availability: Literals(["usable", "needs-you"]) });
const NEEDS_YOU = "can't be used until someone acts on that machine or this server";
const named = (entries, availability) => entries.filter((entry) => entry.availability === availability).map((entry) => entry.name);
const render = (entries) => {
  const usable = named(entries, "usable");
  const blocked = named(entries, "needs-you");
  return [
    ...usable.length === 0 ? [] : [
      `Other machines are available: ${usable.join(", ")}.`,
      `Name one in a path, as in ${usable[0]}:/work/file, for the read, write, edit and patch tools, and as the shell tool's workdir to run a command there. A machine path is absolute or starts with ~/ for that machine's home. grep and glob cannot search another machine; run a search command there with the shell tool instead. A machine may be offline; the tool says so when it is.`
    ],
    ...blocked.length === 0 ? [] : [`These machines ${NEEDS_YOU}: ${blocked.join(", ")}.`]
  ].join("\n");
};
const REPLACED = "The available machines have changed. This list supersedes the previous available machines list.";
const delta = listUpdate({
  key: (entry) => entry.name,
  changed: (previous, current) => previous.availability !== current.availability,
  entries: (entries) => entries.map((entry) => entry.availability === "usable" ? entry.name : `${entry.name} (${NEEDS_YOU})`),
  render,
  text: {
    replaced: REPLACED,
    added: "New machines are available in addition to those previously listed:",
    changed: "The following machines have changed. Each entry replaces the previously listed machine with the same name:",
    removed: (names) => `The following machines are no longer available and must not be used: ${names}.`
  }
});
const update = (previous, current) => named(previous, "usable").length === 0 && named(current, "usable").length > 0 ? [REPLACED, render(current)].join("\n") : delta(previous, current);
class Service extends Service$4()("@opencode/MachineInstructions") {
}
const layer = effect(
  Service,
  gen(function* () {
    const environment = yield* Service$1;
    const flags = yield* Service$2;
    const machines = yield* Service$3;
    return Service.of({
      load: fn("MachineInstructions.load")(function* () {
        const enabled = environment.id === localID && (yield* flags.enabled("machines"));
        const entries = enabled ? (yield* machines.list()).map(
          (machine) => ({
            name: machine.id,
            availability: machine.status.type === "unpaired" || machine.status.type === "incompatible" ? "needs-you" : "usable"
          })
        ).toSorted((left, right) => left.name.localeCompare(right.name)) : [];
        return make({
          // v2: the stored value went from names to entries, and an old one does not decode as the new.
          key: Key.make("core/machines/v2"),
          codec: toCodecJson(ArraySchema(Entry)),
          read: succeed(entries.length > 0 ? entries : removed),
          render: {
            initial: render,
            changed: update,
            removed: () => "Other machines are no longer available. Do not use any previously listed machine."
          }
        });
      })
    });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3]
});

export { Service, node };
