import { Info as Info$1 } from '../../../schema/src/file-diff.mjs';
import { response } from '../../../schema/src/location.mjs';
import { PositiveInt, optional as optional$1, NonNegativeInt } from '../../../schema/src/schema.mjs';
import { Info, Base, FileStatus, BranchList, Mode, Untracked } from '../../../schema/src/vcs.mjs';
import { locationQueryOpenApi, LocationQuery } from './location.mjs';
import { ConflictError, InvalidRequestError, ServiceUnavailableError } from '../errors.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { post, get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NullOr, Array as ArraySchema, TaggedError, String, Struct, optional, NumberFromString, decodeTo } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const InitQuery = Struct({
  ...LocationQuery.fields,
  provider: optional(String).annotateKey({ description: "VCS provider to initialize. Defaults to git." })
});
class VcsInitNotSupportedError extends TaggedError()(
  "VcsInitNotSupportedError",
  { providerID: String, message: String },
  { httpApiStatus: 501 }
) {
}
const BranchesQuery = Struct({
  ...LocationQuery.fields,
  search: optional(String),
  limit: NumberFromString.pipe(decodeTo(PositiveInt), optional)
});
const DiffQuery = Struct({
  ...LocationQuery.fields,
  mode: Mode,
  base: optional$1(String),
  context: NumberFromString.pipe(decodeTo(NonNegativeInt), optional),
  untracked: optional$1(Untracked)
});
const VcsGroup = make("server.vcs").add(
  post("vcs.init", "/api/vcs/init", {
    query: InitQuery,
    success: NoContent,
    error: [ConflictError, InvalidRequestError, VcsInitNotSupportedError, ServiceUnavailableError]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "vcs.init",
      summary: "Initialize VCS repository",
      description: "Initialize a repository using the selected VCS provider in a markerless project's directory and refresh its location services. Omitting provider defaults to git; built-in git and hg providers support initialization. An unknown provider returns 400; a registered provider without init returns 501."
    })
  )
).add(
  get("vcs.get", "/api/vcs", {
    query: LocationQuery,
    success: response(Info)
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "vcs.get",
      summary: "VCS info",
      description: "Get current and default branch information for the requested location."
    })
  )
).add(
  get("vcs.base", "/api/vcs/base", {
    query: LocationQuery,
    success: response(NullOr(Base)),
    error: ServiceUnavailableError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "vcs.base",
      summary: "VCS review base",
      description: "Infer a local review base from named branch creation history, or the repository default only when currently on that branch. Returns null before the first commit or when the provider lacks base metadata; ambiguous Git history requires an explicit base on diff requests."
    })
  )
).add(
  get("vcs.status", "/api/vcs/status", {
    query: LocationQuery,
    success: response(ArraySchema(FileStatus))
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "vcs.status",
      summary: "VCS status",
      description: "List uncommitted working-copy changes relative to the requested location."
    })
  )
).add(
  get("vcs.branch.list", "/api/vcs/branch", {
    query: BranchesQuery,
    success: response(BranchList)
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "vcs.branch.list",
      summary: "VCS branches",
      description: "List local and remote branches available at the requested location."
    })
  )
).add(
  get("vcs.diff", "/api/vcs/diff", {
    query: DiffQuery,
    success: response(ArraySchema(Info$1)),
    error: ServiceUnavailableError
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "vcs.diff",
      summary: "VCS diff",
      description: "Diff HEAD to the working copy (working), the base merge-base to the working copy (branch), or the base merge-base to HEAD (committed). Omitting base preserves repository-default comparison; supplying it overrides the comparison without saving it."
    })
  )
).annotateMerge(
  annotations({
    title: "vcs",
    description: "Location-scoped version control routes."
  })
);

export { VcsGroup, VcsInitNotSupportedError };
