import * as TodoTool from "./todo.mjs";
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
import { Service as Service$1 } from '../../flag.mjs';
import { Service, invocation } from '../../permission.mjs';
import DESCRIPTION from '../todowrite.txt.mjs';
import { Struct, Literals, String, Array as ArraySchema } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, mapError, as, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const name = "todowrite";
const Info = Struct({
  content: String.annotate({ description: "Brief description of the task" }),
  status: Literals(["pending", "in_progress", "completed", "cancelled"]).annotate({
    description: "Current status of the task: pending, in_progress, completed, cancelled"
  })
});
const Input = Struct({
  todos: ArraySchema(Info).annotate({ description: "The updated todo list" })
});
const Output = Struct({
  todos: ArraySchema(Info)
});
const summarize = (todos) => {
  if (todos.length === 0) return "Todos cleared";
  const count = (status) => todos.filter((todo) => todo.status === status).length;
  const counts = [
    `${count("completed")}/${todos.length} completed`,
    ...["in_progress", "pending", "cancelled"].flatMap(
      (status) => count(status) ? [`${count(status)} ${status.replace("_", " ")}`] : []
    )
  ].join(", ");
  const active = todos.filter((todo) => todo.status === "in_progress").map((todo) => JSON.stringify(todo.content));
  return `Todos updated: ${counts}${active.length ? `. In progress: ${active.join(", ")}` : ""}`;
};
const Plugin = {
  id: "opencode.tool.todo",
  effect: fn("TodoTool.Plugin")(function* (ctx) {
    const permission = yield* Service;
    const flags = yield* Service$1;
    const enabled = () => flags.current().todo.enabled;
    yield* ctx.tool.transform((editor) => {
      if (!enabled()) return;
      editor.add({
        name,
        options: { codemode: false },
        description: DESCRIPTION,
        input: Input,
        output: Output,
        execute: (input, context) => permission.assert({
          action: name,
          resources: ["*"],
          save: ["*"],
          ...invocation(context)
        }).pipe(
          mapError((error) => new ToolFailure({ message: "Unable to update todos", error })),
          as({
            output: { todos: input.todos },
            content: summarize(input.todos),
            metadata: { todos: input.todos }
          })
        )
      });
    }).pipe(orDie);
  })
};

export { Info, Input, Output, Plugin, name, summarize };
