import * as AutomationTools from "./automation.mjs";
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
import { optional } from '../../../../schema/src/schema.mjs';
import { Service as Service$2, DisabledError } from '../../automation.mjs';
import { Service as Service$1, latest } from '../../config.mjs';
import { observe } from '../../config/plugin/entry-observer.mjs';
import '../../../../util/src/process.mjs';
import '../../environment/files.mjs';
import { Service, localID } from '../../environment/environment.mjs';
import { invocation } from '../../permission.mjs';
import PROMPT_AUTOMATION from '../../plugin/command/automation.txt.mjs';
import { Service as Service$3 } from '../../session.mjs';
import { absurd } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Function.mjs';
import { Struct, Number, String, Json, Array as ArraySchema, Boolean as Boolean$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Action, Status, Trigger, ID, Outcome, Request } from '../../../../schema/src/automation.mjs';
import { fn, andThen, map, mapError, gen, as, orDie, asVoid, catchTag, succeed } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { formatIso, now, zoneMakeNamed, formatIsoOffset, setZone } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { match } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const View = Struct({
  id: ID,
  name: String,
  trigger: Trigger,
  tz: String,
  status: Status,
  nextDueAt: String.pipe(optional),
  expires: String.pipe(optional),
  runCount: Number,
  lastRunAt: String.pipe(optional),
  lastOutcome: Outcome.pipe(optional),
  action: Action,
  lastOutput: String.pipe(optional),
  state: Json.pipe(optional)
});
const ListOutput = Struct({
  now: String.annotate({ description: "The current time, in UTC." }),
  automations: ArraySchema(View)
});
const IDInput = Struct({
  id: ID.annotate({ description: "Automation id from automation.list." })
});
const RemoveOutput = Struct({ id: ID, removed: Boolean$1 });
const Plugin = {
  id: "opencode.tool.automation",
  effect: fn("AutomationTools.Plugin")(function* (ctx) {
    const environment = yield* Service;
    if (environment.id !== localID) return;
    const config = yield* Service$1;
    const automations = yield* Service$2;
    const sessions = yield* Service$3;
    const loaded = yield* observe(
      config,
      ctx.event,
      andThen(ctx.tool.reload(), ctx.command.reload()),
      (entries) => latest(entries, "automations") ?? true
    );
    const enabled = () => latest(loaded.entries, "automations") ?? true;
    const caller = (sessionID) => gen(function* () {
      const session = yield* sessions.get(sessionID);
      const on = yield* automations.enabled(session.location.directory).pipe(catchTag("FileSystem.DirectoryNotFoundError", () => succeed(false)));
      if (!on) return yield* new DisabledError();
      return session;
    });
    const owned = (id, sessionID) => gen(function* () {
      const session = yield* caller(sessionID);
      return yield* automations.get(id, { projectID: session.projectID });
    });
    const failure = (error) => new ToolFailure({ message: error.message, error });
    yield* ctx.tool.transform((editor) => {
      if (!enabled()) return;
      editor.namespace({
        name: "automation",
        description: "Schedule recurring or one-off jobs (cron jobs, timers, reminders). Each one runs a prompt or Code Mode action at a time, every interval, on a cron or when a connected MCP server pushes an event. Use these when the user asks you to schedule, remind, repeat or check back on something, instead of waiting, sleeping or polling."
      });
      editor.add({
        name: "create",
        description: "Create an automation that runs a prompt, a Code Mode script, or a shell command once at a set time, on an interval, on a cron, or when an MCP server sends an event.",
        input: Request,
        output: View,
        options: { namespace: "automation", codemode: true },
        execute: (input, context) => automations.create({ ...input, sessionID: context.sessionID }, invocation(context)).pipe(map(changed("Created")), mapError(failure))
      });
      editor.add({
        name: "list",
        description: "List this project's automations with their status and next run, and the current time.",
        input: Struct({}),
        output: ListOutput,
        options: { namespace: "automation", codemode: true },
        execute: (_, context) => gen(function* () {
          const session = yield* caller(context.sessionID);
          const now$1 = formatIso(yield* now);
          const list = (yield* automations.list({ projectID: session.projectID })).map(toView);
          return {
            output: { now: now$1, automations: list },
            content: [`Now: ${now$1}`, ...list.length === 0 ? ["No automations."] : list.map(summary)].join("\n")
          };
        }).pipe(mapError(failure))
      });
      editor.add({
        name: "pause",
        description: "Pause an automation. It keeps its settings and does not run until resumed.",
        input: IDInput,
        output: View,
        options: { namespace: "automation", codemode: true },
        execute: (input, context) => owned(input.id, context.sessionID).pipe(
          andThen(automations.pause(input.id)),
          map(changed("Paused")),
          mapError(failure)
        )
      });
      editor.add({
        name: "resume",
        description: "Resume a paused automation. A missed `at` runs once; repeating timers resume at their next slot. Event watches request replay from their saved cursor.",
        input: IDInput,
        output: View,
        options: { namespace: "automation", codemode: true },
        execute: (input, context) => owned(input.id, context.sessionID).pipe(
          andThen(automations.resume(input.id)),
          map(changed("Resumed")),
          mapError(failure)
        )
      });
      editor.add({
        name: "delete",
        description: "Delete an automation for good.",
        input: IDInput,
        output: RemoveOutput,
        options: { namespace: "automation", codemode: true },
        execute: (input, context) => owned(input.id, context.sessionID).pipe(
          andThen(automations.remove(input.id)),
          as({ output: { id: input.id, removed: true }, content: `Deleted automation ${input.id}.` }),
          mapError(failure)
        )
      });
    }).pipe(orDie);
    yield* ctx.command.transform((editor) => {
      if (!enabled()) return;
      editor.add({
        name: "automation",
        description: "create an automation, or list, pause, resume and delete this project's automations",
        execute: (input) => ctx.session.prompt({
          ...input.prompt,
          sessionID: input.sessionID,
          text: PROMPT_AUTOMATION.replaceAll("$ARGUMENTS", () => input.prompt.text.trim()),
          delivery: input.delivery
        }).pipe(asVoid)
      });
    });
  })
};
function changed(verb) {
  return (info) => {
    const view = toView(info);
    return { output: view, content: `${verb}: ${summary(view)}` };
  };
}
function summary(view) {
  const trigger = triggerSummary(view.trigger);
  const action = actionSummary(view.action);
  return [
    `${view.id} "${view.name}": ${trigger} (${view.tz})`,
    view.status,
    view.nextDueAt && `next ${view.nextDueAt}`,
    view.expires && `expires ${view.expires}`,
    action,
    view.lastOutput && `output: ${JSON.stringify(clip(view.lastOutput))}`
  ].filter(Boolean).join(", ");
}
function triggerSummary(trigger) {
  switch (trigger.type) {
    case "at":
      return `at ${trigger.at}`;
    case "every":
      return `every ${trigger.every}`;
    case "cron":
      return `cron "${trigger.cron}"`;
    case "event":
      return `on ${trigger.server} ${trigger.event}`;
    default:
      return absurd();
  }
}
function actionSummary(action) {
  switch (action.type) {
    case "prompt":
      return `prompt ${action.to.session ?? `subagent ${action.to.subagent}`}: ${JSON.stringify(clip(action.prompt))}`;
    case "shell":
      return `shell: ${JSON.stringify(clip(action.command))}`;
    case "code":
      return `code: ${JSON.stringify(
        clip(
          action.code.split("\n").find((line) => line.trim() !== "")?.trim() ?? ""
        )
      )}`;
    default:
      return absurd();
  }
}
function clip(text) {
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}
function toView(info) {
  const local = (time) => {
    if (time === void 0) return void 0;
    return match(zoneMakeNamed(info.tz), {
      onNone: () => formatIso(time),
      onSome: (zone) => formatIsoOffset(setZone(time, zone))
    });
  };
  return {
    id: info.id,
    name: info.name,
    trigger: info.trigger,
    tz: info.tz,
    action: info.action,
    status: info.status,
    nextDueAt: local(info.nextDueAt),
    expires: local(info.expires),
    runCount: info.runCount,
    lastRunAt: local(info.lastRunAt),
    lastOutcome: info.lastOutcome,
    lastOutput: info.lastOutput,
    state: info.state
  };
}

export { IDInput, Plugin, View };
