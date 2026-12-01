import * as Command from "./command.mjs";
import { Event, Info as Info$1 } from '../../schema/src/command.mjs';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { node as node$1, Service as Service$2 } from './bus.mjs';
import { create, changes } from './state.mjs';
import { Service as Service$1 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, asVoid, fn, tapError, logError, mapError, sync } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { TaggedError, String } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const Info = Info$1;
class NotFoundError extends TaggedError()("Command.NotFoundError", {
  command: String,
  message: String
}) {
}
class ExecutionError extends TaggedError()("Command.ExecutionError", {
  command: String,
  message: String
}) {
}
class Service extends Service$1()("@opencode/Command") {
}
const layer = effect(
  Service,
  gen(function* () {
    const bus = yield* Service$2;
    const info = (definition) => Info.make({
      name: definition.name,
      description: definition.description
    });
    const state = create({
      name: "command",
      initial: () => /* @__PURE__ */ new Map(),
      editor: (editor) => ({
        add: (definition) => editor.set(definition.name, definition)
      }),
      notify: changes(
        (commands) => Array.from(commands.values(), info),
        () => bus.publish(Event.Updated, {}).pipe(asVoid)
      )
    });
    return Service.of({
      reload: state.reload,
      transform: state.transform,
      get: fn("Command.get")(
        (name) => sync(() => {
          const definition = state.get().get(name);
          return definition ? info(definition) : void 0;
        })
      ),
      list: fn("Command.list")(() => sync(() => Array.from(state.get().values(), info))),
      execute: fn("Command.execute")(function* (input) {
        const definition = state.get().get(input.name);
        if (!definition)
          return yield* new NotFoundError({ command: input.name, message: `Command not found: ${input.name}` });
        return yield* definition.execute(input.invocation).pipe(
          tapError((error) => logError("command execution failed", { command: input.name, error })),
          mapError((error) => new ExecutionError({ command: input.name, message: errorMessage(error) }))
        );
      })
    });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1]
});
function parseArguments(input) {
  return (input.match(argsRegex) ?? []).map((argument) => argument.replace(quoteTrimRegex, ""));
}
const argsRegex = /(?:\[Image\s+\d+\]|"[^"]*"|'[^']*'|[^\s"']+)/gi;
const quoteTrimRegex = /^["']|["']$/g;
function errorMessage(error) {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string")
    return error.message;
  return "Command execution failed";
}

export { Event, ExecutionError, Info, NotFoundError, Service, layer, node, parseArguments };
