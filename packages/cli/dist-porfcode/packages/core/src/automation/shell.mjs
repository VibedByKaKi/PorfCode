import * as AutomationShell from "./shell.mjs";
import { Service as Service$2 } from '../agent.mjs';
import '../../../util/src/process.mjs';
import '../environment/files.mjs';
import { Service as Service$3 } from '../environment/environment.mjs';
import { Service as Service$4 } from '../file-access.mjs';
import { Service as Service$5 } from '../permission.mjs';
import { awaitActivation } from '../plugin/service.mjs';
import { Service } from '../shell.mjs';
import { requests } from '../shell/permissions.mjs';
import { Service as Service$1 } from '../shell/select.mjs';
import { matchesAuthor } from './author.mjs';
import { fnUntraced, sync, onInterrupt, ignore, fail, mapError, succeed, forEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { fromRules } from '../permission/policy.mjs';

const authorize = fnUntraced(function* (owner, name, trigger, action, invocation) {
  if (invocation) yield* awaitActivation;
  const agents = yield* Service$2;
  const agent = yield* agents.select(owner.agent);
  if (invocation && !matchesAuthor(owner, agent.info, invocation))
    return yield* fail("Create the automation with the session's current agent");
  const select = yield* Service$1;
  const environment = yield* Service$3;
  const access = yield* Service$4;
  const permission = yield* Service$5;
  const program = yield* select.resolve({ priority: "compat" });
  const target = yield* access.resolve({
    path: ".",
    base: { absolute: owner.location.directory, environment },
    kind: "directory"
  }).pipe(mapError((error) => error.message));
  const requests$1 = yield* requests(access, {
    command: action.command,
    program,
    target,
    once: true,
    policy: succeed(fromRules(agent.info?.permissions ?? [], owner.permissions ?? []))
  }).pipe(mapError((error) => error.message));
  yield* forEach(
    requests$1,
    (request) => permission.assert({
      ...request,
      ...invocation ?? { sessionID: owner.id, agent: agent.id },
      metadata: { automation: name, trigger, unattended: true, command: action.command }
    }),
    { discard: true }
  );
});
const start = fnUntraced(function* (owner, action, directory) {
  yield* awaitActivation;
  const shell = yield* Service;
  const select = yield* Service$1;
  const program = yield* select.resolve({ priority: "compat" });
  const info = yield* shell.create(
    { command: action.command, cwd: directory, shell: program, metadata: { sessionID: owner.id } },
    (input) => sync(() => {
      input.command = action.command;
      input.cwd = directory;
      input.shell = program;
      input.timeout = 0;
    })
  );
  return shell.result(info).pipe(onInterrupt(() => shell.stop(info.id, "killed").pipe(ignore)));
});

export { authorize, start };
