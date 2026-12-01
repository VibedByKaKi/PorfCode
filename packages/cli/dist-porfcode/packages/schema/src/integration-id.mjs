import { String, brand, annotate } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const IntegrationID = String.pipe(
  brand("Integration.ID"),
  annotate({ identifier: "Integration.ID" })
);
const IntegrationMethodID = String.pipe(
  brand("Integration.MethodID"),
  annotate({ identifier: "Integration.MethodID" })
);

export { IntegrationID, IntegrationMethodID };
