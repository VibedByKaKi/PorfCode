import * as WorktreeStrategies from "./strategies.mjs";
import path__default from 'path';
import { makeLocationNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$2, Service as Service$3 } from '../../../util/src/global.mjs';
import '../../../schema/src/worktree.mjs';
import { AbsolutePath } from '../../../schema/src/schema.mjs';
import { node as node$3 } from '../git.mjs';
import { node as node$1, Service as Service$2 } from '../location.mjs';
import { create } from '../state.mjs';
import { make } from './git.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

class Service extends Service$1()("@opencode/WorktreeStrategies") {
}
const layer = effect(
  Service,
  gen(function* () {
    const location$1 = yield* Service$2;
    const global$1 = yield* Service$3;
    const git = yield* make;
    const state = create({
      name: "worktree",
      initial: () => ({
        directory: AbsolutePath.make(path__default.join(global$1.data, "worktree", location$1.project.id.slice(0, 6))),
        strategies: /* @__PURE__ */ new Map([[git.id, git]]),
        selected: git.id
      }),
      editor: (value) => ({
        configure: (settings) => {
          value.directory = settings.directory;
        },
        add: (strategy) => {
          value.strategies.delete(strategy.id);
          value.strategies.set(strategy.id, strategy);
          value.selected = strategy.id;
        }
      })
    });
    return Service.of({ ...state, directory: location$1.directory });
  })
);
const node = makeLocationNode({
  service: Service,
  layer,
  deps: [node$1, node$2, node$3, FSUtil.node]
});

export { Service, node };
