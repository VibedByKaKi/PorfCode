import * as SessionTitle from "./title.mjs";
import { isDeepStrictEqual } from 'node:util';
import '../../../ai/src/decision.mjs';
import '../../../ai/src/embedding.mjs';
import '../../../ai/src/image.mjs';
import '../../../ai/src/route/media.mjs';
import '../../../ai/src/schema/ids.mjs';
import '../../../ai/src/schema/options.mjs';
import { Message, SystemPart } from '../../../ai/src/schema/messages.mjs';
import { LLMEvent } from '../../../ai/src/schema/events.mjs';
import '../../../ai/src/schema/errors.mjs';
import { LLMClient } from '../../../ai/src/route/client.mjs';
import '../../../ai/src/utils/json.mjs';
import '../../../ai/src/protocols/shared.mjs';
import '../../../ai/src/speech.mjs';
import '../../../ai/src/transcription.mjs';
import '../../../ai/src/video.mjs';
import '../../../ai/src/ai.mjs';
import '../../../ai/src/route/executor.mjs';
import '../../../ai/src/media.mjs';
import '../../../ai/src/generation.mjs';
import '../../../ai/src/provider-error.mjs';
import { node as node$4, Service as Service$4 } from '../database/database.mjs';
import { node as node$1, Service as Service$1, latestSequence } from '../bus.mjs';
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { isExactRootFallback } from '../../../util/src/session-title-fallback.mjs';
import { head, tail } from '../../../util/src/text-boundary.mjs';
import { llmClient } from '../effect/app-node-platform.mjs';
import { node as node$2, Service as Service$2 } from './context.mjs';
import { Renamed, UsageRecorded } from '../../../schema/src/session-event.mjs';
import { firstUserMessage } from './history.mjs';
import '../../../schema/src/session.mjs';
import { record, add } from './usage.mjs';
import { node as node$3, Service as Service$3 } from './store.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, void as void_, catchTag, sync, onInterrupt, asVoid, map, orElseSucceed, fail, suspend } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { runForEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { Service as Service$5 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { toEpochMillis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { TaggedError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Data.mjs';

const MAX_LENGTH = 100;
const MAX_CONTEXT_LENGTH = 8e3;
const MAX_FIRST_MESSAGE_LENGTH = 2e3;
class TitleChanged extends TaggedError("SessionTitle.TitleChanged") {
}
class Service extends Service$5()("@opencode/SessionTitle") {
}
const truncate = (value) => value.length <= MAX_LENGTH ? value : `${head(value, MAX_LENGTH - 3)}...`;
const messagePrompt = (text, currentTitle) => `Here is the first message of the conversation:

<message>
${text}
</message>

${currentTitle ? `Current title: ${truncate(currentTitle)}
Reply with only a different title.` : "Reply with only the title."}`;
const conversationPrompt = (text, currentTitle) => `Here is the conversation so far:

<conversation>
${text}
</conversation>

Current title: ${truncate(currentTitle)}
Reply with only a different title.`;
const isUntitled = (session) => isExactRootFallback({
  title: session.title,
  time: { created: toEpochMillis(session.time.created) }
});
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$1;
    const llm = yield* LLMClient.Service;
    const context = yield* Service$2;
    const store = yield* Service$3;
    const db = (yield* Service$4).db;
    const attempt = fn("SessionTitle.attempt")(function* (input) {
      const chunks = [];
      const commentary = /* @__PURE__ */ new Set();
      let failed = false;
      let usage;
      const recordUsage = suspend(
        () => usage ? bus.publish(UsageRecorded, {
          sessionID: input.session.id,
          source: "title",
          ...usage
        }) : void_
      );
      const prepared = yield* context.request.title({
        session: input.session,
        agent: input.agent.id,
        model: input.model,
        system: input.agent.system ? [SystemPart.make(input.agent.system)] : [],
        messages: [Message.user(input.text)]
      });
      if (prepared.event.result !== void 0) return prepared.event.result;
      const metadataKey = prepared.request.model.route.providerMetadataKey ?? prepared.request.model.provider;
      yield* llm.stream(prepared.request, prepared.options).pipe(
        runForEach((event) => {
          if (LLMEvent.is.textStart(event) || LLMEvent.is.textDelta(event) || LLMEvent.is.textEnd(event)) {
            const phase = event.providerMetadata?.[metadataKey]?.phase;
            if (phase === "commentary") commentary.add(event.id);
            if (phase === "final_answer" || phase === null) commentary.delete(event.id);
          }
          if (LLMEvent.is.textDelta(event)) chunks.push({ id: event.id, text: event.text });
          if (LLMEvent.is.finish(event)) {
            const step = record(event.usage, input.model.cost);
            usage = usage ? add(usage, step) : step;
          }
          return void_;
        }),
        catchTag(
          "AI.Error",
          () => sync(() => {
            failed = true;
          })
        ),
        onInterrupt(() => recordUsage.pipe(asVoid))
      );
      yield* recordUsage;
      if (failed) return;
      return chunks.filter((chunk) => !commentary.has(chunk.id)).map((chunk) => chunk.text).join("").split("\n").map((line) => line.trim()).find((line) => line.length > 0);
    });
    const generate = fn("SessionTitle.generate")(function* (sessionID) {
      const session = yield* store.get(sessionID);
      if (!session) return;
      const firstUser = yield* firstUserMessage(db, session.id);
      if (!firstUser) return;
      const currentTitle = session.title && !isUntitled(session) ? session.title : void 0;
      const text = currentTitle ? yield* store.context(session.id).pipe(
        map((messages) => {
          const original = `Original request:
${head(firstUser.text, MAX_FIRST_MESSAGE_LENGTH)}`;
          const recent = messages.flatMap((message) => {
            if (message.type === "user" && message.id !== firstUser.id) return [`User: ${message.text.trim()}`];
            if (message.type !== "assistant") return [];
            const text2 = message.content.flatMap((part) => part.type === "text" ? [part.text.trim()] : []).filter(Boolean).join("\n");
            return text2 ? [`Assistant: ${text2}`] : [];
          }).join("\n\n");
          if (!recent) return conversationPrompt(original, currentTitle);
          const prefix = `${original}

Recent conversation:
`;
          const budget = MAX_CONTEXT_LENGTH - conversationPrompt("", currentTitle).length - prefix.length;
          return conversationPrompt(`${prefix}${tail(recent, budget)}`, currentTitle);
        }),
        orElseSucceed(() => messagePrompt(firstUser.text, currentTitle))
      ) : messagePrompt(firstUser.text);
      const selection = yield* context.selectTitle(session);
      if (!selection) return;
      const title = (yield* attempt({ session, agent: selection.agent, text, model: selection.selected })) ?? (selection.primary && !isDeepStrictEqual(selection.selected.ref, selection.primary.ref) ? yield* attempt({ session, agent: selection.agent, text, model: selection.primary }) : void 0);
      if (!title) return;
      const expectedSequence = (yield* latestSequence(db, sessionID)) + 1;
      const current = yield* store.get(sessionID);
      if (!current || current.title !== session.title || current.title === truncate(title)) return;
      yield* bus.publish(
        Renamed,
        {
          sessionID: session.id,
          title: truncate(title)
        },
        { commit: (sequence) => sequence === expectedSequence ? void_ : fail(new TitleChanged()) }
      ).pipe(catchTag("SessionTitle.TitleChanged", () => void_));
    });
    return Service.of({ generate });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, llmClient, node$2, node$3, node$4]
});

export { Service, isUntitled, layer, node };
