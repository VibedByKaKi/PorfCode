import { Info, ID, CreateInput } from '../../../schema/src/automation.mjs';
import { ID as ID$1 } from '../../../schema/src/session.mjs';
import { InvalidRequestError, SessionNotFoundError, ForbiddenError, AutomationNotFoundError } from '../errors.mjs';
import { post, get, delete as del } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Struct, Array as ArraySchema, String, optional } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { NoContent } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { annotations as annotations$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';

const EXPERIMENTAL = "Experimental: may change without compatibility guarantees. Set automations to false in the directory's config to disable access.";
const errors = [AutomationNotFoundError, ForbiddenError];
const params = { automationID: ID };
const annotations = (identifier, summary, description) => annotations$1({
  identifier: `experimental.automation.${identifier}`,
  summary,
  description: `${description} ${EXPERIMENTAL}`,
  // The routes share the `server.experimental` group with the persistent PTY prototype; tag them on their own.
  transform: (operation) => ({ ...operation, tags: ["experimental"] })
});
const CreatePayload = CreateInput.annotate({ identifier: "Automation.CreatePayload" });
const ListQuery = Struct({
  sessionID: ID$1.pipe(optional).annotate({ description: "Only automations created by this Session." }),
  directory: String.pipe(optional).annotate({
    description: "Only automations in the project that owns this directory."
  })
}).annotate({ identifier: "Automation.ListQuery" });
const AutomationEndpoints = [
  post("automation.create", "/api/experimental/automation", {
    payload: CreatePayload,
    success: Struct({ data: Info }),
    error: [InvalidRequestError, SessionNotFoundError, ForbiddenError]
  }).annotateMerge(
    annotations(
      "create",
      "Create automation",
      "Create an automation that sends a prompt, runs a Code Mode program, or runs a shell command at a time, every interval, or on a cron. Creating an MCP event watch requires the automation_create tool in a local session; a session ID over HTTP is not a watch authorization."
    )
  ),
  get("automation.list", "/api/experimental/automation", {
    query: ListQuery,
    success: Struct({ data: ArraySchema(Info) }),
    error: [SessionNotFoundError, ForbiddenError, InvalidRequestError]
  }).annotateMerge(annotations("list", "List automations", "List automations, oldest first.")),
  get("automation.get", "/api/experimental/automation/:automationID", {
    params,
    success: Struct({ data: Info }),
    error: errors
  }).annotateMerge(annotations("get", "Get automation", "Read one automation.")),
  post("automation.pause", "/api/experimental/automation/:automationID/pause", {
    params,
    success: Struct({ data: Info }),
    error: errors
  }).annotateMerge(annotations("pause", "Pause automation", "Stop an automation from running until it is resumed.")),
  post("automation.resume", "/api/experimental/automation/:automationID/resume", {
    params,
    success: Struct({ data: Info }),
    error: errors
  }).annotateMerge(
    annotations(
      "resume",
      "Resume automation",
      "Resume a paused automation. A missed `at` runs once; repeating timers resume at their next slot. Event watches request replay from their saved cursor."
    )
  ),
  del("automation.delete", "/api/experimental/automation/:automationID", {
    params,
    success: NoContent,
    error: errors
  }).annotateMerge(annotations("delete", "Delete automation", "Delete an automation."))
];

export { AutomationEndpoints, CreatePayload, ListQuery };
