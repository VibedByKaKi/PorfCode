import { ID } from '../../../schema/src/session-message.mjs';
import { Service } from '../../../core/src/session.mjs';
import { Api } from '../api.mjs';
import { wantsMediaRefs } from '../media-uri.mjs';
import { InvalidCursorError } from '../../../protocol/src/errors.mjs';
import { SessionMediaMessagesResponse } from '../../../protocol/src/groups/message.mjs';
import { missingSession, failedMessageDecode } from './session-error.mjs';
import { group } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiBuilder.mjs';
import { Struct, Union, Literal, decodeUnknownOption, fromJsonString } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { gen, fn, catchTag, orDie } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { schemaJson } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpServerResponse.mjs';

const DefaultMessagesLimit = 50;
const Cursor = Struct({
  id: ID,
  order: Union([Literal("asc"), Literal("desc")]),
  direction: Union([Literal("previous"), Literal("next")])
});
const decodeCursor = decodeUnknownOption(fromJsonString(Cursor));
const cursor = {
  encode(message, order, direction) {
    return Buffer.from(JSON.stringify({ id: message.id, order, direction })).toString("base64url");
  },
  decode(input) {
    return decodeCursor(Buffer.from(input, "base64url").toString("utf8"));
  }
};
const MessageHandler = group(
  Api,
  "server.message",
  (handlers) => gen(function* () {
    const session = yield* Service;
    return handlers.handle(
      "session.messages",
      fn(function* (ctx) {
        if (ctx.query.cursor && ctx.query.order !== void 0)
          return yield* new InvalidCursorError({ message: "Cursor cannot be combined with order" });
        const decoded = ctx.query.cursor ? getOrUndefined(cursor.decode(ctx.query.cursor)) ?? (yield* new InvalidCursorError({ message: "Invalid cursor" })) : void 0;
        const order = decoded?.order ?? ctx.query.order ?? "desc";
        const input = {
          sessionID: ctx.params.sessionID,
          limit: ctx.query.limit ?? DefaultMessagesLimit,
          order,
          type: ctx.query.type,
          cursor: decoded ? { id: decoded.id, direction: decoded.direction } : void 0
        };
        const page = (messages2) => {
          const first = messages2[0];
          const last = messages2.at(-1);
          return {
            data: messages2,
            cursor: {
              previous: first ? cursor.encode(first, order, "previous") : void 0,
              next: last ? cursor.encode(last, order, "next") : void 0
            }
          };
        };
        if (wantsMediaRefs(ctx.request)) {
          const messages2 = yield* session.messagesWithRefs(input).pipe(
            catchTag("Session.NotFoundError", missingSession),
            catchTag("Session.MessageDecodeError", failedMessageDecode)
          );
          return yield* schemaJson(SessionMediaMessagesResponse)(page(messages2)).pipe(orDie);
        }
        const messages = yield* session.messages(input).pipe(
          catchTag("Session.NotFoundError", missingSession),
          catchTag("Session.MessageDecodeError", failedMessageDecode)
        );
        return page(messages);
      })
    );
  })
);

export { MessageHandler };
