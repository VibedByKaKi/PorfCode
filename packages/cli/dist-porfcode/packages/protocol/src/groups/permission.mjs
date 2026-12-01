import { ID as ID$4 } from '../../../schema/src/agent.mjs';
import { response } from '../../../schema/src/location.mjs';
import { Request, Effect, ID as ID$3, Reply } from '../../../schema/src/permission.mjs';
import { Info, ID as ID$1 } from '../../../schema/src/permission-saved.mjs';
import { ID } from '../../../schema/src/project.mjs';
import { ID as ID$2 } from '../../../schema/src/session.mjs';
import { PermissionSavedNotFoundError, ConflictError, SessionNotFoundError, LocationNotFoundError, PermissionNotFoundError } from '../errors.mjs';
import { LocationQuery, locationQueryOpenApi } from './location.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get, patch, delete as del, post } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Array as ArraySchema, Struct, optional, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const makePermissionGroup = (locationMiddleware, sessionLocationMiddleware) => make("server.permission").add(
  get("permission.request.list", "/api/permission/request", {
    query: LocationQuery,
    success: response(ArraySchema(Request))
  }).middleware(locationMiddleware).annotateMerge(locationQueryOpenApi).annotateMerge(
    annotations({
      identifier: "permission.request.list",
      summary: "List pending permission requests",
      description: "Retrieve pending permission requests for a location."
    })
  )
).add(
  get("permission.saved.list", "/api/permission/saved", {
    query: Struct({
      projectID: ID.pipe(optional).annotateKey({
        description: "Project whose saved permissions to list. Defaults to the project of the requested location."
      })
    }),
    success: Struct({ data: ArraySchema(Info) })
  }).middleware(locationMiddleware).annotateMerge(
    annotations({
      identifier: "permission.saved.list",
      summary: "List saved permissions",
      description: "Retrieve saved permissions, optionally filtered by project."
    })
  )
).add(
  patch("permission.saved.update", "/api/permission/saved/:id", {
    params: { id: ID$1 },
    payload: Struct({
      action: String.pipe(optional),
      resource: String.pipe(optional)
    }),
    success: Struct({ data: Info }),
    error: [PermissionSavedNotFoundError, ConflictError]
  }).annotateMerge(
    annotations({
      identifier: "permission.saved.update",
      summary: "Update saved permission",
      description: "Change the action or resource of a saved permission. Fails with a conflict when the project already has a saved permission with the same action and resource."
    })
  )
).add(
  del("permission.saved.remove", "/api/permission/saved/:id", {
    params: { id: ID$1 },
    success: NoContent
  }).annotateMerge(
    annotations({
      identifier: "permission.saved.remove",
      summary: "Remove saved permission",
      description: "Remove a saved permission by ID."
    })
  )
).add(
  post("session.permission.create", "/api/session/:sessionID/permission", {
    params: { sessionID: ID$2 },
    payload: Struct({
      id: ID$3.pipe(optional),
      action: Request.fields.action,
      resources: Request.fields.resources,
      save: Request.fields.save,
      metadata: Request.fields.metadata,
      source: Request.fields.source,
      agent: ID$4.pipe(optional)
    }),
    success: Struct({
      data: Struct({ id: ID$3, effect: Effect })
    }),
    error: SessionNotFoundError
  }).middleware(sessionLocationMiddleware).annotateMerge(
    annotations({
      identifier: "session.permission.create",
      summary: "Create permission request",
      description: "Evaluate and, when approval is required, create a permission request for a session."
    })
  )
).add(
  get("session.permission.list", "/api/session/:sessionID/permission", {
    params: { sessionID: ID$2 },
    success: Struct({ data: ArraySchema(Request) }),
    error: [SessionNotFoundError, LocationNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "session.permission.list",
      summary: "List session permission requests",
      description: "Retrieve pending permission requests owned by a session."
    })
  )
).add(
  get("session.permission.get", "/api/session/:sessionID/permission/:requestID", {
    params: { sessionID: ID$2, requestID: ID$3 },
    success: Struct({ data: Request }),
    error: [SessionNotFoundError, PermissionNotFoundError]
  }).middleware(sessionLocationMiddleware).annotateMerge(
    annotations({
      identifier: "session.permission.get",
      summary: "Get permission request",
      description: "Retrieve a pending permission request owned by a session."
    })
  )
).add(
  post("session.permission.reply", "/api/session/:sessionID/permission/:requestID/reply", {
    params: { sessionID: ID$2, requestID: ID$3 },
    payload: Struct({
      decision: Reply,
      message: String.pipe(optional)
    }),
    success: NoContent,
    error: [SessionNotFoundError, PermissionNotFoundError]
  }).middleware(sessionLocationMiddleware).annotateMerge(
    annotations({
      identifier: "session.permission.reply",
      summary: "Reply to pending permission request",
      description: "Respond to a pending permission request owned by a session."
    })
  )
).annotateMerge(annotations({ title: "permission", description: "Experimental permission routes." }));

export { makePermissionGroup };
