import { Info, ID, UpdateInput } from '../../../schema/src/project.mjs';
import { ProjectNotFoundError } from '../errors.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, patch } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema, Struct, optional, Literals, decodeTo, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';
import { omit } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';

const root = "/api/project";
const UpdatePayload = Struct(omit(UpdateInput.fields, ["projectID"]));
const BooleanFromString = Literals(["true", "false"]).pipe(
  decodeTo(Boolean, {
    decode: transform((value) => value === "true"),
    encode: transform((value) => value ? "true" : "false")
  })
);
const ProjectGroup = make("server.project").add(
  get("project.list", root, {
    query: Struct({
      archived: BooleanFromString.pipe(optional).annotateKey({
        description: "Set to true to include archived projects."
      })
    }),
    success: ArraySchema(Info)
  }).annotateMerge(
    annotations({
      identifier: "project.list",
      summary: "List projects",
      description: "List known projects. Archived projects are excluded unless archived=true."
    })
  )
).add(
  patch("project.update", `${root}/:projectID`, {
    params: { projectID: ID },
    payload: UpdatePayload,
    success: Info,
    error: ProjectNotFoundError
  }).annotateMerge(
    annotations({
      identifier: "project.update",
      summary: "Update project",
      description: "Update the project canonical directory, display metadata, and workspace commands."
    })
  )
).annotateMerge(
  annotations({
    title: "project",
    description: "Project routes."
  })
);

export { ProjectGroup };
