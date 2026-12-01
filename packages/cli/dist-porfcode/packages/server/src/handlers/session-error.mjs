import '../../../core/src/session.mjs';
import { ID } from '../../../core/src/skill.mjs';
import { SessionNotFoundError, UnknownError, MessageNotFoundError, SkillLoadError } from '../../../protocol/src/errors.mjs';
import { logError, annotateLogs, andThen, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

function missingSession(error) {
  return new SessionNotFoundError({
    sessionID: error.sessionID,
    message: `Session not found: ${error.sessionID}`
  });
}
function skillLoadFailed(error) {
  return new SkillLoadError({ skill: ID.make(error.skill), message: error.message });
}
function missingMessage(error) {
  return new MessageNotFoundError({
    sessionID: error.sessionID,
    messageID: error.messageID,
    message: `Message not found: ${error.messageID}`
  });
}
function failedMessageDecode(error) {
  const ref = `err_${crypto.randomUUID().slice(0, 8)}`;
  return logError("failed to decode session message").pipe(
    annotateLogs({ ref, sessionID: error.sessionID, messageID: error.messageID }),
    andThen(
      fail(new UnknownError({ message: "Unexpected server error. Check server logs for details.", ref }))
    )
  );
}
function failedSnapshot(operation, sessionID) {
  return (error) => {
    const ref = `err_${crypto.randomUUID().slice(0, 8)}`;
    return logError(`failed to ${operation}`, { cause: error }).pipe(
      annotateLogs({ ref, sessionID }),
      andThen(
        fail(new UnknownError({ message: "Unexpected server error. Check server logs for details.", ref }))
      )
    );
  };
}

export { failedMessageDecode, failedSnapshot, missingMessage, missingSession, skillLoadFailed };
