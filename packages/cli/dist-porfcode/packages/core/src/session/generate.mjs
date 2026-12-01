import * as SessionGenerate from "./generate.mjs";
import '../../../ai/src/decision.mjs';
import '../../../ai/src/embedding.mjs';
import '../../../ai/src/image.mjs';
import '../../../ai/src/route/media.mjs';
import '../../../ai/src/schema/ids.mjs';
import '../../../ai/src/schema/options.mjs';
import { Message, SystemPart, ToolChoice } from '../../../ai/src/schema/messages.mjs';
import '../../../ai/src/schema/events.mjs';
import { AIError } from '../../../ai/src/schema/errors.mjs';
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
import { defaultID } from '../agent.mjs';
import { Service as Service$2 } from '../bus.mjs';
import { Service as Service$1 } from '../database/database.mjs';
import { Service } from '../instance/service.mjs';
import { awaitActivation } from '../plugin/service.mjs';
import { Service as Service$3 } from './context.mjs';
import { UsageRecorded } from '../../../schema/src/session-event.mjs';
import { preview } from './history.mjs';
import { baseTranscript } from './model-request.mjs';
import { retry } from '../model-retry.mjs';
import { Error } from '../../../schema/src/tool.mjs';
import { record } from './usage.mjs';
import { fn, gen, logInfo, catchIf } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const OUTPUT_TOOL = "respond";
const generate = fn("SessionGenerate.generate")(function* (input) {
  const instances = yield* Service;
  const database = yield* Service$1;
  const llm = yield* LLMClient.Service;
  const bus = yield* Service$2;
  return yield* gen(function* () {
    yield* awaitActivation;
    const context = yield* Service$3;
    const prepared = yield* input.history === false ? gen(function* () {
      const agent = input.session.agent ?? defaultID;
      const model = yield* context.resolveModel(
        input.model === void 0 ? input.session : { ...input.session, model: input.model },
        { kind: "generate", agent }
      );
      const req = yield* context.request.generate({
        session: input.session,
        agent,
        model,
        tools: input.output === void 0 ? void 0 : outputTools(input.output),
        system: input.system === void 0 ? [] : [SystemPart.make(input.system)],
        messages: [Message.user(input.prompt)],
        ...input.output === void 0 ? {} : { toolChoice: OUTPUT_TOOL }
      });
      return { session: input.session, model, prepared: req };
    }) : gen(function* () {
      const selection = yield* context.select(input.session.id);
      const model = yield* context.resolveModel(
        input.model === void 0 ? selection.session : { ...selection.session, model: input.model },
        { kind: "generate", agent: selection.agent.id }
      );
      const history = yield* preview(
        database.db,
        selection.session.id,
        selection.instructions,
        model.ref
      );
      const transcript = baseTranscript({
        agent: selection.agent.info,
        model,
        tools: selection.tools,
        initial: history.initial,
        messages: history.messages
      });
      const req = yield* context.request.generate({
        session: selection.session,
        agent: selection.agent.id,
        model,
        tools: input.output === void 0 ? selection.tools : outputTools(input.output),
        system: [...transcript.system, ...input.system === void 0 ? [] : [SystemPart.make(input.system)]],
        messages: [
          ...transcript.messages,
          ...history.instructionUpdate ? [Message.system(history.instructionUpdate)] : [],
          Message.user(input.prompt)
        ],
        ...input.output === void 0 ? {} : { toolChoice: OUTPUT_TOOL }
      });
      return { session: selection.session, model, prepared: req };
    });
    yield* logInfo("sending session generation request", {
      sessionID: prepared.session.id,
      providerID: prepared.model.ref.providerID,
      modelID: prepared.model.ref.id
    });
    const send = llm.generate(prepared.prepared.request, prepared.prepared.options).pipe(retry);
    const response = yield* input.output === void 0 ? send : send.pipe(
      catchIf(
        isToolChoiceRejected,
        () => llm.generate(
          {
            ...prepared.prepared.request,
            toolChoice: new ToolChoice({ type: "auto" }),
            system: [
              ...prepared.prepared.request.system,
              SystemPart.make(`Return your answer by calling the \`${OUTPUT_TOOL}\` tool.`)
            ]
          },
          prepared.prepared.options
        ).pipe(retry)
      )
    );
    const usage = record(response.usage, prepared.model.cost);
    yield* bus.publish(UsageRecorded, { sessionID: prepared.session.id, source: "generate", ...usage });
    const call = input.output === void 0 ? void 0 : Message.toolCalls(response.message).find((item) => item.name === OUTPUT_TOOL);
    return { text: Message.text(response.message), ...call === void 0 ? {} : { output: call.input }, ...usage };
  }).pipe(instances.provide(input.session));
});
const isToolChoiceRejected = (error) => {
  if (!(error instanceof AIError)) return false;
  if (error.reason._tag === "UnsupportedOperation") return true;
  if (error.reason._tag !== "InvalidRequest") return false;
  if (error.reason.parameter === "tool_choice" || error.reason.parameter === "toolChoice") return true;
  return /tool[_ ]?choice/i.test(`${error.reason.message}
${error.reason.body ?? ""}`);
};
const outputTools = (schema) => ({
  definitions: [
    { type: "tool", name: OUTPUT_TOOL, description: "Return your answer by calling this tool.", inputSchema: schema }
  ],
  execute: () => new Error({ message: `${OUTPUT_TOOL} only carries the answer; it does not run.` })
});

export { OUTPUT_TOOL, generate };
