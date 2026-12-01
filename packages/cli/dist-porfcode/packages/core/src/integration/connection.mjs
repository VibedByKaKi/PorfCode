import * as IntegrationConnection from "./connection.mjs";
import '../../../schema/src/connection.mjs';

function key(connection) {
  if (!connection) return void 0;
  return connection.type === "credential" ? `credential:${connection.id}` : `env:${connection.name}`;
}

export { key };
