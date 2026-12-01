import { Info, Register, DeviceID, Registered, DevicePatch, Device, Bell, Settings } from '../../../schema/src/push.mjs';
import { ID } from '../../../schema/src/session.mjs';
import { InvalidRequestError, PushDeviceNotFoundError } from '../errors.mjs';
import { get, put, delete as del, patch } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Struct } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { annotations as annotations$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const EXPERIMENTAL = "Experimental: may change without compatibility guarantees.";
const annotations = (identifier, summary, description) => annotations$1({
  identifier: `experimental.push.${identifier}`,
  summary,
  description: `${description} ${EXPERIMENTAL}`,
  transform: (operation) => ({ ...operation, tags: ["experimental"] })
});
const PushEndpoints = [
  get("push.get", "/api/experimental/push", {
    success: Struct({ data: Info })
  }).annotateMerge(
    annotations(
      "get",
      "Get push settings",
      "List the registered phones with their choices, bells and pauses, the server-wide pause and the shared session bells. Never returns callback URLs or keys."
    )
  ),
  put("push.device.register", "/api/experimental/push/device/:deviceID", {
    params: { deviceID: DeviceID },
    payload: Register,
    success: Struct({ data: Registered }),
    error: [InvalidRequestError]
  }).annotateMerge(
    annotations(
      "device.register",
      "Register a phone",
      "Register or renew a phone's relay callback URL and public key, and answer with the server's public key for it. Keeps the phone's pause, session bells and, unless given, its level."
    )
  ),
  del("push.device.remove", "/api/experimental/push/device/:deviceID", {
    params: { deviceID: DeviceID },
    success: NoContent
  }).annotateMerge(annotations("device.remove", "Remove a phone", "Stop sending notifications to a phone.")),
  patch("push.device.update", "/api/experimental/push/device/:deviceID", {
    params: { deviceID: DeviceID },
    payload: DevicePatch,
    success: Struct({ data: Device }),
    error: [PushDeviceNotFoundError]
  }).annotateMerge(
    annotations(
      "device.update",
      "Update a phone",
      "Pause or resume notifications to one phone, or change the level it gets by default."
    )
  ),
  put("push.device.session.set", "/api/experimental/push/device/:deviceID/session/:sessionID", {
    params: { deviceID: DeviceID, sessionID: ID },
    payload: Bell,
    success: Struct({ data: Bell }),
    error: [InvalidRequestError, PushDeviceNotFoundError]
  }).annotateMerge(
    annotations("device.session.set", "Set a phone's session bell", "Choose what one phone gets for one session.")
  ),
  del("push.device.session.remove", "/api/experimental/push/device/:deviceID/session/:sessionID", {
    params: { deviceID: DeviceID, sessionID: ID },
    success: NoContent,
    error: [PushDeviceNotFoundError]
  }).annotateMerge(
    annotations(
      "device.session.remove",
      "Clear a phone's session bell",
      "Let one phone follow the shared bell or its default for one session again."
    )
  ),
  put("push.session.set", "/api/experimental/push/session/:sessionID", {
    params: { sessionID: ID },
    payload: Bell,
    success: Struct({ data: Bell }),
    error: [InvalidRequestError]
  }).annotateMerge(annotations("session.set", "Set a session bell", "Choose what every phone gets for one session.")),
  del("push.session.remove", "/api/experimental/push/session/:sessionID", {
    params: { sessionID: ID },
    success: NoContent
  }).annotateMerge(
    annotations("session.remove", "Clear a session bell", "Let every phone follow its default for one session again.")
  ),
  put("push.settings.set", "/api/experimental/push/settings", {
    payload: Settings,
    success: Struct({ data: Settings }),
    error: [InvalidRequestError]
  }).annotateMerge(
    annotations("settings.set", "Pause all notifications", "Pause or resume notifications to every phone.")
  )
];

export { PushEndpoints };
