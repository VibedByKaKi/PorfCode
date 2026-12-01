import * as SubagentJob from "./subagent-job.mjs";
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { node as node$2, Service as Service$3 } from '../job.mjs';
import { node as node$1, Service as Service$2 } from './execution.mjs';
import { onInterrupt, flatMap, void as void_, as, gen, context, setContext } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { Service as Service$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

class Service extends Service$1()("@opencode/SubagentJob") {
}
function start(jobs, execution, recovery, notificationID) {
  const id = recovery.childSessionID;
  return jobs.start({
    id,
    type: "subagent",
    title: recovery.description,
    metadata: notificationID === void 0 ? {} : void 0,
    recovery,
    notificationID,
    background: true,
    run: execution.resume(id).pipe(
      // Only an explicit caller cancel releases the child's claim. A server shutdown
      // interrupts this job but must leave the child resumable on the next start.
      onInterrupt(
        () => jobs.isCancelled(id).pipe(flatMap((cancelled) => cancelled ? execution.interrupt(id) : void_))
      ),
      as("")
    )
  });
}
const make = gen(function* () {
  const execution = yield* Service$2;
  const jobs = yield* Service$3;
  const context$1 = yield* context();
  return Service.of({
    start: (recovery) => start(jobs, execution, recovery).pipe(setContext(context$1))
  });
});
const layer = effect(Service, make);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [node$1, node$2]
});

export { Service, layer, node, start };
