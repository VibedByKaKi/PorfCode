import { Service as Service$1, ID } from '../../../core/src/integration.mjs';
import { Api } from '../api.mjs';
import { InvalidRequestError, IntegrationNotFoundError, IntegrationAttemptNotFoundError, IntegrationMethodNotFoundError } from '../../../protocol/src/errors.mjs';
import { response } from '../location.mjs';
import { Service as Service$2 } from '../../../core/src/wellknown.mjs';
import { Service } from '../../../core/src/config.mjs';
import { statements as statements$1, match, decision } from '../../../core/src/managed-policy.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { fnUntraced, gen, fn, map, succeed, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const statements = fnUntraced(function* () {
  const config = yield* Service;
  return statements$1(yield* config.entries());
});
const isMcp = (integration) => integration?.metadata?.source === "mcp";
const requireConnectable = fnUntraced(function* (integrationID) {
  const integrations = yield* Service$1;
  if (isMcp(yield* integrations.get(integrationID))) return;
  const denied = match(yield* statements(), "integration.connect", integrationID);
  if (denied?.effect !== "deny") return;
  return yield* new InvalidRequestError({
    message: `${denied.message}: connecting ${integrationID} is not allowed`,
    kind: "integration_policy"
  });
});
const authorize = (effect) => effect.pipe(
  mapError(
    (error) => new InvalidRequestError({
      message: error.cause instanceof Error && error.cause.message.trim() ? error.cause.message : "Authentication failed",
      kind: "integration_authorization"
    })
  )
);
const IntegrationHandler = group(
  Api,
  "server.integration",
  (handlers) => gen(function* () {
    return handlers.handle(
      "integration.list",
      fn(function* () {
        const service = yield* Service$1;
        const current = yield* statements();
        return yield* response(
          service.list().pipe(
            map(
              (integrations) => integrations.filter(
                (integration) => isMcp(integration) || decision(current, "integration.connect", integration.id) !== "deny"
              )
            )
          )
        );
      })
    ).handle(
      "integration.get",
      fn(function* (ctx) {
        const service = yield* Service$1;
        const integration = yield* service.get(ctx.params.integrationID);
        if (!integration)
          return yield* new IntegrationNotFoundError({
            integrationID: ctx.params.integrationID,
            message: `Integration not found: ${ctx.params.integrationID}`
          });
        return yield* response(succeed(integration));
      })
    ).handle(
      "integration.wellknown.add",
      fn(function* (ctx) {
        const wellknown = yield* Service$2;
        const integration = yield* Service$1;
        yield* requireConnectable(ID.make(ctx.payload.url.replace(/\/+$/, "")));
        yield* wellknown.add(ctx.payload.url).pipe(
          mapError(
            (error) => new InvalidRequestError({ message: error.message, kind: "well_known_discovery" })
          )
        );
        yield* integration.reload();
        return NoContent.make();
      })
    ).handle(
      "integration.connect.key",
      fn(function* (ctx) {
        yield* requireConnectable(ctx.params.integrationID);
        const service = yield* Service$1;
        if (!(yield* service.get(ctx.params.integrationID)))
          return yield* new IntegrationNotFoundError({
            integrationID: ctx.params.integrationID,
            message: `Integration not found: ${ctx.params.integrationID}`
          });
        yield* authorize(
          service.connection.key({
            integrationID: ctx.params.integrationID,
            key: ctx.payload.key,
            answer: ctx.payload.answer,
            label: ctx.payload.label
          })
        );
        return NoContent.make();
      })
    ).handle(
      "integration.connect.external",
      fn(function* (ctx) {
        yield* requireConnectable(ctx.params.integrationID);
        const service = yield* Service$1;
        if (!(yield* service.get(ctx.params.integrationID)))
          return yield* new IntegrationNotFoundError({
            integrationID: ctx.params.integrationID,
            message: `Integration not found: ${ctx.params.integrationID}`
          });
        yield* authorize(
          service.connection.external({
            integrationID: ctx.params.integrationID,
            methodID: ctx.payload.methodID,
            answer: ctx.payload.answer,
            label: ctx.payload.label
          })
        );
        return NoContent.make();
      })
    ).handle(
      "integration.oauth.connect",
      fn(function* (ctx) {
        yield* requireConnectable(ctx.params.integrationID);
        const service = yield* Service$1;
        return yield* response(
          authorize(
            service.oauth.connect({
              integrationID: ctx.params.integrationID,
              methodID: ctx.payload.methodID,
              answer: ctx.payload.answer,
              label: ctx.payload.label
            })
          )
        );
      })
    ).handle(
      "integration.oauth.status",
      fn(function* (ctx) {
        const service = yield* Service$1;
        if (!(yield* service.get(ctx.params.integrationID)))
          return yield* new IntegrationNotFoundError({
            integrationID: ctx.params.integrationID,
            message: `Integration not found: ${ctx.params.integrationID}`
          });
        return yield* response(
          service.oauth.status({
            integrationID: ctx.params.integrationID,
            attemptID: ctx.params.attemptID
          }).pipe(
            mapError(
              (error) => new IntegrationAttemptNotFoundError({
                integrationID: error.integrationID,
                attemptID: error.attemptID,
                message: `OAuth attempt not found: ${error.attemptID}`
              })
            )
          )
        );
      })
    ).handle(
      "integration.oauth.complete",
      fn(function* (ctx) {
        const service = yield* Service$1;
        if (!(yield* service.get(ctx.params.integrationID)))
          return yield* new IntegrationNotFoundError({
            integrationID: ctx.params.integrationID,
            message: `Integration not found: ${ctx.params.integrationID}`
          });
        yield* service.oauth.complete({
          integrationID: ctx.params.integrationID,
          attemptID: ctx.params.attemptID,
          code: ctx.payload.code
        }).pipe(
          mapError((error) => {
            if (error._tag === "Integration.AttemptNotFound")
              return new IntegrationAttemptNotFoundError({
                integrationID: error.integrationID,
                attemptID: error.attemptID,
                message: `OAuth attempt not found: ${error.attemptID}`
              });
            if (error._tag === "Integration.CodeRequired")
              return new InvalidRequestError({
                message: "Authorization code is required",
                kind: "integration_code_required"
              });
            return new InvalidRequestError({
              message: error.cause instanceof Error && error.cause.message.trim() ? error.cause.message : "Authentication failed",
              kind: "integration_authorization"
            });
          })
        );
        return NoContent.make();
      })
    ).handle(
      "integration.oauth.cancel",
      fn(function* (ctx) {
        const service = yield* Service$1;
        yield* service.oauth.cancel({
          integrationID: ctx.params.integrationID,
          attemptID: ctx.params.attemptID
        });
        return NoContent.make();
      })
    ).handle(
      "integration.command.connect",
      fn(function* (ctx) {
        yield* requireConnectable(ctx.params.integrationID);
        const service = yield* Service$1;
        const integration = yield* service.get(ctx.params.integrationID);
        if (!integration)
          return yield* new IntegrationNotFoundError({
            integrationID: ctx.params.integrationID,
            message: `Integration not found: ${ctx.params.integrationID}`
          });
        if (!integration.methods.some((method) => method.type === "command" && method.id === ctx.payload.methodID))
          return yield* new IntegrationMethodNotFoundError({
            integrationID: ctx.params.integrationID,
            methodID: ctx.payload.methodID,
            message: `Integration method not found: ${ctx.payload.methodID}`
          });
        return yield* response(
          authorize(
            service.command.connect({
              integrationID: ctx.params.integrationID,
              methodID: ctx.payload.methodID,
              label: ctx.payload.label
            })
          )
        );
      })
    ).handle(
      "integration.command.status",
      fn(function* (ctx) {
        const service = yield* Service$1;
        if (!(yield* service.get(ctx.params.integrationID)))
          return yield* new IntegrationNotFoundError({
            integrationID: ctx.params.integrationID,
            message: `Integration not found: ${ctx.params.integrationID}`
          });
        return yield* response(
          service.command.status({
            integrationID: ctx.params.integrationID,
            attemptID: ctx.params.attemptID
          }).pipe(
            mapError(
              (error) => new IntegrationAttemptNotFoundError({
                integrationID: error.integrationID,
                attemptID: error.attemptID,
                message: `Command attempt not found: ${error.attemptID}`
              })
            )
          )
        );
      })
    ).handle(
      "integration.command.cancel",
      fn(function* (ctx) {
        const service = yield* Service$1;
        yield* service.command.cancel({
          integrationID: ctx.params.integrationID,
          attemptID: ctx.params.attemptID
        });
        return NoContent.make();
      })
    );
  })
);

export { IntegrationHandler, requireConnectable };
