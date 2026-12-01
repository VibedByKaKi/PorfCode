import * as CodeModeAgentsPlugin from "./codemode-agents.mjs";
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
import { Service as Service$1 } from '../../agent.mjs';
import { Service as Service$5, OUTPUT_TOOL as OUTPUT_TOOL$1, compile, check, METADATA_KEY, EFFORTS, CallError, sessionMarker } from '../../codemode/agents.mjs';
import { Service as Service$2 } from '../../config.mjs';
import { enabled } from '../../flag.mjs';
import { Service as Service$4, Ref, VariantID } from '../../model.mjs';
import { Service as Service$3, invocation } from '../../permission.mjs';
import { AbsolutePath } from '../../../../schema/src/schema.mjs';
import { Service } from '../../session.mjs';
import { ID } from '../../../../schema/src/session.mjs';
import { text } from '../../session/subagent-completion.mjs';
import { reached } from '../../session/subagent-depth.mjs';
import { toSessionError } from '../../session/to-session-error.mjs';
import { Service as Service$6, Info, Name, ID as ID$1 } from '../../skill.mjs';
import { resolveModelRef } from './subagent.mjs';
import skillContent from './codemode-agents.md.mjs';
import { fn, gen, orDie, mapError, fail as fail$1, map, orElseSucceed, onInterrupt } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isFailure, isSuccess, fail as fail$2 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';

