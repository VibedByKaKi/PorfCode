import { Service as Service$4 } from '../../../core/src/vcs.mjs';
import { Service } from '../../../core/src/project.mjs';
import { Event } from '../../../core/src/worktree.mjs';
import { Service as Service$1 } from '../../../core/src/bus.mjs';
import { Service as Service$3 } from '../../../core/src/location.mjs';
import '../../../util/src/effect/app-node.mjs';
import '../../../util/src/effect/layer-node.mjs';
import '../../../core/src/instance.mjs';
import '../../../core/src/location-lifecycle.mjs';
import { Service as Service$2 } from '../../../core/src/location-service-map.mjs';
import { InvalidRequestError, ConflictError, ServiceUnavailableError } from '../../../protocol/src/errors.mjs';
import { VcsInitNotSupportedError } from '../../../protocol/src/groups/vcs.mjs';
import { Api } from '../api.mjs';
import { response } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Ref } from '../../../schema/src/location.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const VcsHandler = group(
  Api,
  "server.vcs",
  (handlers) => gen(function* () {
    const project = yield* Service;
    const bus = yield* Service$1;
    const locations = yield* Service$2;
    return handlers.handle(
      "vcs.init",
      (ctx) => gen(function* () {
        const location$1 = yield* Service$3;
        const directory = location$1.project.directory;
        const providerID = ctx.query.provider ?? "git";
        const vcs = yield* Service$4;
        yield* vcs.initialize(providerID).pipe(
          mapError((error) => {
            if (error.kind === "missing")
              return new InvalidRequestError({ message: "Project directory does not exist", field: "location" });
            if (error.kind === "conflict")
              return new ConflictError({ message: "Project already has version control", resource: directory });
            if (error.kind === "unknown")
              return new InvalidRequestError({
                message: "Unknown VCS provider",
                field: "provider"
              });
            if (error.kind === "unsupported")
              return new VcsInitNotSupportedError({
                providerID,
                message: "VCS provider does not support initialization"
              });
            return new ServiceUnavailableError({ service: providerID, message: "VCS initialization failed" });
          })
        );
        const resolved = yield* project.resolve(directory, { local: location$1.workspaceID === void 0 });
        if (!resolved.vcs)
          return yield* new ServiceUnavailableError({ service: providerID, message: "VCS initialization failed" });
        yield* locations.invalidate(
          Ref.make({ directory: location$1.directory, workspaceID: location$1.workspaceID })
        );
        yield* bus.publish(Event.Updated, { projectID: resolved.id });
        return NoContent.make();
      })
    ).handle(
      "vcs.get",
      () => response(
        gen(function* () {
          const vcs = yield* Service$4;
          return yield* vcs.info();
        })
      )
    ).handle(
      "vcs.base",
      () => response(
        gen(function* () {
          const vcs = yield* Service$4;
          return yield* vcs.base().pipe(mapError((error) => new ServiceUnavailableError({ service: "vcs", message: error.message })));
        })
      )
    ).handle(
      "vcs.status",
      () => response(
        gen(function* () {
          const vcs = yield* Service$4;
          return yield* vcs.status();
        })
      )
    ).handle(
      "vcs.branch.list",
      (ctx) => response(
        gen(function* () {
          const vcs = yield* Service$4;
          return yield* vcs.branches({ search: ctx.query.search, limit: Math.min(ctx.query.limit ?? 50, 100) });
        })
      )
    ).handle(
      "vcs.diff",
      (ctx) => response(
        gen(function* () {
          const vcs = yield* Service$4;
          return yield* vcs.diff(ctx.query.mode, {
            context: ctx.query.context,
            base: ctx.query.base,
            untracked: ctx.query.untracked
          }).pipe(mapError((error) => new ServiceUnavailableError({ service: "vcs", message: error.message })));
        })
      )
    );
  })
);

export { VcsHandler };
