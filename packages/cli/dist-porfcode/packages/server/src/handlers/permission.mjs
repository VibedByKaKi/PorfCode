import { Service } from '../../../core/src/instance/service.mjs';
import { Service as Service$3 } from '../../../core/src/location.mjs';
import { Service as Service$2 } from '../../../core/src/permission.mjs';
import { Service as Service$4 } from '../../../core/src/permission/saved.mjs';
import { Service as Service$1 } from '../../../core/src/session.mjs';
import { Api } from '../api.mjs';
import { ConflictError, PermissionSavedNotFoundError, PermissionNotFoundError } from '../../../protocol/src/errors.mjs';
import { response, sessionInfo, locationErrors } from '../location.mjs';
import { missingSession } from './session-error.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fnUntraced, fn, catchTag, catchTags } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

function missingRequest(id) {
  return new PermissionNotFoundError({ requestID: id, message: `Permission request not found: ${id}` });
}
const PermissionHandler = group(
  Api,
  "server.permission",
  (handlers) => gen(function* () {
    const instances = yield* Service;
    const sessions = yield* Service$1;
    const requireOwnedRequest = fnUntraced(function* (sessionID, requestID) {
      const permission = yield* Service$2;
      const request = yield* permission.get(requestID);
      if (!request || request.sessionID !== sessionID) return yield* missingRequest(requestID);
      return { permission, request };
    });
    return handlers.handle(
      "permission.request.list",
      fn(function* () {
        const permission = yield* Service$2;
        return yield* response(permission.list());
      })
    ).handle(
      "session.permission.create",
      fn(function* (ctx) {
        const permission = yield* Service$2;
        return {
          data: yield* permission.ask({
            id: ctx.payload.id,
            sessionID: ctx.params.sessionID,
            action: ctx.payload.action,
            resources: ctx.payload.resources,
            save: ctx.payload.save,
            metadata: ctx.payload.metadata,
            source: ctx.payload.source,
            agent: ctx.payload.agent
          }).pipe(catchTag("Session.NotFoundError", missingSession))
        };
      })
    ).handle(
      "session.permission.list",
      fn(function* (ctx) {
        const session = yield* sessionInfo(sessions, ctx.params.sessionID);
        const requests = yield* Service$2.use(
          (permission) => permission.forSession(ctx.params.sessionID)
        ).pipe(instances.provide(session), locationErrors);
        return { data: requests };
      })
    ).handle(
      "session.permission.get",
      fn(function* (ctx) {
        const owned = yield* requireOwnedRequest(ctx.params.sessionID, ctx.params.requestID);
        return { data: owned.request };
      })
    ).handle(
      "session.permission.reply",
      fn(function* (ctx) {
        const owned = yield* requireOwnedRequest(ctx.params.sessionID, ctx.params.requestID);
        yield* owned.permission.reply({ requestID: ctx.params.requestID, reply: ctx.payload.decision, message: ctx.payload.message }).pipe(catchTag("Permission.NotFoundError", () => missingRequest(ctx.params.requestID)));
        return NoContent.make();
      })
    ).handle(
      "permission.saved.list",
      fn(function* (ctx) {
        const location$1 = yield* Service$3;
        const saved = yield* Service$4;
        return {
          data: yield* saved.list({
            projectID: ctx.query.projectID ?? location$1.project.id
          })
        };
      })
    ).handle(
      "permission.saved.update",
      fn(function* (ctx) {
        const saved = yield* Service$4;
        return {
          data: yield* saved.update({ id: ctx.params.id, action: ctx.payload.action, resource: ctx.payload.resource }).pipe(
            catchTags({
              "PermissionSaved.NotFoundError": (error) => new PermissionSavedNotFoundError({
                id: error.id,
                message: `Saved permission not found: ${error.id}`
              }),
              "PermissionSaved.ConflictError": (error) => new ConflictError({
                resource: error.id,
                message: `A saved permission already allows ${error.action} for ${error.resource}`
              })
            })
          )
        };
      })
    ).handle(
      "permission.saved.remove",
      fn(function* (ctx) {
        const saved = yield* Service$4;
        yield* saved.remove(ctx.params.id);
        return NoContent.make();
      })
    );
  })
);

export { PermissionHandler };