const OUTPUT_TOOL = OUTPUT_TOOL$1;
const DEFAULT_AGENT = "general";
const LLM_ATTEMPTS = 3;
const SkillDescription = "Read before writing a Code Mode script that calls agent() or llm(): the full API, schemas, and patterns for fanning work out, verifying it and combining the results.";
const Plugin = {
  id: "opencode.tool.codemode-agents",
  effect: fn("CodeModeAgentsPlugin")(function* (ctx) {
    if (!(yield* enabled("codemode_agents"))) return;
    const sessions = yield* Service;
    const agents = yield* Service$1;
    const config = yield* Service$2;
    const permission = yield* Service$3;
    const models = yield* Service$4;
    const registry = yield* Service$5;
    const skills = yield* Service$6;
    const expectedOutput = (sessionID) => sessions.get(sessionID).pipe(
      map((session) => {
        const marker = sessionMarker(session.id, session.metadata);
        if (!marker?.structured || marker.schema === void 0) return void 0;
        return { schema: marker.schema, wrapped: marker.wrapped === true };
      }),
      orElseSucceed(() => void 0)
    );
    yield* ctx.tool.transform(
      (editor) => editor.add({
        name: OUTPUT_TOOL,
        options: { codemode: false },
        description: "Return your final result to the script that started you. Call it once when your work is done; your turn ends immediately once the result is accepted.",
        // Each child is shown its own schema by the context hook below; the result is checked against it here.
        input: { type: "object" },
        execute: (input, context) => gen(function* () {
          const expected = yield* expectedOutput(context.sessionID);
          if (expected === void 0)
            return yield* new ToolFailure({
              message: `${OUTPUT_TOOL} only works in an agent started by a Code Mode script with a schema.`
            });
          const compiled = compile(expected.schema, expected.wrapped);
          if (isFailure(compiled))
            return yield* new ToolFailure({ message: `Invalid stored output schema: ${compiled.failure}` });
          const checked = check(compiled.success, input);
          if (isFailure(checked))
            return yield* new ToolFailure({
              message: `The result does not match the required schema:
${checked.failure}

Call ${OUTPUT_TOOL} again with a corrected result.`
            });
          return { content: "Result recorded and returned to the script." };
        })
      })
    ).pipe(orDie);
    const shape = (event) => gen(function* () {
      const tool = event.tools[OUTPUT_TOOL];
      if (tool === void 0) return;
      const expected = yield* expectedOutput(event.sessionID);
      if (expected === void 0) {
        delete event.tools[OUTPUT_TOOL];
        return;
      }
      tool.input = expected.schema;
    });
    yield* ctx.session.hook("context", shape);
    yield* ctx.session.hook("compaction", shape);
    yield* ctx.session.hook("generate", shape);
    const drain = (childID, text) => gen(function* () {
      yield* sessions.prompt({ sessionID: childID, text, resume: false });
      yield* sessions.resume(childID).pipe(onInterrupt(() => sessions.interrupt(childID)));
      const [last] = yield* sessions.messages({ sessionID: childID, limit: 1, order: "desc", type: "assistant" });
      if (last?.type === "assistant" && last.error !== void 0)
        return yield* new CallError({
          message: `${last.error.message} (session ${childID})`,
          limit: isLimit(last.error.type)
        });
      return last;
    });
    const recordedOutput = (childID, output) => sessions.messages({ sessionID: childID, order: "desc", type: "assistant" }).pipe(
      map((messages) => {
        for (const message of messages) {
          if (message.type !== "assistant") continue;
          for (const part of [...message.content].reverse()) {
            if (part.type !== "tool" || part.name !== OUTPUT_TOOL || part.state.status !== "completed") continue;
            const checked = check(output, part.state.input);
            if (isSuccess(checked)) return { value: checked.success };
          }
        }
        return void 0;
      })
    );
    const agent = fn("CodeModeAgents.agent")(function* (input, execution) {
      const parent = yield* sessions.get(execution.sessionID);
      const depth = yield* reached(parent, sessions, config);
      if (depth !== void 0)
        return yield* fail(
          `agent() cannot start agents this deep (limit ${depth}). Increase "experimental.subagent_depth" to allow nested agents.`
        );
      const info = yield* agents.resolve(input.agent ?? DEFAULT_AGENT);
      if (info === void 0) return yield* fail(`Unknown agent: ${input.agent ?? DEFAULT_AGENT}`);
      if (info.mode === "primary") return yield* fail(`Agent ${info.id} cannot run as a subagent`);
      yield* permission.assert({
        action: "subagent",
        resources: [info.id],
        save: [info.id],
        ...invocation(execution)
      });
      const baseModel = input.model === void 0 ? info.model ?? parent.model : yield* resolveModelRef(models, input.model);
      const model = yield* applyEffort(models, baseModel, input.effort, false);
      const output = input.output;
      const id = ID.create();
      const marker = output === void 0 ? { childID: id, structured: false } : { childID: id, structured: true, schema: output.json, wrapped: output.wrapped };
      const child = yield* sessions.create({
        id,
        parentID: parent.id,
        title: input.label ?? title(input.prompt),
        agent: info.id,
        model,
        metadata: { ...parent.metadata ?? {}, [METADATA_KEY]: marker },
        // Deny-by-default subagents such as `explore` strip tools outside their allowlist; let them return their answer.
        ...output === void 0 ? {} : { permissions: [...parent.permissions ?? [], { action: OUTPUT_TOOL, resource: "*", effect: "allow" }] }
      });
      if (output === void 0) return text(yield* drain(child.id, frame(input.prompt, false)));
      yield* drain(child.id, frame(input.prompt, true));
      const first = yield* recordedOutput(child.id, output);
      if (first !== void 0) return first.value;
      yield* drain(
        child.id,
        `You ended without calling ${OUTPUT_TOOL}. Call it now with your result, and do nothing else.`
      );
      const second = yield* recordedOutput(child.id, output);
      if (second === void 0)
        return yield* fail(
          `The agent finished without returning a result that matches the schema (session ${child.id}).`
        );
      return second.value;
    });
    const llm = fn("CodeModeAgents.llm")(function* (input, execution) {
      const parent = yield* sessions.get(execution.sessionID);
      const baseModel = input.model === void 0 ? parent.model : yield* resolveModelRef(models, input.model);
      const model = yield* applyEffort(
        models,
        baseModel,
        input.effort,
        input.effort === void 0 && baseModel?.variant === void 0
      );
      const request = {
        sessionID: execution.sessionID,
        history: false,
        ...input.system === void 0 ? {} : { system: input.system },
        ...model === void 0 ? {} : { model }
      };
      const output = input.output;
      if (output === void 0) return (yield* sessions.generate({ ...request, prompt: input.prompt })).text;
      const attempt = (issues, remaining) => gen(function* () {
        const result = yield* sessions.generate({
          ...request,
          output: output.json,
          prompt: issues === void 0 ? input.prompt : `${input.prompt}

Your previous answer did not match the required schema:
${issues}
Answer again, fixing these.`
        });
        const checked = result.output === void 0 ? fail$2("- the answer did not use the required output tool") : check(output, result.output);
        if (isSuccess(checked)) return checked.success;
        if (remaining > 1) return yield* attempt(checked.failure, remaining - 1);
        return yield* fail(
          `llm() did not return a value that matches the schema after ${LLM_ATTEMPTS} attempts:
${checked.failure}`
        );
      });
      return yield* attempt(void 0, LLM_ATTEMPTS);
    });
    yield* registry.register({
      agent: (input, execution) => agent(input, execution).pipe(mapError(callError)),
      llm: (input, execution) => llm(input, execution).pipe(mapError(callError))
    });
    yield* skills.transform((editor) => {
      editor.add(
        Info.make({
          id: ID$1.make("codemode-agents"),
          name: Name.make("Code Mode agents"),
          description: SkillDescription,
          path: AbsolutePath.make("skill://codemode-agents/SKILL.md"),
          content: skillContent
        })
      );
    });
  })
};
const applyEffort = fn("CodeModeAgents.applyEffort")(function* (models, ref, effort, defaultLow) {
  if (ref === void 0) return void 0;
  if (effort === void 0 && !defaultLow) return ref;
  const info = yield* models.get(ref.providerID, ref.id);
  if (info === void 0 || info.variants.length === 0) return ref;
  const available = new Set(info.variants.map((item) => item.id));
  const pick = effort !== void 0 ? EFFORTS.slice(0, EFFORTS.indexOf(effort) + 1).toReversed().find((candidate) => available.has(candidate)) ?? EFFORTS.slice(EFFORTS.indexOf(effort) + 1).find(
    (candidate) => available.has(candidate)
  ) : ["low", "minimal", "none"].find((candidate) => available.has(candidate));
  if (pick === void 0) return ref;
  return Ref.make({ providerID: ref.providerID, id: ref.id, variant: VariantID.make(pick) });
});
const fail = (message) => fail$1(new CallError({ message, limit: false }));
const isLimit = (type) => /rate-limit|quota|-limit$/.test(type);
const callError = (error) => {
  if (error instanceof CallError) return error;
  const session = toSessionError(error);
  return new CallError({ message: session.message, limit: isLimit(session.type) });
};
const title = (prompt) => {
  const line = prompt.trim().split("\n", 1)[0] ?? "";
  return line.length > 60 ? `${line.slice(0, 59)}…` : line;
};
const frame = (prompt, structured) => [
  "You are a subagent started by a Code Mode script. The script reads your result as data; no person reads it.",
  "- Do the task below, and only that task.",
  structured ? `- When you are done, call the \`${OUTPUT_TOOL}\` tool once with your result. Its input schema is the shape the script needs; your turn ends as soon as it is accepted. Do not put the result in a text reply.` : "- End with the result itself as your final message: no greetings, confirmations or summary of what you did. If asked for JSON, reply with only the JSON, with no code fence.",
  "",
  "Task:",
  prompt
].join("\n");

export { OUTPUT_TOOL, Plugin, SkillDescription };
