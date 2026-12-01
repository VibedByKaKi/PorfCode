import * as SubagentTool from "./subagent.mjs";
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
import { Service as Service$2 } from '../../agent.mjs';
import { Service as Service$3 } from '../../config.mjs';
import { Service as Service$1 } from '../../job.mjs';
import { Service as Service$5, Ref } from '../../model.mjs';
import { Service as Service$4, invocation, evaluate } from '../../permission.mjs';
import { Service } from '../../session.mjs';
import { ID } from '../../../../schema/src/session.mjs';
import { reached } from '../../session/subagent-depth.mjs';
import { Service as Service$6 } from '../../session/subagent-job.mjs';
import { Struct, optionalKey, String, Literal } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, gen, mapError, all, void as void_, map, orDie, sync, try as try_ } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isObject } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Predicate.mjs';

const name = "subagent";
const backgroundResult = (sessionID) => ({
  sessionID,
  status: "running",
  output: [
    `The subagent is working in the background (sessionID: ${sessionID}). You will receive a <background-result kind="subagent"> message when it goes idle, and again after each later round of work.`,
    "DO NOT sleep, poll, proactively check on its progress, or duplicate this subagent's work.",
    "Work on non-overlapping tasks, or briefly tell the user what you launched and end your response.",
    "To send it follow-ups or change its instructions while it runs, call subagent again with this sessionID."
  ].join("\n")
});
const Input = Struct({
  agent: String.annotate({
    description: "The type of specialized agent to use for this task. If the user asks for a subagent by a name that is not one of the available subagents, they most likely mean a model: pick a suitable agent and pass the name through the model parameter instead."
  }),
  description: String.annotate({ description: "A short 3-5 word label for the task, displayed to the user" }),
  prompt: String.annotate({ description: "The task for the subagent to perform" }),
  model: optionalKey(String).annotate({
    description: `NEVER set this unless the user explicitly asks for a particular model or variant. It must be a chat model; image and decision models can't run subagents. The value is written as "providerID/modelID", or "providerID/modelID#variant" to include a variant. Do not guess the ID: look the model up with the models tool, filtering to your own provider first.`
  }),
  sessionID: optionalKey(ID).annotate({
    description: "Send a follow-up to an existing subagent, running or finished. Omit to start a new one."
  })
});
const Output = Struct({
  sessionID: ID,
  status: Literal("running"),
  output: String
});
const description = [
  "Spawns an agent in a child session to work on the specified task.",
  'Subagents always run in the background: the call returns immediately with a sessionID, and you receive a `<background-result kind="subagent">` message each time the child goes idle, including after later work.',
  "Keep working on non-overlapping tasks, or briefly tell the user what you launched and end your response. Do not sleep, poll, or proactively check on the child's progress.",
  "New child sessions start with fresh context, so include all relevant context and instructions when you don't pass a sessionID.",
  "Pass the returned sessionID to continue that specific child conversation. A follow-up to a running child joins its current run."
].join("\n");
const Plugin = {
  id: "opencode.tool.subagent",
  effect: fn("SubagentTool.Plugin")(function* (ctx) {
    const sessions = yield* Service;
    const jobs = yield* Service$1;
    const agents = yield* Service$2;
    const config = yield* Service$3;
    const permission = yield* Service$4;
    const models = yield* Service$5;
    const subagents = yield* Service$6;
    const resolveModel = (input) => resolveModelRef(models, input);
    yield* ctx.tool.transform(
      (editor) => editor.add({
        name,
        options: { codemode: false },
        description,
        input: Input,
        output: Output,
        execute: (input, context) => gen(function* () {
          const parent = yield* sessions.get(context.sessionID).pipe(
            mapError(
              (error) => new ToolFailure({ message: `Parent session not found: ${context.sessionID}`, error })
            )
          );
          const limit = yield* reached(parent, sessions, config).pipe(
            mapError(
              (error) => new ToolFailure({ message: `Parent session not found: ${error.sessionID}`, error })
            )
          );
          if (limit !== void 0)
            return yield* new ToolFailure({
              message: `Subagent depth limit reached (${limit}). Increase "experimental.subagent_depth" to allow nested subagents.`
            });
          const agent = yield* agents.resolve(input.agent);
          if (agent === void 0) return yield* new ToolFailure({ message: `Unknown agent: ${input.agent}` });
          if (agent.mode === "primary")
            return yield* new ToolFailure({ message: `Agent ${input.agent} cannot run as a subagent` });
          yield* permission.assert({
            action: name,
            resources: [agent.id],
            save: [agent.id],
            ...invocation(context)
          }).pipe(mapError((error) => new ToolFailure({ message: `Subagent denied: ${agent.id}`, error })));
          const existing = input.sessionID === void 0 ? void 0 : yield* sessions.get(input.sessionID).pipe(
            mapError(
              (error) => new ToolFailure({ message: `Subagent session not found: ${input.sessionID}`, error })
            )
          );
          if (existing !== void 0 && existing.parentID !== context.sessionID)
            return yield* new ToolFailure({
              message: `Session ${existing.id} is not a child of the current session`
            });
          const override = input.model === void 0 ? void 0 : yield* resolveModel(input.model);
          if (existing !== void 0) {
            const switched = existing.agent !== agent.id;
            const model2 = override ?? (switched ? agent.model : void 0);
            yield* all([
              switched ? sessions.switchAgent({ sessionID: existing.id, agent: agent.id }) : void_,
              model2 === void 0 ? void_ : sessions.switchModel({ sessionID: existing.id, model: model2 })
            ]).pipe(
              mapError(
                (error) => new ToolFailure({ message: `Failed to switch subagent session: ${existing.id}`, error })
              )
            );
          }
          const model = override ?? agent.model ?? parent.model;
          const child = existing ?? (yield* sessions.create({
            parentID: context.sessionID,
            title: input.description,
            agent: agent.id,
            model
          }).pipe(
            mapError(
              (error) => new ToolFailure({ message: `Parent session not found: ${context.sessionID}`, error })
            )
          ));
          const running = existing !== void 0 && ((yield* sessions.active).has(existing.id) || (yield* jobs.get(existing.id))?.status === "running");
          yield* context.progress({ sessionID: child.id, status: "running" });
          yield* sessions.prompt({
            sessionID: child.id,
            text: existing === void 0 ? ["You are a subagent spawned by another session.", input.prompt].join("\n") : input.prompt,
            ...running ? {} : { resume: false }
          }).pipe(
            mapError(
              (error) => new ToolFailure({ message: `Failed to prompt subagent: ${child.id}`, error })
            )
          );
          const recovery = {
            kind: "subagent",
            parentSessionID: context.sessionID,
            childSessionID: child.id,
            agent: agent.name,
            description: input.description
          };
          yield* subagents.start(recovery);
          return backgroundResult(child.id);
        }).pipe(
          map((output) => ({
            output,
            content: output.output,
            metadata: { sessionID: output.sessionID, status: output.status }
          }))
        )
      })
    ).pipe(orDie);
    yield* ctx.tool.hook(
      "execute.before",
      (event) => sync(() => {
        if (event.tool !== name || !isObject(event.input)) return;
        if (event.input.model !== "" && event.input.sessionID !== "") return;
        const input = { ...event.input };
        if (input.model === "") delete input.model;
        if (input.sessionID === "") delete input.sessionID;
        event.input = input;
      })
    );
    const hook = (event) => gen(function* () {
      const tool = event.tools[name];
      if (!tool) return;
      const selected = yield* agents.resolve(event.agent);
      if (!selected) return;
      const available = (yield* agents.list()).filter(
        (agent) => agent.mode !== "primary" && !agent.hidden && evaluate(name, agent.id, selected.permissions).effect !== "deny"
      ).toSorted((a, b) => a.id.localeCompare(b.id));
      if (available.length === 0) return;
      tool.description = [
        tool.description,
        "",
        "Available subagents:",
        ...available.map(
          (agent) => `- ${agent.id}: ${agent.description ?? "This subagent should only be called when explicitly requested."}`
        )
      ].join("\n");
    });
    yield* ctx.session.hook("context", hook);
    yield* ctx.session.hook("compaction", hook);
    yield* ctx.session.hook("generate", hook);
  })
};
const resolveModelRef = fn("SubagentTool.resolveModel")(function* (models, input) {
  const ref = yield* try_({
    try: () => Ref.parse(input),
    catch: () => new ToolFailure({
      message: `Invalid model "${input}". Use "providerID/modelID" or "providerID/modelID#variant".`
    })
  });
  const model = (yield* models.available()).find((model2) => model2.providerID === ref.providerID && model2.id === ref.id);
  if (model === void 0) {
    const other = (yield* models.available(["image", "video", "decision"])).find(
      (model2) => model2.providerID === ref.providerID && model2.id === ref.id
    );
    return yield* new ToolFailure({
      message: other ? `Model "${ref.providerID}/${ref.id}" is ${other.type === "image" ? "an image" : other.type === "video" ? "a video" : "a decision"} model; subagents need a chat model. Use the models tool to find one.` : `Model "${ref.providerID}/${ref.id}" is not available. Use the models tool to see what is available.`
    });
  }
  if (ref.variant !== void 0 && !model.variants.some((variant) => variant.id === ref.variant))
    return yield* new ToolFailure({
      message: model.variants.length === 0 ? `Model "${ref.providerID}/${ref.id}" has no variants. Omit the variant.` : `Variant "${ref.variant}" is not available for "${ref.providerID}/${ref.id}". Available: ${model.variants.map((variant) => variant.id).join(", ")}.`
    });
  return ref;
});

export { Input, Output, Plugin, description, name, resolveModelRef };
