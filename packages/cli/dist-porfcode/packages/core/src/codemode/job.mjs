import * as CodeModeJob from "./job.mjs";
import { ascending } from '../../../schema/src/identifier.mjs';
import { m as mimeTypesExports } from '../../../../_virtual/index6.mjs';
import { Service as Service$1 } from '../flag.mjs';
import { BlockingParent } from '../job.mjs';
import { render } from '../session/background-result.mjs';
import { Service } from '../tool-output.mjs';
import { fnUntraced, serviceOption, fn, uninterruptibleMask, gen, flatMap, void as void_, provideService, interruptible, exit, failCause, fail, timeoutOption, onInterrupt, interrupt, forEach, succeed as succeed$2, catchDefect, catchTag, forkIn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { all, isNone, none, isSome } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { make as make$1, isDone, done, await as _await, succeed as succeed$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { isSuccess, succeed, isFailure } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Exit.mjs';
import { hasInterruptsOnly, pretty } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Cause.mjs';
import { millis } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { makeUnsafe } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Semaphore.mjs';
import { Reference } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Context.mjs';

function notice(job) {
  const state = job.status === "running" ? "cancelled" : job.status;
  const body = job.status === "running" ? "Interrupted by server restart." : job.output ?? job.error ?? state;
  return {
    description: "Script",
    text: render(`kind="codemode" id="${job.id}" state="${state}"`, body),
    metadata: { source: "codemode", jobID: job.id, state }
  };
}
const BLOCK_TIMEOUT = "2 minutes";
const Current = Reference("@opencode/CodeModeJob", { defaultValue: () => void 0 });
const make = fnUntraced(function* (jobs, synthetic, scope) {
  const services = all({
    flags: yield* serviceOption(Service$1),
    output: yield* serviceOption(Service)
  });
  if (isNone(services)) return;
  const { flags, output } = services.value;
  const truncate = fnUntraced(function* (text) {
    const bounded = yield* output.truncate({ content: [{ type: "text", text }] });
    return bounded.content.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n");
  });
  return fn("CodeModeJob.execute")(function* (context, execute, options) {
    if (!(yield* flags.enabled("full_codemode"))) return yield* execute(context);
    const id = `cm_${ascending()}`;
    const sessionID = context.sessionID;
    const result = yield* make$1();
    const detached = yield* make$1();
    const progress = makeUnsafe(1);
    return yield* uninterruptibleMask(
      (restore) => gen(function* () {
        yield* context.progress({ background: true });
        yield* jobs.start({
          id,
          type: "codemode",
          title: "Code Mode script",
          recovery: { kind: "codemode", sessionID, jobID: id },
          run: gen(function* () {
            const exit$1 = yield* execute({
              ...context,
              progress: (update) => progress.withPermit(
                isDone(detached).pipe(
                  // The background flag tells clients this script can move to the background.
                  flatMap((done) => done ? void_ : context.progress({ ...update, background: true }))
                )
              )
            }).pipe(provideService(BlockingParent, id), interruptible, exit);
            const single = isSuccess(exit$1) && exit$1.value.metadata?.truncated === void 0 && exit$1.value.content.filter((part) => part.type === "text").length === 1;
            const bounded = single ? succeed(yield* output.truncate(exit$1.value)) : exit$1;
            yield* done(result, bounded);
            if (isFailure(exit$1) && hasInterruptsOnly(exit$1.cause)) return yield* failCause(exit$1.cause);
            const text2 = isFailure(bounded) ? pretty(bounded.cause) : bounded.value.content.flatMap((part) => part.type === "text" ? [part.text] : []).join("\n");
            const body = single ? text2 : yield* truncate(text2);
            if (isFailure(exit$1) || exit$1.value.metadata?.error === true) return yield* fail(new Error(body));
            return body;
          })
        });
        const blocked = options?.background ? none() : yield* restore(
          jobs.block({ id, sessionID }).pipe(
            timeoutOption(
              options?.timeout === void 0 ? BLOCK_TIMEOUT : millis(options.timeout)
            )
          )
        ).pipe(onInterrupt(() => jobs.cancel(id)));
        if (isSome(blocked) && blocked.value?.type === "finished") return yield* _await(result);
        const job = yield* jobs.background(id);
        if (!job?.notificationID) return yield* interrupt;
        const notificationID = job.notificationID;
        yield* progress.withPermit(succeed$1(detached, void 0));
        yield* gen(function* () {
          const { info } = yield* jobs.wait({ id });
          if (!info || info.status === "cancelled") return;
          const exit$1 = yield* _await(result).pipe(exit);
          const files = isSuccess(exit$1) ? exit$1.value.content.filter((part) => part.type === "file") : [];
          const paths = yield* forEach(files, (file) => {
            const prefix = `data:${file.mime};base64,`;
            if (!file.uri.startsWith(prefix)) return succeed$2(file.uri);
            const ext = mimeTypesExports.extension(file.mime);
            return output.save(Buffer.from(file.uri.slice(prefix.length), "base64"), ext ? `.${ext}` : "").pipe(catchDefect(() => succeed$2(`Could not save ${file.mime} attachment.`)));
          });
          const message = notice(
            paths.length ? { ...info, output: yield* truncate([info.output ?? info.error, ...paths].join("\n")) } : info
          );
          yield* synthetic({ id: notificationID, sessionID, ...message }).pipe(
            catchTag("Session.NotFoundError", () => void_)
          );
          yield* jobs.completeBackground(notificationID);
        }).pipe(interruptible, forkIn(scope));
        const text = `Script ${id} is still running; its result will arrive in this session.`;
        return {
          content: [{ type: "text", text }],
          output: { output: text, toolCalls: [], files: [] },
          metadata: { jobID: id }
        };
      })
    );
  });
});

export { Current, make, notice };
