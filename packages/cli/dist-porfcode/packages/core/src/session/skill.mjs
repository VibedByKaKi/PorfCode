import * as SessionSkill from "./skill.mjs";
import { Service } from '../instance/service.mjs';
import { awaitActivation } from '../plugin/service.mjs';
import { Service as Service$1 } from '../skill.mjs';
import { SkillNotFoundError } from './error.mjs';
import { fn, andThen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const get = fn("SessionSkill.get")(function* (input) {
  const instances = yield* Service;
  const skills = yield* awaitActivation.pipe(andThen(Service$1), instances.provide(input.session));
  const skill = yield* skills.get(input.skill);
  if (!skill) return yield* new SkillNotFoundError({ skill: input.skill });
  return { ...skill, content: yield* skills.instructions(skill.id) };
});

export { get };
