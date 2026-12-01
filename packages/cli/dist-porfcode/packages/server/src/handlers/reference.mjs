import { Service } from '../../../core/src/reference.mjs';
import { Api } from '../api.mjs';
import { response } from '../location.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';

const ReferenceHandler = group(
  Api,
  "server.reference",
  (handlers) => handlers.handle("reference.list", () => response(Service.use((reference) => reference.list())))
);

export { ReferenceHandler };
