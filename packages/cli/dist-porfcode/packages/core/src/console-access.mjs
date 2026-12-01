import * as ConsoleAccess from "./console-access.mjs";
import { make, acceptJson, setHeaders, bodyUint8Array, bodyJsonUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { withScope } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClient.mjs';
import { schemaBodyJson } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpIncomingMessage.mjs';
import { option, map } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const defaultServer = "https://opencode.ai/console";
function server(value) {
  const server2 = typeof value.metadata?.server === "string" ? value.metadata.server : defaultServer;
  return server2.replace(/^https:\/\/console\.opencode\.ai(?=\/|$)/, defaultServer);
}
function headers(value) {
  const orgID = value.metadata?.orgID;
  return {
    authorization: `Bearer ${value.type === "oauth" ? value.access : value.key}`,
    ...typeof orgID === "string" ? { "x-org-id": orgID } : {}
  };
}
function request(http, input) {
  const base = make(input.method ?? "GET")(input.url).pipe(
    acceptJson,
    setHeaders(input.headers)
  );
  const body = input.body;
  return withScope(http).execute(
    body === void 0 ? base : body instanceof Uint8Array ? bodyUint8Array(base, body, "application/octet-stream") : bodyJsonUnsafe(base, body)
  );
}
function problem(response, schema) {
  return schemaBodyJson(schema)(response).pipe(option, map(getOrUndefined));
}

export { defaultServer, headers, problem, request, server };
