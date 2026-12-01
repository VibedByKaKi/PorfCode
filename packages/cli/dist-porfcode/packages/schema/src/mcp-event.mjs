import * as McpEvent from "./mcp-event.mjs";
import { ephemeral, inventory } from './event.mjs';
import { String, Json, optional, Boolean, NullOr } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ToolsChanged = ephemeral({
  type: "mcp.tools.changed",
  schema: {
    server: String
  }
});
const ResourcesChanged = ephemeral({
  type: "mcp.resources.changed",
  schema: {
    server: String
  }
});
const StatusChanged = ephemeral({
  type: "mcp.status.changed",
  schema: {
    server: String
  }
});
const ExperimentalEvent = ephemeral({
  type: "experimental.mcp.event",
  schema: {
    /** The subscription that received it. */
    id: String,
    server: String,
    name: String,
    eventId: String,
    timestamp: String,
    data: Json,
    /** Where the subscription resumes from after this event; null when the event type has no replay. */
    cursor: NullOr(String),
    /** The server skipped events before this one, which it could not replay. */
    truncated: optional(Boolean)
  }
});
const ExperimentalSubscriptionChanged = ephemeral({
  type: "experimental.mcp.subscription.changed",
  schema: {
    id: String
  }
});
const Definitions = inventory(
  ToolsChanged,
  ResourcesChanged,
  StatusChanged,
  ExperimentalEvent,
  ExperimentalSubscriptionChanged
);

export { Definitions, ExperimentalEvent, ExperimentalSubscriptionChanged, ResourcesChanged, StatusChanged, ToolsChanged };
