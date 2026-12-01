import * as ClaudeFork from "./fork.mjs";
import { load } from './sdk.mjs';

async function create(sessionID, messageID) {
  const { deleteSession, forkSession, getSessionMessages } = await load();
  const source = await getSessionMessages(sessionID);
  const end = source.findIndex((message) => message.uuid === messageID);
  if (end < 0) return;
  const fork = await forkSession(sessionID, { upToMessageId: messageID });
  try {
    const copied = await getSessionMessages(fork.sessionId);
    if (copied.length !== end + 1) throw new Error("Claude fork did not preserve the requested history boundary");
    const messages = /* @__PURE__ */ new Map();
    for (let i = 0; i < copied.length; i++) {
      const before = source[i];
      const after = copied[i];
      if (before.type !== after.type || JSON.stringify(before.message) !== JSON.stringify(after.message)) {
        throw new Error("Claude fork changed the copied conversation");
      }
      messages.set(before.uuid, after.uuid);
    }
    return { sessionID: fork.sessionId, messages };
  } catch (error) {
    await deleteSession(fork.sessionId);
    throw error;
  }
}

export { create };
