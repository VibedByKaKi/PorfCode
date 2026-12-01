import * as WorkspaceConnector from "./workspace-connector.mjs";
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { lazy } from './driver.mjs';
import { succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { succeed as succeed$1, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$1()("@opencode/WorkspaceConnector") {
}
const node = makeGlobalNode({
  service: Service,
  layer: succeed(
    Service,
    Service.of({
      connect: (workspaceID) => {
        const message = `This host has no workspaces to connect ${workspaceID}`;
        return succeed$1(
          lazy(fail(new Error(message)), {
            module: "WorkspaceConnector",
            spawnDescription: message
          })
        );
      }
    })
  ),
  deps: []
});

export { Service, node };
