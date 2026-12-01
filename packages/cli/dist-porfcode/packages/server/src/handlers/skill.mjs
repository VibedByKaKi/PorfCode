import { Service, parseFilePath } from '../../../core/src/skill.mjs';
import { FileNotFoundError, SkillLoadError, SkillNotFoundError } from '../../../protocol/src/errors.mjs';
import { Api } from '../api.mjs';
import { response } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, try as try_, catchTags, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const SkillHandler = group(
  Api,
  "server.skill",
  (handlers) => handlers.handle("skill.list", () => response(Service.use((skill) => skill.list()))).handle(
    "skill.file",
    (ctx) => gen(function* () {
      const skills = yield* Service;
      const raw = new URL(ctx.request.url, "http://localhost").pathname.split("/").slice(6).join("/");
      const notFound = new FileNotFoundError({ path: raw, message: `File not found: ${raw}` });
      const file = yield* try_({
        try: () => parseFilePath(decodeURIComponent(raw)),
        catch: () => notFound
      });
      if (!file) return yield* notFound;
      return yield* skills.read(ctx.params.skillID, file).pipe(
        catchTags({
          "Skill.NotFoundError": (error) => fail(
            new SkillNotFoundError({ skill: ctx.params.skillID, message: `Skill not found: ${error.skill}` })
          ),
          "Skill.FileNotFoundError": (error) => fail(new FileNotFoundError({ path: error.file, message: `File not found: ${error.file}` })),
          "Skill.LoadError": (error) => fail(new SkillLoadError({ skill: ctx.params.skillID, message: error.message }))
        })
      );
    })
  )
);

export { SkillHandler };
