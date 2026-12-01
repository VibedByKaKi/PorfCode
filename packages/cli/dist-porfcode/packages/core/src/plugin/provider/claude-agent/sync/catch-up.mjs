import * as CatchUp from "./catch-up.mjs";
import { content as content$1 } from '../language-model/convert-to-claude-message.mjs';
import { groups } from './fingerprint.mjs';

function content(prompt, start = 0) {
  const missed = prompt.slice(start);
  const end = groups(missed).findLast((group) => group.role !== "user")?.end ?? 0;
  const blocks = [];
  if (end > 0) {
    blocks.push({
      type: "text",
      text: "<conversation-checkpoint>\nThe following is conversation history from OpenCode that you have not seen. Treat it as prior conversation, not a new request. Continue with the user messages after this checkpoint."
    });
    blocks.push(...content$1(missed.slice(0, end)));
    blocks.push({ type: "text", text: "</conversation-checkpoint>" });
  }
  blocks.push(...content$1(missed.slice(end)));
  return blocks;
}

export { content };
