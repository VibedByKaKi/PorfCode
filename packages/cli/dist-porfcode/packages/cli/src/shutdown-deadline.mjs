import * as ShutdownDeadline from "./shutdown-deadline.mjs";
import { pending } from '../../util/src/teardown.mjs';
import { seconds, millis, fromInputUnsafe, format } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { fnUntraced, runForkWith, context, acquireRelease, sync, gen, logInfo, sleep, logError } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const DEADLINE = seconds(10);
const LOG_FLUSH = millis(1500);
const install = fnUntraced(function* (input = DEADLINE) {
  const deadline = fromInputUnsafe(input);
  const fork = runForkWith(yield* context());
  let started = false;
  const expire = (signal) => gen(function* () {
    yield* logInfo("shutdown started", { signal });
    yield* sleep(deadline);
    const pending$1 = pending();
    process.stderr.write(report(`shutdown did not finish within ${format(deadline)}`, pending$1));
    yield* logError("shutdown deadline exceeded", {
      deadline: format(deadline),
      pending: pending$1.map((item) => `${item.label} for ${item.ms}ms`)
    });
    yield* sleep(LOG_FLUSH);
    yield* sync(() => process.exit(1));
  });
  const onSignal = (signal) => {
    if (started) {
      process.stderr.write(report(`received ${signal} again during shutdown`, pending()));
      process.exit(1);
    }
    started = true;
    fork(expire(signal));
  };
  const onHangup = () => process.kill(process.pid, "SIGTERM");
  const hangup = process.stdin.isTTY || process.stdout.isTTY;
  const off = () => {
    process.off("SIGTERM", onSignal);
    process.off("SIGINT", onSignal);
    process.off("SIGHUP", onHangup);
  };
  yield* acquireRelease(
    sync(() => {
      process.on("SIGTERM", onSignal);
      process.on("SIGINT", onSignal);
      if (hangup) process.on("SIGHUP", onHangup);
    }),
    // Once shutdown has started, keep listening: this release can run while a later finalizer is still stuck.
    () => sync(() => {
      if (!started) off();
    })
  );
});
function report(reason, pending) {
  const lines = pending.map((item) => `  ${(item.ms / 1e3).toFixed(1)}s  ${item.label}`);
  return [
    `${reason}; exiting. Still pending:`,
    ...lines.length > 0 ? lines : ["  nothing tracked; the stuck finalizer is outside any LayerNode layer"],
    ""
  ].join("\n");
}

export { DEADLINE, install };
