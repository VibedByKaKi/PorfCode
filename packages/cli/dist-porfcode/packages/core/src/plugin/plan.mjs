import * as PlanPlugin from "./plan.mjs";
import '../../../ai/src/decision.mjs';
import '../../../ai/src/embedding.mjs';
import '../../../ai/src/image.mjs';
import '../../../ai/src/route/media.mjs';
import '../../../ai/src/schema/ids.mjs';
import '../../../ai/src/schema/options.mjs';
import '../../../ai/src/schema/messages.mjs';
import '../../../ai/src/schema/events.mjs';
import { ToolFailure } from '../../../ai/src/schema/errors.mjs';
import '../../../ai/src/route/client.mjs';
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
import { define } from '../../../plugin/src/effect/plugin.mjs';
import { ID, Name } from '../../../schema/src/agent.mjs';
import { Service } from '../../../util/src/global.mjs';
import path__default from 'path';
import { BlockedError } from '../permission.mjs';
import { fn, void as void_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const plan = ID.make("plan");
const selected = (directory) => `You are in Plan mode. Discuss the plan with the user directly in the conversation. Do not create or update plan files unless the user explicitly asks you to; when they do, write them only in:
${directory}

Do not modify any other files or ask a subagent to do so.

You remain in Plan mode until the user switches agents. If the user asks you to implement changes, do not do so. Tell them they need to switch agents.`;
const unselected = `You are no longer the Plan agent, so you are NO LONGER in Plan mode. The previous Plan restrictions no longer apply. Any Plan mode instructions from earlier in this conversation are no longer active.`;
const Plugin = define({
  id: "opencode.plan",
  effect: fn(function* (ctx) {
    const global$1 = yield* Service;
    const directory = path__default.join(global$1.home, ".opencode", "plan");
    yield* ctx.agent.transform((editor) => {
      editor.update(plan, (item) => {
        item.name = Name.make("Plan");
        item.description = "Read-only agent for exploring the codebase and planning work before implementation.";
        item.mode = "primary";
        item.instructions = { selected: selected(directory), unselected };
        item.permissions.push({ action: "question", resource: "*", effect: "allow" });
        item.permissions.push({ action: "edit", resource: "*", effect: "deny" });
        item.permissions.push({ action: "edit", resource: path__default.join(directory, "*"), effect: "allow" });
      });
    });
    yield* ctx.tool.hook("execute.after", (event) => {
      if (event.agent !== plan) return void_;
      if (event.status !== "error") return void_;
      if (event.tool !== "edit" && event.tool !== "write" && event.tool !== "patch") return void_;
      if (!(event.error.error instanceof BlockedError)) return void_;
      event.error = new ToolFailure({
        message: `Cannot use ${event.tool} to modify files outside the Plan directory: ${directory}`
      });
      return void_;
    });
  })
});

export { Plugin };
