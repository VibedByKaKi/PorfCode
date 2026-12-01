import { Service } from '../../../core/src/project.mjs';
import { Api } from '../api.mjs';
import { ProjectNotFoundError } from '../../../protocol/src/errors.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const ProjectHandler = group(
  Api,
  "server.project",
  (handlers) => handlers.handle("project.list", (ctx) => Service.use((project) => project.list(ctx.query))).handle(
    "project.update",
    (ctx) => Service.use(
      (project) => project.update({ ...ctx.payload, projectID: ctx.params.projectID }).pipe(
        mapError(
          () => new ProjectNotFoundError({
            projectID: ctx.params.projectID,
            message: `Project not found: ${ctx.params.projectID}`
          })
        )
      )
    )
  )
);

export { ProjectHandler };
