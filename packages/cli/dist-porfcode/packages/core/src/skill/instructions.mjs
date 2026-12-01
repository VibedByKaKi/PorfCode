import * as SkillInstructions from "./instructions.mjs";
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$1, Service as Service$1, available, Name, ID } from '../skill.mjs';
import { make, removed, Key, listUpdate } from '../instructions/index.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { toCodecJson, Array as ArraySchema, Struct, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service as Service$2 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

const Summary = Struct({
  id: ID,
  name: Name,
  description: String
});
const entries = (skills) => skills.flatMap((skill) => [
  "  <skill>",
  `    <id>${skill.id}</id>`,
  `    <name>${skill.name}</name>`,
  `    <description>${skill.description}</description>`,
  "  </skill>"
]);
const render = (skills) => [
  "Skills provide specialized instructions and workflows for specific tasks.",
  "Use the skill tool to load a skill when a task matches its description.",
  "The user may also invoke a skill directly. When that happens, its instructions appear in the conversation as a <skill_content> block, the same shape the skill tool returns. A skill that is already present this way does not need to be invoked again.",
  ...skills.length === 0 ? ["No skills are currently available."] : ["<available_skills>", ...entries(skills), "</available_skills>"]
].join("\n");
const update = listUpdate({
  key: (skill) => skill.id,
  changed: (before, after) => before.name !== after.name || before.description !== after.description,
  entries,
  render,
  text: {
    replaced: "The available skills have changed. This list supersedes the previous available skills list.",
    added: "New skills are available in addition to those previously listed:",
    changed: "The following skills have changed. Each entry replaces the previously listed skill with the same ID:",
    removed: (ids) => `The following skill IDs are no longer available and must not be used: ${ids}.`
  }
});
class Service extends Service$2()("@opencode/SkillInstructions") {
}
const layer = effect(
  Service,
  gen(function* () {
    const skills = yield* Service$1;
    return Service.of({
      load: fn("SkillInstructions.load")(function* (policy) {
        const available$1 = available(yield* skills.list(), policy).flatMap(
          (skill) => skill.description === void 0 || skill.autoinvoke === false ? [] : [{ id: skill.id, name: skill.name, description: skill.description }]
        ).toSorted((a, b) => a.id.localeCompare(b.id));
        return make({
          key: Key.make("core/skill-guidance"),
          codec: toCodecJson(ArraySchema(Summary)),
          read: succeed(available$1.length === 0 ? removed : available$1),
          render: {
            initial: render,
            changed: update,
            removed: () => "Skill guidance is no longer available. Do not use any previously listed skill."
          }
        });
      })
    });
  })
);
const node = makeLocationNode({ service: Service, layer, deps: [node$1] });

export { Service, node };
