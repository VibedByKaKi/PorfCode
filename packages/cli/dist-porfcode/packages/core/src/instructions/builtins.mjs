import * as InstructionBuiltIns from "./builtins.mjs";
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$1, Service as Service$1 } from '../../../util/src/global.mjs';
import { node as node$2, Service as Service$2 } from '../location.mjs';
import { combine, make, Key } from './index.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, succeed, map, sync } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { nowAsDate } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/DateTime.mjs';
import { toCodecJson, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { Service as Service$3 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$3()("@opencode/InstructionBuiltIns") {
}
const layer = effect(
  Service,
  gen(function* () {
    const global$1 = yield* Service$1;
    const location$1 = yield* Service$2;
    return Service.of({
      load: (input) => succeed(
        combine([
          make({
            key: Key.make("core/date"),
            codec: toCodecJson(String),
            read: nowAsDate.pipe(map((date) => date.toDateString())),
            render: {
              initial: (date) => `Today's date: ${date}`,
              changed: (_previous, date) => `Today's date is now: ${date}`
            }
          }),
          make({
            key: Key.make("core/environment"),
            codec: toCodecJson(String),
            read: sync(
              () => environment(input?.cwd, {
                directory: location$1.directory,
                projectDirectory: location$1.project.directory,
                git: location$1.vcs?.type === "git" ? "yes" : "no",
                platform: process.platform,
                temporary: global$1.tmp
              })
            ),
            render: {
              initial: (environment2) => ["Here is some useful information about the environment you are running in:", environment2].join("\n"),
              changed: (_previous, environment2) => ["The environment you are running in is now:", environment2].join("\n")
            }
          })
        ])
      )
    });
  })
);
function environment(cwd, local) {
  if (!cwd || cwd.machine === void 0 && cwd.path === local.directory)
    return box([
      `  Working directory: ${local.directory}`,
      `  Workspace root folder: ${local.projectDirectory}`,
      `  Is directory a git repo: ${local.git}`,
      `  Platform: ${local.platform}`,
      preferTemporary(local.temporary)
    ]);
  if (cwd.machine)
    return box([
      `  Working directory: ${cwd.path}`,
      `  Machine: ${cwd.machine}`,
      `  Commands and relative paths run on ${cwd.machine}, not on this server.`
    ]);
  return box([`  Working directory: ${cwd.path}`, `  Platform: ${local.platform}`, preferTemporary(local.temporary)]);
}
const box = (lines) => ["<env>", ...lines, "</env>"].join("\n");
const preferTemporary = (path) => `  Prefer ${path} over generic system temporary directories such as /tmp; it is pre-created and approved for external access.`;
const node = makeLocationNode({ service: Service, layer, deps: [node$1, node$2] });

export { Service, node };
