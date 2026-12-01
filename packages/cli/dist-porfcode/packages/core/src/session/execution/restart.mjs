import * as SessionRestart from "./restart.mjs";
import { isReadonlyArrayNonEmpty } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Array.mjs';
import { makeGlobalNode } from '../../../../util/src/effect/app-node.mjs';
import { ID } from '../../../../schema/src/shell.mjs';
import { Service as Service$a } from '../../blob-store.mjs';
import { node as node$3, Service as Service$4 } from '../../bus.mjs';
import { node as node$7, Service as Service$8 } from '../../database/database.mjs';
import '../../../../util/src/process.mjs';
import '../../environment/files.mjs';
import { Service as Service$b } from '../../environment/environment.mjs';
import { node as node$6, Service as Service$7 } from '../../instance/service.mjs';
import { node as node$4, Service as Service$5 } from '../../job.mjs';
import { sessionMarker } from '../../codemode/agents.mjs';
import { notice } from '../../codemode/job.mjs';
import { node as node$5, Service as Service$6 } from '../../session.mjs';
import { daemonNode, Service as Service$c } from '../../shell.mjs';
import { notice as notice$2 } from '../../tool/plugin/image-generate.mjs';
import { reattach, name, backgroundToolResult } from '../../tool/plugin/shell.mjs';
import { track, name as name$1, notice as notice$1 } from '../../tool/plugin/video-generate.mjs';
import { Service as Service$9 } from '../../video-generation.mjs';
import { Execution, Synthetic, Tool } from '../../../../schema/src/session-event.mjs';
import { node as node$2, Service as Service$3 } from '../execution.mjs';
import { incompleteAssistants } from '../history.mjs';
import '../../../../schema/src/session.mjs';
import { node as node$1, Service as Service$2 } from '../store.mjs';
import { notification } from '../../shell/result.mjs';
import { deliver } from '../subagent-completion.mjs';
import { start } from '../subagent-job.mjs';
import { Service as Service$1 } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';
import { effect } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Layer.mjs';
import { gen, scope, fnUntraced, as, catchTag, succeed, logWarning, catchCause, failCause, all, serviceOption, map, option, forEach, flatMap, addFinalizer, ignoreCause, catch as catch_, filter, ignore, forkIn, scoped, tap, void as void_, uninterruptible } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { hasInterruptsOnly } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { all as all$1, none, isNone, getOrUndefined } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { is } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const CONTINUE_AFTER_SERVER_RESTART = "The server restarted while you were working. Continue from where you left off without repeating completed work.";
const RESUME_EXHAUSTED = {
  type: "aborted",
  message: "Execution was interrupted repeatedly and will not be resumed automatically."
};
const DEFAULT_MAX_ATTEMPTS = 10;
class Service extends Service$1()("@opencode/SessionRestart") {
}
const layer = (options) => effect(
  Service,
  gen(function* () {
    const store = yield* Service$2;
    const execution = yield* Service$3;
    const bus = yield* Service$4;
    const jobs = yield* Service$5;
    const sessions = yield* Service$6;
    const instances = yield* Service$7;
    const db = (yield* Service$8).db;
    const scope$1 = yield* scope;
    const maxAttempts = DEFAULT_MAX_ATTEMPTS;
    const wake = fnUntraced(function* (sessionID) {
      const owner = yield* store.get(sessionID);
      if (owner && !owner.revert) yield* execution.wake(sessionID);
    });
    const prepareResume = fnUntraced(function* (sessionID) {
      const attempts = yield* store.countResume(sessionID);
      if (attempts === void 0) return false;
      if (attempts > maxAttempts) {
        yield* bus.publish(
          Execution.Failed,
          { sessionID, error: RESUME_EXHAUSTED },
          { commit: () => store.release(sessionID) }
        );
        return false;
      }
      yield* bus.publish(Synthetic, {
        sessionID,
        text: CONTINUE_AFTER_SERVER_RESTART,
        description: "Continuing after restart",
        metadata: { notice: "restart" }
      });
      return true;
    });
    const restartMessage = (background, recovery) => {
      if (recovery.kind === "codemode") return notice(background);
      const state = background.status === "running" ? "cancelled" : background.status;
      if (recovery.kind === "shell") {
        const text = background.status === "running" ? "Command cancelled because the server restarted" : state === "completed" ? background.output ?? "Command completed" : state === "error" ? background.error ?? "Command failed" : "Command cancelled";
        return {
          description: recovery.command,
          ...notification({
            jobID: background.id,
            shellID: recovery.shellID,
            command: recovery.command,
            state,
            text
          })
        };
      }
      if (recovery.kind === "video") {
        const body2 = background.status === "running" ? `Video request for ${recovery.path} couldn't be saved after the server restarted: its project folder no longer exists.` : state === "completed" ? background.output ?? `Video request finished. Saved video: ${recovery.path}.` : state === "error" ? background.error ?? `Video request failed for ${recovery.path}.` : `Video request for ${recovery.path} was cancelled.`;
        return {
          description: "Video generation",
          text: notice$1({ id: background.id, state, body: body2 }),
          metadata: { source: name$1, jobID: background.id, state, path: recovery.path }
        };
      }
      const body = background.status === "running" ? `Image request for ${recovery.path} was cancelled because the server restarted.` : state === "completed" ? background.output ?? `Image request finished. Saved image: ${recovery.path} (${recovery.model}).` : state === "error" ? background.error ?? `Image request failed for ${recovery.path}.` : `Image request for ${recovery.path} was cancelled.`;
      return {
        description: "Image generation",
        text: notice$2({ id: background.id, state, body }),
        metadata: {
          source: "generate_image",
          jobID: background.id,
          state,
          path: recovery.path
        }
      };
    };
    const recoverToolJob = fnUntraced(function* (background, recovery) {
      const delivered = yield* sessions.synthetic({
        id: background.notificationID,
        sessionID: recovery.sessionID,
        ...restartMessage(background, recovery),
        // Restart notices must not revive idle owners of long-lived background tools.
        // Interrupted executions resume separately after their notices are admitted.
        resume: false
      }).pipe(
        as(true),
        // The owner may be deleted after the pending row was read; the notice is owed
        // to nobody, so acknowledge the row instead of failing the whole sweep.
        catchTag("Session.NotFoundError", () => succeed(true)),
        // Retain the owner's row: the conflict proves another item already owns the ID,
        // so deleting it would lose the notice without admitting anything.
        catchTag(
          "Session.SyntheticConflictError",
          (error) => logWarning("Failed to admit recovered tool notification due to ID conflict", {
            notificationID: background.notificationID,
            sessionID: recovery.sessionID,
            error
          }).pipe(as(false))
        ),
        catchCause(
          (cause) => hasInterruptsOnly(cause) ? failCause(cause) : logWarning("Unexpected failure delivering recovered tool notification", {
            notificationID: background.notificationID,
            sessionID: recovery.sessionID,
            cause
          }).pipe(as(false))
        )
      );
      if (!delivered) return;
      yield* jobs.completeBackground(background.notificationID);
    });
    const recoverVideoJob = fnUntraced(function* (background, recovery, notices) {
      if (background.status !== "running") return yield* recoverToolJob(background, recovery);
      const session = yield* store.get(recovery.sessionID);
      const services = session ? yield* all([
        serviceOption(Service$9),
        serviceOption(Service$a),
        serviceOption(Service$b)
      ]).pipe(
        map((found) => all$1(found)),
        instances.provide(session),
        catchTag("FileSystem.DirectoryNotFoundError", () => succeed(none()))
      ) : none();
      if (isNone(services)) return yield* recoverToolJob(background, recovery);
      const [videos, blobs, environment] = services.value;
      yield* track({
        jobs,
        sessions: notices,
        videos,
        blobs,
        files: environment.files,
        scope: scope$1,
        notificationID: background.notificationID,
        sessionID: recovery.sessionID,
        videoID: recovery.videoID,
        path: recovery.path
      });
    });
    const shellOf = fnUntraced(function* (sessionID) {
      const session = yield* store.get(sessionID);
      if (!session) return void 0;
      return yield* serviceOption(Service$c).pipe(
        instances.provide(session),
        map(getOrUndefined),
        // The session's directory is gone: its commands are reported like any lost background work.
        catchTag("FileSystem.DirectoryNotFoundError", () => succeed(void 0))
      );
    });
    const recoverShellJob = fnUntraced(function* (background, recovery, notices, reattached) {
      const shell = background.status === "running" ? yield* shellOf(recovery.sessionID) : void 0;
      const info = shell && is(ID)(recovery.shellID) ? yield* shell.get(recovery.shellID).pipe(option) : none();
      if (!shell || isNone(info)) return yield* recoverToolJob(background, recovery);
      reattached.add(info.value.id);
      yield* reattach({
        shell,
        jobs,
        sessions: notices,
        sessionID: recovery.sessionID,
        info: info.value,
        notificationID: background.notificationID
      });
    });
    const settleBackgroundedCalls = fnUntraced(function* (sessionID, notices, reattached) {
      const calls = (yield* incompleteAssistants(db, sessionID)).flatMap(
        (message) => message.type === "assistant" ? message.content.flatMap(
          (part) => part.type === "tool" && part.name === name && part.state.status === "running" ? [{ assistantMessageID: message.id, part }] : []
        ) : []
      );
      if (calls.length === 0) return;
      const shell = yield* shellOf(sessionID);
      if (!shell) return;
      yield* forEach(
        calls,
        fnUntraced(function* (call) {
          const info = yield* shell.byToolCall({
            sessionID,
            assistantMessageID: call.assistantMessageID,
            callID: call.part.id
          });
          if (!info) return;
          const result = backgroundToolResult(info);
          if (!isReadonlyArrayNonEmpty(result.content)) return;
          yield* bus.publish(Tool.Success, {
            sessionID,
            assistantMessageID: call.assistantMessageID,
            id: call.part.id,
            content: result.content,
            metadata: result.metadata,
            executed: call.part.executed === true
          });
          if (reattached.has(info.id)) return;
          yield* reattach({ shell, jobs, sessions: notices, sessionID, info });
        }),
        { discard: true }
      );
    });
    const deliverSubagentSafe = fnUntraced(function* (notices, notificationID, recovery, result) {
      yield* deliver(notices, jobs, {
        ...result,
        recovery,
        notificationID
      }).pipe(
        // A deleted parent owes nothing to the report; clear its row.
        catchTag("Session.NotFoundError", () => jobs.completeBackground(notificationID)),
        // Retain the outbox row for the next boot: the notification ID is
        // already owned by another item, so deleting it would lose the report.
        catchTag(
          "Session.SyntheticConflictError",
          (error) => logWarning("Failed to admit recovered subagent notification due to ID conflict", {
            notificationID,
            parentSessionID: recovery.parentSessionID,
            childSessionID: recovery.childSessionID,
            error
          })
        ),
        // One bad row must never abort the sweep for other Sessions. A deleted parent
        // is acknowledged; any other failure keeps the row for the next boot.
        catchCause(
          (cause) => hasInterruptsOnly(cause) ? failCause(cause) : store.get(recovery.parentSessionID).pipe(
            flatMap(
              (parent) => parent === void 0 ? jobs.completeBackground(notificationID) : logWarning("Unexpected failure delivering recovered subagent notification", {
                notificationID,
                parentSessionID: recovery.parentSessionID,
                childSessionID: recovery.childSessionID,
                cause
              })
            )
          )
        )
      );
    });
    const recoverSubagent = fnUntraced(function* (background, recovery, notices) {
      const child = yield* store.get(recovery.childSessionID);
      if (!child || child.parentID !== recovery.parentSessionID || !(yield* store.get(recovery.parentSessionID))) {
        yield* jobs.completeBackground(background.notificationID);
        return false;
      }
      if (background.status !== "running") {
        yield* deliverSubagentSafe(notices, background.notificationID, recovery, background);
        return false;
      }
      if (yield* execution.isActive(recovery.childSessionID)) return false;
      if (!(yield* prepareResume(recovery.childSessionID))) {
        yield* deliverSubagentSafe(notices, background.notificationID, recovery, {
          status: "error",
          error: RESUME_EXHAUSTED.message
        });
        return false;
      }
      return true;
    });
    return Service.of({
      resumeSuspendedSessions: gen(function* () {
        const active = yield* execution.active;
        const pending = yield* jobs.pendingBackground;
        const children = new Set(
          pending.flatMap(
            (background) => background.status === "running" && background.recovery.kind === "subagent" ? [background.recovery.childSessionID] : []
          )
        );
        yield* store.releaseOrphanedChildClaims();
        for (const { status, recovery, error } of pending) {
          if (status !== "cancelled" || recovery.kind !== "subagent" || error !== void 0) continue;
          if (!active.has(recovery.childSessionID) && !children.has(recovery.childSessionID)) {
            yield* store.release(recovery.childSessionID);
          }
        }
        const suspended = new Set(
          [...yield* store.listSuspended(), ...children].filter((sessionID) => !active.has(sessionID))
        );
        const state = { defer: true };
        const wakes = /* @__PURE__ */ new Set();
        yield* addFinalizer(
          () => gen(function* () {
            state.defer = false;
            yield* forEach(wakes, (sessionID) => ignoreCause(wake(sessionID)), { discard: true });
            suspended.clear();
          })
        );
        const notices = {
          synthetic: (input) => sessions.synthetic({ ...input, resume: false }).pipe(
            tap(() => {
              if (suspended.has(input.sessionID)) return void_;
              if (!state.defer) return wake(input.sessionID);
              wakes.add(input.sessionID);
              return void_;
            }),
            uninterruptible
          )
        };
        const recoverable = fnUntraced(function* (background) {
          return (yield* jobs.get(background.id))?.status !== "running";
        });
        const reattached = /* @__PURE__ */ new Set();
        yield* forEach(
          pending,
          fnUntraced(function* (background) {
            const recovery = background.recovery;
            if (recovery.kind === "subagent" || !(yield* recoverable(background))) return;
            if (recovery.kind === "shell") return yield* recoverShellJob(background, recovery, notices, reattached);
            if (recovery.kind === "video") return yield* recoverVideoJob(background, recovery, notices);
            yield* recoverToolJob(background, recovery);
          }),
          { discard: true }
        );
        yield* forEach(
          suspended,
          (sessionID) => settleBackgroundedCalls(sessionID, notices, reattached).pipe(
            catch_(
              (error) => logWarning("failed to settle backgrounded shell calls", { sessionID, error })
            )
          ),
          { discard: true }
        );
        const resumable = [];
        yield* forEach(
          pending,
          fnUntraced(function* (background) {
            const recovery = background.recovery;
            if (recovery.kind !== "subagent" || !(yield* recoverable(background))) return;
            if (yield* recoverSubagent(background, recovery, notices)) resumable.push({ background, recovery });
          }),
          { discard: true }
        );
        const resumed = yield* execution.active;
        const direct = yield* filter(
          (yield* store.listSuspended()).filter((sessionID) => !resumed.has(sessionID) && !children.has(sessionID)),
          fnUntraced(function* (sessionID) {
            const session = yield* store.get(sessionID);
            if (session && sessionMarker(session.id, session.metadata) !== void 0) {
              suspended.delete(sessionID);
              yield* store.release(sessionID);
              return false;
            }
            return yield* prepareResume(sessionID);
          })
        );
        yield* forEach(
          direct,
          fnUntraced(function* (sessionID) {
            suspended.delete(sessionID);
            yield* execution.resume(sessionID).pipe(ignore, forkIn(scope$1));
          }),
          { concurrency: "unbounded", discard: true }
        );
        yield* forEach(
          resumable,
          fnUntraced(function* ({ background, recovery }) {
            yield* start(jobs, execution, recovery, background.notificationID);
            suspended.delete(recovery.childSessionID);
          }),
          { discard: true }
        );
      }).pipe(scoped)
    });
  })
);
const node = makeGlobalNode({
  service: Service,
  layer: layer(),
  deps: [
    node$1,
    node$2,
    node$3,
    node$4,
    node$5,
    node$6,
    node$7,
    daemonNode
  ]
});

export { Service, layer, node };
