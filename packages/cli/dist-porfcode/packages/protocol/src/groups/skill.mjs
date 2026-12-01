import { Info, ID } from '../../../schema/src/skill.mjs';
import { response } from '../../../schema/src/location.mjs';
import { SkillNotFoundError, FileNotFoundError, SkillLoadError } from '../errors.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema, Uint8Array } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { asUint8Array } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const SkillGroup = make("server.skill").add(
  get("skill.list", "/api/skill", {
    query: LocationQuery,
    success: response(ArraySchema(Info))
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "skill.list",
      summary: "List skills",
      description: "Retrieve currently registered skills."
    })
  )
).add(
  get("skill.file", "/api/experimental/skill/:skillID/file/*", {
    params: { skillID: ID },
    query: LocationQuery,
    success: Uint8Array.pipe(asUint8Array()),
    error: [SkillNotFoundError, FileNotFoundError, SkillLoadError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "experimental.skill.file",
      summary: "Read skill file",
      description: "Read one file of a skill, loading it when the skill serves it on demand. SKILL.md returns the body without frontmatter. Experimental: may change without compatibility guarantees.",
      transform: (operation) => ({ ...operation, tags: ["experimental"] })
    })
  )
).annotateMerge(
  annotations({
    title: "skill",
    description: "Experimental skill routes."
  })
);

export { SkillGroup };
