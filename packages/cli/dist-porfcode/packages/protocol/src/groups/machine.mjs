import { Info, AddPayload, Invite } from '../../../schema/src/machine.mjs';
import { ForbiddenError, InvalidRequestError, MachineNotFoundError, ConflictError } from '../errors.mjs';
import { get, post, delete as del } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Struct, Array as ArraySchema, String, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { annotations as annotations$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const MACHINE_LINK_PATH = "/api/experimental/machine/link";
const EXPERIMENTAL = "Behind the machines flag. Experimental: may change without compatibility guarantees.";
const annotations = (identifier, summary, description) => annotations$1({
  identifier: `experimental.machine.${identifier}`,
  summary,
  description: `${description} ${EXPERIMENTAL}`,
  transform: (operation) => ({ ...operation, tags: ["experimental"] })
});
function isWebSocketUpgrade(request) {
  return request.method === "GET" && request.headers.upgrade?.toLowerCase() === "websocket" && (request.headers.connection ?? "").split(",").some((token) => token.trim().toLowerCase() === "upgrade");
}
function isMachineLinkUpgrade(request) {
  return request.url.split("?", 1)[0] === MACHINE_LINK_PATH && isWebSocketUpgrade(request);
}
const MachineLinkEndpoint = get("machine.link", MACHINE_LINK_PATH, {
  success: Boolean
}).annotateMerge(
  annotations$1({
    identifier: "experimental.machine.link",
    summary: "Connect a machine",
    description: "Upgrade to a WebSocket that carries a machine's link to this server: binary messages only, each at most 65,535 bytes. It takes no server password. The link's own handshake, which starts with the machine's first message, is the only way in: it admits a key this server has paired or a valid join string, and closes the socket on anything else without saying why. Behind the machines flag; without it the route does not exist. Experimental: may change without compatibility guarantees.",
    transform: (operation) => ({ ...operation, "x-websocket": true, tags: ["experimental"] })
  })
);
const MachineEndpoints = [
  MachineLinkEndpoint,
  get("machine.list", "/api/experimental/machine", {
    success: Struct({ data: ArraySchema(Info) }),
    error: [ForbiddenError]
  }).annotateMerge(annotations("list", "List machines", "List known machines and the status of each.")),
  post("machine.add", "/api/experimental/machine", {
    payload: AddPayload,
    success: Struct({ data: Invite }),
    error: [InvalidRequestError, ForbiddenError, MachineNotFoundError, ConflictError]
  }).annotateMerge(
    annotations(
      "add",
      "Add or invite a machine",
      "Add a machine by name if it does not exist, then create a single-use join string carrying the given reach addresses."
    )
  ),
  del("machine.remove", "/api/experimental/machine/:name", {
    params: { name: String },
    success: NoContent,
    error: [ForbiddenError, MachineNotFoundError]
  }).annotateMerge(
    annotations("remove", "Remove a machine", "Forget a machine by name, closing any live link and revoking its key.")
  )
];

export { MACHINE_LINK_PATH, MachineEndpoints, MachineLinkEndpoint, isMachineLinkUpgrade, isWebSocketUpgrade };
