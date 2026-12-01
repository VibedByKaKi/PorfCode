import { ID } from '../../../schema/src/session.mjs';
import { AgentSelected, ModelSelected, User, Synthetic, System, Skill, Shell, Assistant, Compaction, Idle, LocationSwitched, MediaUser } from '../../../schema/src/session-message.mjs';
import { PublicRef } from '../../../schema/src/location.mjs';
import { InvalidCursorError, SessionNotFoundError, UnknownError } from '../errors.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { Struct, Array as ArraySchema, Union, optional, Literals, String, Literal, NumberFromString, isInt, isGreaterThanOrEqualTo, isLessThanOrEqualTo } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { omit } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';

const MessageTypes = {
  "agent-switched": true,
  "model-switched": true,
  "location-switched": true,
  user: true,
  synthetic: true,
  system: true,
  skill: true,
  shell: true,
  assistant: true,
  compaction: true,
  idle: true
};
const SessionMessagesQuery = Struct({
  limit: optional(
    NumberFromString.check(isInt(), isGreaterThanOrEqualTo(1), isLessThanOrEqualTo(200))
  ).annotate({
    description: "Maximum number of messages to return. When omitted, the endpoint returns its default page size."
  }),
  order: optional(Union([Literal("asc"), Literal("desc")])).annotate({
    description: "Message order for the first page. Use desc for newest first or asc for oldest first."
  }),
  cursor: optional(
    String.annotate({
      description: "Opaque pagination cursor returned as cursor.previous or cursor.next in the previous response. Do not combine with order."
    })
  ),
  type: optional(Literals(Object.keys(MessageTypes))).annotate({
    description: "Filter by message type before pagination. When omitted, all message types are returned. Pass the same type when following cursors."
  })
}).annotate({ identifier: "SessionMessagesQuery" });
const PublicLocationSwitched = Struct({
  ...omit(LocationSwitched.fields, ["location", "previous"]),
  location: PublicRef,
  previous: Struct({
    location: PublicRef,
    projectID: LocationSwitched.fields.projectID,
    subpath: LocationSwitched.fields.subpath
  }).pipe(optional)
}).annotate({ identifier: "Session.Message.LocationSwitched" });
const PublicSessionMessage = Union([
  AgentSelected,
  ModelSelected,
  PublicLocationSwitched,
  User,
  Synthetic,
  System,
  Skill,
  Shell,
  Assistant,
  Compaction,
  Idle
]).annotate({ identifier: "Session.Message.Info" });
const PublicMediaSessionMessage = Union([
  AgentSelected,
  ModelSelected,
  PublicLocationSwitched,
  MediaUser,
  Synthetic,
  System,
  Skill,
  Shell,
  Assistant,
  Compaction,
  Idle
]).annotate({ identifier: "Session.Message.MediaInfo" });
const MessagesCursor = Struct({
  previous: String.pipe(optional),
  next: String.pipe(optional)
});
const SessionMediaMessagesResponse = Struct({
  data: ArraySchema(PublicMediaSessionMessage),
  cursor: MessagesCursor
});
const SessionMediaMessageResponse = Struct({ data: PublicMediaSessionMessage });
const MessageGroup = make("server.message").add(
  get("session.messages", "/api/session/:sessionID/message", {
    params: { sessionID: ID },
    query: SessionMessagesQuery,
    success: Struct({
      data: ArraySchema(PublicSessionMessage),
      cursor: MessagesCursor
    }).annotate({ identifier: "SessionMessagesResponse" }),
    error: [InvalidCursorError, SessionNotFoundError, UnknownError]
  }).annotateMerge(
    annotations({
      identifier: "session.message.list",
      summary: "Get session messages",
      description: "List a session's messages, optionally filtered by type. Follow cursor.next or cursor.previous with the same type filter. Items still in the inbox aren't included."
    })
  )
).annotateMerge(
  annotations({
    title: "session",
    description: "Experimental message routes."
  })
);

export { MessageGroup, PublicMediaSessionMessage, PublicSessionMessage, SessionMediaMessageResponse, SessionMediaMessagesResponse, SessionMessagesQuery };
