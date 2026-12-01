import { response } from '../../../schema/src/location.mjs';
import { Info, LocalSource, GitSource } from '../../../schema/src/reference.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema, Struct, Union, toTaggedUnion } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { omit } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';

const PublicLocalSource = Struct(omit(LocalSource.fields, ["description", "hidden"])).annotate({
  identifier: "Reference.LocalSource"
});
const PublicGitSource = Struct(omit(GitSource.fields, ["description", "hidden"])).annotate({
  identifier: "Reference.GitSource"
});
const PublicSource = Union([PublicLocalSource, PublicGitSource]).pipe(toTaggedUnion("type")).annotate({ identifier: "Reference.Source" });
const PublicInfo = Struct({
  ...omit(Info.fields, ["source"]),
  source: PublicSource
}).annotate({ identifier: "Reference.Info" });
const ReferenceGroup = make("server.reference").add(
  get("reference.list", "/api/reference", {
    query: LocationQuery,
    success: response(ArraySchema(PublicInfo))
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "reference.list",
      summary: "List references",
      description: "List references available in the requested location."
    })
  )
).annotateMerge(
  annotations({
    title: "reference",
    description: "Location-scoped project references."
  })
);

export { ReferenceGroup };
