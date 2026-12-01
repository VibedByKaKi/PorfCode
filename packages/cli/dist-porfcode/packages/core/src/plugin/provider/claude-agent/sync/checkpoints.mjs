import * as Checkpoints from "./checkpoints.mjs";
import { groups } from './fingerprint.mjs';

function build(input) {
  const history = [];
  const groups$1 = groups(input.prompt);
  for (let i = 0; i < groups$1.length; i++) {
    const group = groups$1[i];
    const previous = input.previous?.history?.[i];
    let claudeMessageID;
    if (previous && previous.hash === group.hash) claudeMessageID = previous.claudeMessageID;
    if (group.role === "tool") {
      for (const message of input.prompt.slice(group.start, group.end)) {
        if (message.role !== "tool") continue;
        for (const part of message.content) {
          if (part.type !== "tool-result") continue;
          const toolMessage = input.toolMessages.get(part.toolCallId);
          if (toolMessage !== void 0) claudeMessageID = toolMessage;
        }
      }
    }
    const isLast = i === groups$1.length - 1;
    if (isLast && input.userID) claudeMessageID = input.userID;
    history.push({ hash: group.hash, claudeMessageID });
  }
  if (input.reply.length > 0) {
    const replyGroup = groups([{ role: "assistant", content: input.reply }])[0];
    history.push({ hash: replyGroup.hash, claudeMessageID: input.messageID });
  }
  return history;
}

export { build };
