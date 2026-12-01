import { Service as Service$2 } from '../../../core/src/credential.mjs';
import { DirectoryNotFoundError } from '../../../core/src/filesystem.mjs';
import { Service as Service$3 } from '../../../core/src/integration.mjs';
import '../../../core/src/location.mjs';
import '../../../util/src/effect/app-node.mjs';
import '../../../util/src/effect/layer-node.mjs';
import '../../../core/src/instance.mjs';
import '../../../core/src/location-lifecycle.mjs';
import { Service as Service$1 } from '../../../core/src/location-service-map.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { ConflictError } from '../../../protocol/src/errors.mjs';
import { Service } from '../../../util/src/global.mjs';
import { Api } from '../api.mjs';
import { requireConnectable } from './integration.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { gen, fn, provide, catchIf, die, orDie } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Ref } from '../../../schema/src/location.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';

const CredentialHandler = group(
  Api,
  "server.credential",
  (handlers) => gen(function* () {
    const global$1 = yield* Service;
    const locations = yield* Service$1;
    const services = locations.get(Ref.make({ directory: AbsolutePath.make(global$1.config) }));
    return handlers.handle(
      "credential.list",
      fn(function* () {
        const credential = yield* Service$2;
        return { data: entries(yield* credential.all()) };
      })
    ).handle(
      "credential.create",
      fn(function* (ctx) {
        yield* requireConnectable(ctx.payload.integrationID).pipe(
          provide(services),
          // The global config directory always exists.
          catchIf((error) => error instanceof DirectoryNotFoundError, die)
        );
        const credential = yield* Service$2;
        if (ctx.payload.id && (yield* credential.get(ctx.payload.id)))
          return yield* new ConflictError({
            resource: ctx.payload.id,
            message: `Credential already exists: ${ctx.payload.id}`
          });
        const created = yield* credential.create(ctx.payload);
        const entry = entries(yield* credential.list(created.integrationID)).find((item) => item.id === created.id);
        return { data: entry ?? { ...created, active: false } };
      })
    ).handle(
      "credential.update",
      fn(function* (ctx) {
        const credential = yield* Service$2;
        yield* credential.update(ctx.params.credentialID, { label: ctx.payload.label });
        return NoContent.make();
      })
    ).handle(
      "credential.activate",
      fn(function* (ctx) {
        const credential = yield* Service$2;
        yield* credential.activate(ctx.params.credentialID);
        return NoContent.make();
      })
    ).handle(
      "credential.remove",
      fn(function* (ctx) {
        const integrations = yield* Service$3.pipe(provide(services), orDie);
        yield* integrations.connection.remove(ctx.params.credentialID);
        return NoContent.make();
      })
    );
  })
);
function entries(credentials) {
  const selected = new Map(credentials.map((item) => [item.integrationID, item.id]));
  return credentials.map((item) => ({
    id: item.id,
    integrationID: item.integrationID,
    label: item.label,
    active: selected.get(item.integrationID) === item.id,
    value: item.value
  }));
}

export { CredentialHandler };
