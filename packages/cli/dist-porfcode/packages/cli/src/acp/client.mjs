import * as ACPClient from "./client.mjs";
import { ClientError } from '../../../client/src/effect/generated/client-error.mjs';
import '../../../protocol/src/client.mjs';
import '../../../client/src/effect/client.mjs';
import '../../../schema/src/agent.mjs';
import '../../../schema/src/command.mjs';
import '../../../schema/src/config.mjs';
import '../../../schema/src/credential.mjs';
import '../../../schema/src/event.mjs';
import '../../../schema/src/event-log.mjs';
import '../../../schema/src/filesystem.mjs';
import '../../../schema/src/form.mjs';
import '../../../schema/src/integration.mjs';
import '../../../schema/src/location.mjs';
import '../../../schema/src/model.mjs';
import '../../../schema/src/permission.mjs';
import '../../../schema/src/permission-saved.mjs';
import '../../../schema/src/project.mjs';
import '../../../schema/src/worktree.mjs';
import '../../../schema/src/vcs.mjs';
import '../../../schema/src/provider.mjs';
import '../../../schema/src/pty.mjs';
import '../../../schema/src/question.mjs';
import '../../../schema/src/reference.mjs';
import '../../../schema/src/websearch.mjs';
import '../../../schema/src/schema.mjs';
import { ID } from '../../../schema/src/session.mjs';
import '../../../schema/src/session-inbox.mjs';
import '../../../schema/src/session-message.mjs';
import '../../../schema/src/skill.mjs';
import '../../../schema/src/prompt.mjs';
import '../../../schema/src/prompt-input.mjs';
import { SessionNotFoundError, InvalidRequestError, InvalidCursorError, CommandNotFoundError, CommandExecutionError } from '../../../protocol/src/errors.mjs';
import { ServerUnavailableError, SessionNotFoundError as SessionNotFoundError$1, InvalidRequestError as InvalidRequestError$1, ServiceFailureError } from './error.mjs';
import { isHttpClientError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientError.mjs';
import { fail, die, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

function classify(error) {
  if (error instanceof ClientError && isHttpClientError(error.cause) && // The client reports a failed body read as a `DecodeError` with a cause; its other `DecodeError`s have none.
  (error.cause.reason._tag === "TransportError" || error.cause.reason._tag === "DecodeError" && error.cause.reason.cause !== void 0))
    return fail(new ServerUnavailableError());
  if (error instanceof SessionNotFoundError)
    return fail(new SessionNotFoundError$1({ sessionId: error.sessionID }));
  if (error instanceof InvalidRequestError)
    return fail(new InvalidRequestError$1({ message: error.message, field: error.field }));
  if (error instanceof InvalidCursorError)
    return fail(new InvalidRequestError$1({ message: error.message, field: "cursor" }));
  if (error instanceof CommandNotFoundError)
    return fail(new InvalidRequestError$1({ message: error.message, field: "prompt" }));
  if (error instanceof CommandExecutionError)
    return fail(
      new ServiceFailureError({
        safeMessage: error.message,
        service: "command",
        errorName: "CommandExecutionError"
      })
    );
  return die(error);
}
function decodeSessionID(value) {
  return decodeUnknownEffect(ID)(value).pipe(
    mapError(() => new InvalidRequestError$1({ message: "Invalid session ID", field: "sessionID" }))
  );
}

export { classify, decodeSessionID };
