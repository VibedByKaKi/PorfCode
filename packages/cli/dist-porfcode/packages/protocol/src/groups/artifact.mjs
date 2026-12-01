import { Provider, Info, CreateInput, ID, Content, UpdateInput, ProviderID } from '../../../schema/src/artifact.mjs';
import { response } from '../../../schema/src/location.mjs';
import { ID as ID$1 } from '../../../schema/src/session.mjs';
import { ForbiddenError, LocationNotFoundError, ServiceUnavailableError, SessionNotFoundError, InvalidRequestError, ProviderNotFoundError, ArtifactNotFoundError, FileNotFoundError } from '../errors.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { get, post, patch, delete as del } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema, Uint8Array, Struct, optional } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { NoContent, asUint8Array } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { annotations as annotations$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const EXPERIMENTAL = "Experimental: needs experimental.artifacts in the Location's config and may change without notice.";
const params = { artifactID: ID };
const ListQuery = Struct({
  ...LocationQuery.fields,
  sessionID: optional(ID$1),
  provider: optional(ProviderID)
});
const annotations = (identifier, summary, description) => annotations$1({
  identifier: `experimental.artifacts.${identifier}`,
  summary,
  description: `${description} ${EXPERIMENTAL}`,
  transform: (operation) => ({ ...operation, tags: ["experimental"] })
});
const commonErrors = [ForbiddenError, LocationNotFoundError, ServiceUnavailableError];
const itemErrors = [ArtifactNotFoundError, ...commonErrors];
const ArtifactEndpoints = [
  get("artifacts.providers", "/api/experimental/artifacts/providers", {
    query: LocationQuery,
    success: response(ArraySchema(Provider)),
    error: commonErrors
  }).annotateMerge(locationQueryOpenApi).annotateMerge(annotations("providers", "List artifact providers", "Return active artifact providers and default.")),
  get("artifacts.list", "/api/experimental/artifacts", {
    query: ListQuery,
    success: response(ArraySchema(Info)),
    error: [SessionNotFoundError, ...commonErrors]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(annotations("list", "List artifacts", "List published artifacts, newest update first.")),
  post("artifacts.create", "/api/experimental/artifacts", {
    query: LocationQuery,
    payload: CreateInput,
    success: response(Info),
    error: [InvalidRequestError, ProviderNotFoundError, SessionNotFoundError, ...commonErrors]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations(
      "create",
      "Create artifact",
      "Publish a new artifact through the selected or default artifact provider."
    )
  ),
  get("artifacts.get", "/api/experimental/artifacts/:artifactID", {
    params,
    query: LocationQuery,
    success: response(Content),
    error: itemErrors
  }).annotateMerge(locationQueryOpenApi).annotateMerge(annotations("get", "Read artifact", "Read an artifact's metadata and file contents.")),
  patch("artifacts.update", "/api/experimental/artifacts/:artifactID", {
    params,
    query: LocationQuery,
    payload: UpdateInput,
    success: response(Info),
    error: [InvalidRequestError, SessionNotFoundError, ...itemErrors]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(annotations("update", "Update artifact", "Replace an artifact's files at the same ID and URL.")),
  del("artifacts.delete", "/api/experimental/artifacts/:artifactID", {
    params,
    query: LocationQuery,
    success: NoContent,
    error: itemErrors
  }).annotateMerge(locationQueryOpenApi).annotateMerge(annotations("delete", "Delete artifact", "Remove an artifact and its stored files.")),
  get("artifacts.view", "/api/experimental/artifacts/:artifactID/view/*", {
    params,
    query: LocationQuery,
    success: Uint8Array.pipe(asUint8Array()),
    error: [FileNotFoundError, InvalidRequestError, ...itemErrors]
  }).annotateMerge(locationQueryOpenApi).annotateMerge(annotations("view", "View local artifact", "Serve HTML and static files from the local provider."))
];

export { ArtifactEndpoints };
