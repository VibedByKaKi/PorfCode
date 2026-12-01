import * as Formatter from "./formatter.mjs";
import path__default from 'path';
import { makeLocationNode } from '../../util/src/effect/app-node.mjs';
import { node as node$2, Service as Service$2 } from '../../util/src/process.mjs';
import { node as node$1, Service as Service$1 } from './location.mjs';
import { create } from './state.mjs';
import { effect } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fnUntraced, fn, logInfo, catch as catch_, logError, as } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { make } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcess.mjs';
import { Service as Service$3 } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$3()("@opencode/v2/Formatter") {
}
const layer = effect(
  Service,
  gen(function* () {
    const location$1 = yield* Service$1;
    const processes = yield* Service$2;
    const commands = /* @__PURE__ */ new WeakMap();
    const state = create({
      name: "formatter",
      initial: () => ({ formatters: [] }),
      editor: (editor) => ({
        set: (formatter) => {
          const index = editor.formatters.findIndex((item) => item.name === formatter.name);
          if (index === -1) editor.formatters.push(formatter);
          else editor.formatters[index] = formatter;
        },
        remove: (name) => {
          editor.formatters = editor.formatters.filter((formatter) => formatter.name !== name);
        }
      })
    });
    const command = fnUntraced(function* (formatter) {
      const cached = commands.get(formatter);
      if (cached !== void 0) return cached;
      const result = yield* formatter.enabled;
      if (result !== false) commands.set(formatter, result);
      return result;
    });
    const file = fn("Formatter.file")(function* (target) {
      if (!target.environment.local) return false;
      const filepath = target.absolute;
      const extension = path__default.extname(filepath);
      const matching = state.get().formatters.filter((formatter) => formatter.extensions.includes(extension));
      for (const formatter of matching) {
        const enabled = yield* command(formatter);
        if (enabled === false) continue;
        const cmd = enabled.map((argument) => argument.replace("$FILE", filepath));
        yield* logInfo("formatting file", { file: filepath, command: cmd });
        const result = yield* processes.run(
          make(cmd[0], cmd.slice(1), {
            cwd: location$1.directory,
            env: formatter.environment,
            extendEnv: true,
            stdin: "ignore",
            stdout: "ignore",
            stderr: "ignore"
          })
        ).pipe(
          catch_(
            (error) => logError("failed to format file", {
              file: filepath,
              command: cmd,
              error: error.message
            }).pipe(as(void 0))
          )
        );
        if (!result) continue;
        if (result.exitCode === 0) return true;
        yield* logError("formatter exited unsuccessfully", {
          file: filepath,
          command: cmd,
          exitCode: result.exitCode
        });
      }
      return false;
    });
    return Service.of({ transform: state.transform, reload: state.reload, file });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2]
});

export { Service, node };
