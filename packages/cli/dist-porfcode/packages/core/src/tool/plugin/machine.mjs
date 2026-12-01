import * as MachineTools from "./machine.mjs";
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
import '../../../../util/src/process.mjs';
import '../../environment/files.mjs';
import { ID, Service, localID } from '../../environment/environment.mjs';
import { Service as Service$2, always } from '../../file-access.mjs';
import { Service as Service$3 } from '../../file-write.mjs';
import { enabled } from '../../flag.mjs';
import { Service as Service$1 } from '../../machine/machines.mjs';
import { Service as Service$4, invocation } from '../../permission.mjs';
import { Struct, Array as ArraySchema, String, Int, isBetween, Boolean } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Info } from '../../../../schema/src/machine.mjs';
import { fn, map, gen, mapError, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const ListOutput = Struct({ machines: ArraySchema(Info) });
const FileInput = Struct({
  from: String.annotate({ description: "The file, as a machine path such as `gpu:~/data.bin`" }),
  to: String.annotate({
    description: "Where it goes, on another machine, such as `pro:/srv/data.bin`. Its directory must exist; a file there is replaced."
  })
});
const FileOutput = Struct({ from: String, to: String });
const Port = Struct({
  machine: ID,
  port: Int.check(isBetween({ minimum: 1, maximum: 65535 }))
});
const ForwardInput = Struct({
  from: Port.annotate({ description: "The machine and loopback port to listen on" }),
  to: Port.annotate({ description: "The machine and loopback port each connection reaches" })
});
const ForwardOutput = Struct({ id: String });
const UnforwardInput = Struct({
  id: String.annotate({ description: "The id `machine.forward` returned" })
});
const UnforwardOutput = Struct({ removed: Boolean });
const Plugin = {
  id: "opencode.tool.machine",
  effect: fn("MachineTools.Plugin")(function* (ctx) {
    const environment = yield* Service;
    const machines = yield* Service$1;
    const access = yield* Service$2;
    const fileWrite = yield* Service$3;
    const permission = yield* Service$4;
    if (!(yield* enabled("machines")) || environment.id !== localID) return;
    const transfer = (input, context, move) => gen(function* () {
      const source = yield* access.resolve({ path: input.from, kind: "file" });
      const target = yield* access.resolve({ path: input.to, kind: "file" });
      if (!source.machine || !target.machine)
        return yield* new ToolFailure({ message: "Both paths must be on machines, such as `gpu:~/file`." });
      yield* access.authorizeExternal([source, target], context);
      yield* permission.assert({
        action: "read",
        resources: [source.resource],
        save: [always(source)],
        ...invocation(context)
      });
      yield* fileWrite.authorize(target, context);
      if (move) yield* fileWrite.authorize(source, context);
      yield* machines.copy(
        { machine: source.machine, path: source.absolute },
        { machine: target.machine, path: target.absolute }
      );
      if (move) yield* source.environment.files.remove(source.absolute);
      return {
        output: { from: source.resource, to: target.resource },
        content: `${move ? "Moved" : "Copied"} ${source.resource} to ${target.resource}.`
      };
    }).pipe(
      mapError(
        (error) => error instanceof ToolFailure ? error : new ToolFailure({ message: `Unable to ${move ? "move" : "copy"} ${input.from} to ${input.to}`, error })
      )
    );
    yield* ctx.tool.transform((editor) => {
      editor.namespace({
        name: "machine",
        description: "The other computers this server can work on. See which machines exist and which are connected, to pick one or to run the same thing on several. Use a machine by naming it in a path, such as `gpu:~/project`, for the file tools or as the shell tool's workdir. Copy or move a file between two machines, or map a port on one to a port on another; the machines connect to each other directly for it."
      });
      editor.add({
        name: "list",
        description: "List the machines: each one's name (`id`) and `status`: `online` with its system and chip (`os`, `arch`), `offline`, `unpaired` while it is still waiting to join, or `incompatible` with the `reason` its worker was refused.",
        input: Struct({}),
        output: ListOutput,
        options: { namespace: "machine", codemode: true },
        execute: () => map(machines.list(), (list) => ({ output: { machines: list } }))
      });
      editor.add({
        name: "copy",
        description: "Copy one file from one machine to another, directly between the two machines. Only single files, not directories.",
        input: FileInput,
        output: FileOutput,
        options: { namespace: "machine", codemode: true },
        execute: (input, context) => transfer(input, context, false)
      });
      editor.add({
        name: "move",
        description: "Move one file from one machine to another, directly between the two machines: the source is removed once the copy is written. Only single files, not directories.",
        input: FileInput,
        output: FileOutput,
        options: { namespace: "machine", codemode: true },
        execute: (input, context) => transfer(input, context, true)
      });
      editor.add({
        name: "forward",
        description: "Map a loopback port on one machine to a loopback port on another: each connection to `from` reaches `to`, directly between the two machines, until `machine.unforward` or either machine disconnects. Returns the forward's id.",
        input: ForwardInput,
        output: ForwardOutput,
        options: { namespace: "machine", codemode: true },
        execute: (input, context) => gen(function* () {
          const from = `${input.from.machine}:${input.from.port}`;
          const to = `${input.to.machine}:${input.to.port}`;
          yield* permission.assert({
            action: "machine_forward",
            resources: [`${from} ${to}`],
            save: [`${from} ${to}`],
            ...invocation(context)
          });
          const id = yield* machines.forward(input.from, input.to);
          return { output: { id }, content: `Forwarding ${from} to ${to} (${id}).` };
        }).pipe(mapError((error) => new ToolFailure({ message: "Unable to forward the port", error })))
      });
      editor.add({
        name: "unforward",
        description: "End a forward `machine.forward` started.",
        input: UnforwardInput,
        output: UnforwardOutput,
        options: { namespace: "machine", codemode: true },
        execute: (input) => map(machines.unforward(input.id), (removed) => ({ output: { removed } }))
      });
    }).pipe(orDie);
  })
};

export { Plugin };
