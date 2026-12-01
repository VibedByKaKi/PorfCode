import { status } from '../../../core/src/database/v1-migration.noop.mjs';
import { Api } from '../api.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const MigrationHandler = group(
  Api,
  "server.migration",
  (handlers) => handlers.handle(
    "migration.v1.status",
    fn(function* () {
      return yield* status();
    })
  )
);

export { MigrationHandler };
