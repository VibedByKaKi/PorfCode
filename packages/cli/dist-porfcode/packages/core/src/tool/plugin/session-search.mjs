import * as SessionSearchTools from "./session-search.mjs";
import '../../../../ai/src/decision.mjs';
import '../../../../ai/src/embedding.mjs';
import '../../../../ai/src/image.mjs';
import '../../../../ai/src/route/media.mjs';
import '../../../../ai/src/schema/ids.mjs';
import '../../../../ai/src/schema/options.mjs';
import '../../../../ai/src/schema/messages.mjs';
import '../../../../ai/src/schema/events.mjs';
import { ToolFailure } from '../../../../ai/src/schema/errors.mjs';
import '../../../../ai/src/route/client.mjs';
import '../../../../ai/src/utils/json.mjs';
import '../../../../ai/src/protocols/shared.mjs';
import '../../../../ai/src/speech.mjs';
import '../../../../ai/src/transcription.mjs';
import '../../../../ai/src/video.mjs';
import '../../../../ai/src/ai.mjs';
import '../../../../ai/src/route/executor.mjs';
import '../../../../ai/src/media.mjs';
import '../../../../ai/src/generation.mjs';
import '../../../../ai/src/provider-error.mjs';
import { ID } from '../../../../schema/src/session.mjs';
import { Service as Service$1 } from '../../flag.mjs';
import { ID as ID$1 } from '../../../../schema/src/session-message.mjs';
import { Service, SearchOutput, ReadOutput } from '../../session/search.mjs';
import { Struct, optionalKey, Int, isGreaterThanOrEqualTo, Boolean, String, Literals } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, map, mapError, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const SearchInput = Struct({
  query: optionalKey(String).annotate({
    description: "Distinctive keywords, names, numbers or phrases. Omit to list sessions."
  }),
  scope: optionalKey(Literals(["project", "all"])).annotate({
    description: 'Which sessions to cover: "project" (default) for this project, "all" for every project.'
  }),
  sessionID: optionalKey(ID).annotate({
    description: "Search only inside this session, in any project."
  }),
  directory: optionalKey(String).annotate({
    description: "Only sessions in this directory or below it."
  }),
  subagents: optionalKey(Boolean).annotate({
    description: "When listing, include subagent sessions (default false). Searches include them by default."
  }),
  limit: optionalKey(Int).annotate({
    description: "Max sessions. Default 5 when searching (max 20), 20 when listing (max 100)."
  }),
  offset: optionalKey(Int.check(isGreaterThanOrEqualTo(0))).annotate({
    description: "When listing, skip this many sessions."
  })
});
const ReadInput = Struct({
  sessionID: ID.annotate({ description: "Session to read." }),
  messageID: optionalKey(ID$1).annotate({
    description: "Anchor message, from session.search or a cursor. Omit to start from the newest or oldest message."
  }),
  direction: optionalKey(Literals(["around", "before", "after"])).annotate({
    description: 'Which messages to read relative to the anchor (default "around"). Without messageID, "around" and "before" read the newest messages and "after" the oldest.'
  }),
  limit: optionalKey(Int).annotate({
    description: "Number of messages. Default 7, at most 50."
  }),
  full: optionalKey(Boolean).annotate({
    description: "Show each tool call's full input, output and error, and include system messages. Default false."
  })
});
const Plugin = {
  id: "opencode.tool.session-search",
  effect: fn("SessionSearchTools.Plugin")(function* (ctx) {
    const search = yield* Service;
    const flags = yield* Service$1;
    const enabled = () => flags.current().sqlite_fts.enabled;
    const failure = (error) => new ToolFailure({ message: error.message, error });
    yield* ctx.tool.transform((editor) => {
      if (!enabled()) return;
      editor.add({
        name: "search",
        description: `Find the user's past sessions, in this project unless scope is "all". With query: full-text search over session titles, user and assistant messages, and compaction summaries. Matches any query word, ranked so messages with more and rarer words come first; supports "exact phrase", prefix*, AND, OR, NOT. Returns the best-matching sessions with up to 3 snippets and messageIDs each. Without query: lists sessions, most recently updated first. Filter either way by directory. Follow up with opencode.session.read({ sessionID, messageID }).`,
        input: SearchInput,
        output: SearchOutput,
        options: { namespace: "opencode.session", codemode: true },
        execute: (input) => search.search({ ...input, projectID: input.scope === "all" ? void 0 : ctx.location.project.id }).pipe(
          map((output) => ({ output })),
          mapError(failure)
        )
      });
      editor.add({
        name: "read",
        description: 'Read messages from one session, including history from before compaction. With messageID (from opencode.session.search), returns messages around it; direction "before" or "after" reads only one side. Without messageID, reads the newest messages, or the oldest with direction "after". Tool calls are one-line summaries in calls unless full is true. To keep reading, pass older as messageID with direction "before", or newer with direction "after"; pages never repeat.',
        input: ReadInput,
        output: ReadOutput,
        options: { namespace: "opencode.session", codemode: true },
        execute: (input) => search.read(input).pipe(
          map((output) => ({ output })),
          mapError(failure)
        )
      });
    }).pipe(orDie);
  })
};

export { Plugin, ReadInput, SearchInput };
