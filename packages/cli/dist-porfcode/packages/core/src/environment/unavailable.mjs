import * as EnvironmentUnavailable from "./unavailable.mjs";
import { make, ChildProcessSpawner } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/process/ChildProcessSpawner.mjs';
import { fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { systemError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/PlatformError.mjs';
import { succeed } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';

const spawner = make(
  () => fail(
    systemError({
      _tag: "Unknown",
      module: "Environment",
      method: "spawn",
      description: "This location has no execution plane: no workspace is attached and the host cannot spawn processes"
    })
  )
);
succeed(ChildProcessSpawner, spawner);

export { spawner };
