import { Event } from '../../../schema/src/space.mjs';
import { ID } from '../../../schema/src/event.mjs';
import { isServer, ServerDefinitions } from '../../../schema/src/event-manifest.mjs';
import { PublicRef } from '../../../schema/src/location.mjs';
import { make as make$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { StreamSse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiSchema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { Union, Struct, optional, String, Literal, ArrayEnsure, Literals, Finite, Record, Unknown, TemplateLiteral } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const fields = {
  id: ID,
  metadata: optional(Record(String, Unknown)),
  location: optional(PublicRef)
};
const rpcEvent = Struct({
  id: ID,
  created: Finite,
  metadata: optional(Record(String, Unknown)),
  type: TemplateLiteral(["rpc.", String]),
  location: PublicRef,
  data: Record(String, Unknown)
}).annotate({ identifier: "V2Event.rpc" });
const schema = (definitions) => Union([
  ...definitions,
  // Sent only by the event feed to streams subscribed to their space, never on the bus, so plugins do not see them.
  ...Event.Definitions,
  rpcEvent,
  ...definitions.some((definition) => definition.type === "server.connected") ? [] : [
    Struct({
      ...fields,
      type: Literal("server.connected"),
      data: Struct({
        // Optional for clients and fixtures that predate it; the server always sends it.
        stream: optional(String).annotate({
          description: "This stream's random ID, which addresses it, e.g. in experimental.space.subscribe."
        })
      })
    }).annotate({ identifier: "V2Event.server.connected" })
  ]
]).annotate({ identifier: "V2Event" });
const query = (definitions) => Struct({
  types: optional(
    ArrayEnsure(
      Union([
        Literals(
          definitions.map((definition) => definition.type)
        ),
        rpcEvent.fields.type
      ])
    )
  ).annotate({
    description: "Only send events of these types, plus the initial server.connected event. When omitted, all events are sent."
  })
}).annotate({ identifier: "EventSubscribeQuery" });
const make = (definitions) => {
  const EventSchema = schema(definitions);
  return {
    schema: EventSchema,
    group: make$1("server.event").add(
      get("event.subscribe", "/api/event", {
        query: query(definitions),
        success: StreamSse({ data: EventSchema })
      }).annotateMerge(
        annotations({
          identifier: "event.subscribe",
          summary: "Subscribe to events",
          description: "Subscribe to native events and plugin RPC events across all server locations. Volatile by contract: a slow consumer overflows and fails the stream, and events during disconnection are missed."
        })
      )
    ).annotateMerge(annotations({ title: "event", description: "Experimental event stream routes." }))
  };
};
const makeEventGroup = (definitions) => make(definitions).group;
const event = make(ServerDefinitions);
const EventGroup = event.group;
const OpenCodeEvent = event.schema;
const isOpenCodeEvent = (event2) => event2.type === "server.connected" || isServer(event2) || event2.type.startsWith("rpc.");

export { EventGroup, OpenCodeEvent, isOpenCodeEvent, makeEventGroup };
