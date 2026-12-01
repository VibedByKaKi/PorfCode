import * as SessionCompactionBackground from "./compaction-background.mjs";
import { OutstandingItem } from '../job/recovery.mjs';
import { truncate, clean, line } from './subagent-completion.mjs';
import { map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrElse } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const MAX = 20;
const MAX_COMMAND_CHARS = 200;
const decode = decodeUnknownOption(ArraySchema(OutstandingItem));
const collect = (jobs, sessionID) => jobs.runningBackground.pipe(
  map(
    (running) => running.flatMap((recovery) => {
      if (recovery.kind === "subagent" || recovery.sessionID !== sessionID) return [];
      if (recovery.kind === "shell")
        return [
          {
            ...recovery,
            command: truncate(clean(recovery.command), MAX_COMMAND_CHARS)
          }
        ];
      if (recovery.kind === "video") return [{ kind: "video", sessionID: recovery.sessionID, path: recovery.path }];
      return [recovery];
    }).slice(0, MAX)
  )
);
const NOTE = "<background-work> lists this session's background jobs that were running when this checkpoint was written; each sends a <background-result> when it finishes.";
const format = (message) => {
  const items = getOrElse(decode(message.metadata?.background), () => []);
  if (items.length === 0) return "";
  return [
    "<background-work>",
    // Every item ran in the compacting session, so no line names its session.
    ...items.map((item) => line(item, item.sessionID)),
    "</background-work>"
  ].join("\n");
};

export { MAX, MAX_COMMAND_CHARS, NOTE, collect, format };
