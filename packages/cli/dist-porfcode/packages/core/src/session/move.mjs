import * as SessionMove from "./move.mjs";
import { makeGlobalNode } from '../../../util/src/effect/app-node.mjs';
import { FSUtil } from '../../../util/src/fs-util.mjs';
import { node as node$1, Service as Service$1 } from '../../../util/src/global.mjs';
import path__default from 'path';
import { node as node$9, Service as Service$9 } from '../bus.mjs';
import { node as node$8, Service as Service$8 } from '../database/database.mjs';
import { resolvePath } from '../file-access.mjs';
import { node as node$6, Service as Service$6 } from '../instance/service.mjs';
import '../location.mjs';
import { node as node$3, Service as Service$3 } from '../location-service-map.mjs';
import { node as node$2, Service as Service$2 } from '../project.mjs';
import { AbsolutePath, RelativePath } from '../../../schema/src/schema.mjs';
import { NotFoundError } from './error.mjs';
import { InboxCancelled, Moved } from '../../../schema/src/session-event.mjs';
import { node as node$5, Service as Service$5 } from './execution.mjs';
import { node as node$7, Service as Service$7, moveIDs } from './inbox.mjs';
import { ID } from '../../../schema/src/session-message.mjs';
import { node as node$a } from './projector.mjs';
import { Service as Service$a } from './runner/index.mjs';
import { node as node$4, Service as Service$4 } from './store.mjs';
import { effect } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, fn, orElseSucceed, scoped, catchCause, failCause, logWarning, andThen, fail, as, succeed, asVoid, orDie, forEach, catch as catch_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Ref } from '../../../schema/src/location.mjs';
import { hasInterruptsOnly, fromReasons, isInterruptReason, hasInterrupts } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { Item } from '../../../schema/src/session-inbox.mjs';
import { Service as Service$b } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { TaggedError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class DestinationNotFoundError extends TaggedError()(
  "Session.DestinationNotFoundError",
  { directory: AbsolutePath }
) {
}
class DestinationNotDirectoryError extends TaggedError()(
  "Session.DestinationNotDirectoryError",
  { directory: AbsolutePath }
) {
}
class DestinationUnavailableError extends TaggedError()(
  "Session.DestinationUnavailableError",
  { directory: AbsolutePath }
) {
}
class Service extends Service$b()("@opencode/SessionMove") {
}
const layer = effect(
  Service,
  gen(function* () {
    const fs = yield* FSUtil.Service;
    const global$1 = yield* Service$1;
    const projects = yield* Service$2;
    const locations = yield* Service$3;
    const store = yield* Service$4;
    const execution = yield* Service$5;
    const instances = yield* Service$6;
    const admission = yield* Service$7;
    const database = yield* Service$8;
    const bus = yield* Service$9;
    const get = fn("SessionMove.get")(function* (sessionID) {
      const session = yield* store.get(sessionID);
      if (!session) return yield* new NotFoundError({ sessionID });
      return session;
    });
    const resolveDestination = fn("SessionMove.resolveDestination")(function* (session, input) {
      const directory = AbsolutePath.make(
        resolvePath(session.location.directory, input.directory.trim(), global$1.home)
      );
      const info = yield* fs.stat(directory).pipe(orElseSucceed(() => void 0));
      if (!info) return yield* new DestinationNotFoundError({ directory });
      if (info.type !== "Directory") return yield* new DestinationNotDirectoryError({ directory });
      const project = yield* projects.resolve(directory);
      const destination = {
        location: Ref.make({ directory, workspaceID: input.workspaceID }),
        projectID: project.id,
        subpath: RelativePath.make(path__default.relative(project.directory, directory).replaceAll("\\", "/"))
      };
      yield* locations.contextEffect(destination.location).pipe(
        scoped,
        catchCause((cause) => {
          if (hasInterruptsOnly(cause))
            return failCause(fromReasons(cause.reasons.filter(isInterruptReason)));
          return logWarning("session move destination unavailable", { directory, cause }).pipe(
            andThen(fail(new DestinationUnavailableError({ directory })))
          );
        })
      );
      return destination;
    });
    const sourceUnavailable = fn("SessionMove.sourceUnavailable")(function* (session) {
      if (yield* execution.isActive(session.id)) return false;
      if (!(yield* fs.isDir(session.location.directory))) return true;
      return yield* Service$a.pipe(
        instances.provide(session),
        as(false),
        catchCause(
          (cause) => hasInterrupts(cause) ? failCause(fromReasons(cause.reasons.filter(isInterruptReason))) : succeed(true)
        )
      );
    });
    const service = Service.of({
      move: fn("SessionMove.move")(function* (input) {
        const session = yield* get(input.sessionID);
        const destination = yield* resolveDestination(session, input);
        const unavailable = yield* sourceUnavailable(session);
        const item = Item.make({
          type: "move",
          payload: destination,
          delivery: input.delivery ?? "steer"
        });
        yield* admission.serialized(
          input.sessionID,
          gen(function* () {
            const latest = yield* get(input.sessionID);
            if (unavailable && latest.location.directory === session.location.directory && latest.location.workspaceID === session.location.workspaceID && !(yield* execution.isActive(input.sessionID))) {
              const cancellations = (yield* moveIDs(database.db, input.sessionID)).map(
                (item2) => [InboxCancelled, { sessionID: input.sessionID, inboxID: item2.id }]
              );
              const moved = [Moved, { sessionID: input.sessionID, ...destination }];
              const first = cancellations[0];
              if (!first) return yield* bus.publish(...moved).pipe(asVoid);
              return yield* bus.publishAll([first, ...cancellations.slice(1), moved]);
            }
            yield* admission.admit({
              id: ID.create(),
              sessionID: input.sessionID,
              item
            }).pipe(orDie);
          })
        );
        yield* execution.wake(input.sessionID);
        const children = yield* store.list({ directory: session.location.directory, parentID: session.id });
        yield* forEach(
          children.filter((child) => child.location.workspaceID === session.location.workspaceID),
          (child) => service.move({
            sessionID: child.id,
            directory: destination.location.directory,
            workspaceID: input.workspaceID,
            delivery: input.delivery
          }).pipe(
            catch_(
              (error) => logWarning("session move did not reach child", { sessionID: child.id, error })
            )
          ),
          { discard: true }
        );
      })
    });
    return service;
  })
);
const node = makeGlobalNode({
  service: Service,
  layer,
  deps: [
    FSUtil.node,
    node$1,
    node$2,
    node$3,
    node$4,
    node$5,
    node$6,
    node$7,
    node$8,
    node$9,
    node$a
  ]
});

export { DestinationNotDirectoryError, DestinationNotFoundError, DestinationUnavailableError, Service, node };
