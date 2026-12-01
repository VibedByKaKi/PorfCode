import * as ShellTool from "./shell.mjs";
import '../../../../ai/src/decision.mjs';
import '../../../../ai/src/embedding.mjs';
import '../../../../ai/src/image.mjs';
import '../../../../ai/src/route/media.mjs';
import '../../../../ai/src/schema/ids.mjs';
import '../../../../ai/src/schema/options.mjs';
import '../../../../ai/src/schema/messages.mjs';
import '../../../../ai/src/schema/events.mjs';
import { ToolFailure } from '../../../../ai/src/schema/errors.mjs';
import '../../../../ai/src/route/client.mjs';
import '../../../../ai/src/utils/json.mjs';
import '../../../../ai/src/protocols/shared.mjs';
import '../../../../ai/src/speech.mjs';
import '../../../../ai/src/transcription.mjs';
import '../../../../ai/src/video.mjs';
import '../../../../ai/src/ai.mjs';
import '../../../../ai/src/route/executor.mjs';
import '../../../../ai/src/media.mjs';
import '../../../../ai/src/generation.mjs';
import '../../../../ai/src/provider-error.mjs';
import { Service as Service$1 } from '../../agent.mjs';
import { Service as Service$8 } from '../../bus.mjs';
import { Parent } from '../../codemode/tool.mjs';
import '../../../../util/src/process.mjs';
import { typeFollowing } from '../../environment/files.mjs';
import { workingDirectoryResolver } from '../../environment/environment.mjs';
import { Service as Service$7 } from '../../flag.mjs';
import { Service as Service$2 } from '../../job.mjs';
import { Service as Service$3 } from '../../file-access.mjs';
import { Service as Service$6, invocation } from '../../permission.mjs';
import { NonNegativeInt } from '../../../../schema/src/schema.mjs';
import { Service } from '../../session.mjs';
import '../../../../schema/src/session-message.mjs';
import '../../../../schema/src/session.mjs';
import { NotFoundError, Service as Service$4 } from '../../shell.mjs';
import { requests } from '../../shell/permissions.mjs';
import { Service as Service$5, Event, name as name$1 } from '../../shell/select.mjs';
import { notification, output, notice, interrupted, metadata } from '../../shell/result.mjs';
import { toolFailure } from '../runtime.mjs';
import { fnUntraced, option, catch as catch_, logWarning, ignore, asVoid, tap, map, onInterrupt, void as void_, catchTag, fn, gen, forEach, fail, forkScoped, runSyncWith, context, uninterruptibleMask, andThen, interruptible, forkChild, raceFirst, timeoutOption, flatMap, succeed as succeed$1, as, ensuring, annotateSpans, mapError, orDie } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { isSome } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { make, succeed, await as _await, isDone } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Deferred.mjs';
import { currentTimeMillis } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Clock.mjs';
import { Struct, optionalKey, Boolean, String, Number, NullOr } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { omit } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';
import { fromRules } from '../../permission/policy.mjs';
import { runForEach } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { interrupt } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Fiber.mjs';

const name = "shell";
const DEFAULT_TIMEOUT_MS = 2 * 60 * 1e3;
const CODE_MODE_TIMEOUT_MS = 10 * 60 * 1e3;
const INTERRUPT_WAIT = "500 millis";
const BACKGROUND_INSTRUCTION = "You will be notified automatically when the command finishes. The notification will include the command's output. Unless the user explicitly asks otherwise, DO NOT poll for completion, even if you need the final result to continue. Repeatedly sleeping and reading or searching the output file is polling, not useful work. You may read the current output if it lets you do useful work now, but do not repeatedly check it while waiting for the command to finish. Keep working on anything that does not depend on the result. If you have nothing else to do, end your response; you will be resumed automatically when the command finishes.";
const OS = process.platform === "darwin" ? "macOS" : process.platform === "win32" ? "Windows" : process.platform === "linux" ? "Linux" : process.platform;
const description = (shell, codeMode = false) => [
  "Execute a shell command and return its output.",
  ...shell ? [`Commands run on ${OS} using ${shell}.`] : [],
  "Quote file paths containing spaces or special characters.",
  "Prefer dedicated tools over shell commands when possible.",
  "When output is large, the full result is saved to a file and a truncated preview is returned.",
  "Rely on automatic truncation unless filtering the output is more useful.",
  "Commands still running after their timeout move to the background.",
  // Code Mode has no background parameter.
  ...codeMode ? [] : ["Background commands return immediately, and you will be notified when they complete."],
  "The current session ID is available in the OPENCODE_SESSION_ID environment variable."
].join(" ");
const timeoutInput = (foreground) => optionalKey(NonNegativeInt).annotate({
  description: `Optional timeout in milliseconds (default ${foreground}). When it expires, a foreground command moves to the background and a background command is stopped.`
});
const Input = Struct({
  command: String.annotate({ description: "Shell command string to execute" }),
  workdir: optionalKey(String).annotate({
    description: "Working directory to execute the command in. Defaults to the current working directory. When possible, avoid changing directories in the command and set the working directory here instead."
  }),
  timeout: timeoutInput(DEFAULT_TIMEOUT_MS),
  background: optionalKey(Boolean).annotate({
    description: "Run the command in the background and return immediately (useful for dev servers and long-running builds). You do not need to use '&' at the end of the command when using this parameter. You will be notified when it completes. DO NOT poll for completion."
  })
});
const CodeModeInput = Struct({
  ...omit(Input.fields, ["background"]),
  timeout: timeoutInput(CODE_MODE_TIMEOUT_MS)
});
const StructuredOutput = Struct({
  shellID: optionalKey(String).annotate({
    description: "Present only while the command is still running in the background. You will be notified when it exits. A result without shellID is final."
  }),
  exitCode: NullOr(Number).annotate({
    description: "The exit code once the command has exited: 0 means success. null while it is still running, or when a signal ended it."
  }),
  signal: optionalKey(String).annotate({ description: "The signal that ended the command, if any" }),
  killed: optionalKey(String).annotate({
    description: "Why the command ended without an exit code, when the reason is known: the machine's worker restarted or lost the process, or the local process daemon stopped"
  }),
  fullOutputPath: optionalKey(String).annotate({
    description: "File with the full output, when output was truncated or the command is running in the background"
  }),
  pid: optionalKey(NonNegativeInt).annotate({
    description: "Process ID while the command is running in the background"
  }),
  wallTimeSeconds: Number.annotate({ description: "Seconds since the command started" }),
  output: String.annotate({
    description: "Combined stdout and stderr as one string; there are no separate stdout or stderr fields. While shellID is present it is a notice instead, and the full output streams to fullOutputPath."
  })
});
const resultMessages = (output, timeout) => {
  const notice$1 = output.status === "running" ? BACKGROUND_INSTRUCTION : notice(output, timeout);
  return [...output.output ? [output.output] : [], ...notice$1 ? [notice$1] : []];
};
const toolResult = (output, timeout) => {
  return {
    output: {
      ...omit(output, ["exit", "status", "truncated", "timeout"]),
      exitCode: output.exit ?? null
    },
    content: resultMessages(output, timeout).map((text) => ({
      type: "text",
      text
    })),
    metadata: {
      status: output.status,
      ...metadata(output),
      ...output.shellID !== void 0 ? { shellID: output.shellID } : {},
      ...output.pid !== void 0 ? { pid: output.pid } : {}
    }
  };
};
const wallTimeSeconds = (time, end) => Math.max(0, end - time.started) / 1e3;
const backgroundText = (info, timeout) => [
  `Command moved to the background (shell ID: ${info.id}).`,
  ...info.pid === void 0 ? [] : [`PID: ${info.pid}`],
  `Output is streaming to: ${info.file}`,
  ...timeout === void 0 ? [] : [
    "",
    `The command did not finish within its timeout of ${timeout / 1e3} seconds and was moved to the background. Do not start another copy while it is running.`
  ]
].join("\n");
const backgroundResult = (info, now, timeout) => ({
  output: backgroundText(info, timeout),
  wallTimeSeconds: wallTimeSeconds(info.time, now),
  shellID: info.id,
  fullOutputPath: info.file,
  ...info.pid === void 0 ? {} : { pid: info.pid },
  truncated: false,
  status: "running"
});
const notify = fnUntraced(function* (sessions, jobs, input) {
  const info = (yield* jobs.wait({ id: input.id })).info;
  if (!info || info.status === "running") return;
  const output = info.status === "completed" ? yield* _await(input.settled) : void 0;
  const text = output ? info.output ?? "" : info.status === "error" ? info.error ?? "Command failed" : "Cancelled";
  yield* sessions.synthetic({
    ...info.notificationID ? { id: info.notificationID } : {},
    sessionID: input.sessionID,
    description: input.command,
    ...notification({
      jobID: input.id,
      shellID: input.shellID,
      command: input.command,
      state: info.status,
      text,
      output
    })
  }).pipe(catchTag("Session.NotFoundError", () => void_));
  if (info.notificationID) yield* jobs.completeBackground(info.notificationID);
});
const finished = fnUntraced(function* (shell, info) {
  const result = yield* shell.result(info);
  if (!result.capture) return yield* new NotFoundError({ id: info.id });
  const completed = result.info.time.completed ?? (yield* currentTimeMillis);
  return {
    ...output(result),
    status: "completed",
    wallTimeSeconds: wallTimeSeconds(result.info.time, completed),
    ...result.capture.truncated ? { fullOutputPath: result.info.file } : {}
  };
});
const startJob = fnUntraced(function* (jobs, shell, input) {
  const info = input.info;
  const settled = yield* make();
  const job = yield* jobs.start({
    // CodeMode children share a tool-call ID, but each shell must own its job.
    id: info.id,
    type: name,
    title: info.command,
    metadata: { sessionID: input.sessionID, shellID: info.id },
    recovery: {
      kind: "shell",
      sessionID: input.sessionID,
      shellID: info.id,
      command: info.command
    },
    ...input.notificationID ? { notificationID: input.notificationID } : {},
    background: input.background,
    run: finished(shell, info).pipe(
      tap((output) => succeed(settled, output)),
      map((output) => resultMessages(output, input.timeout?.()).join("\n\n")),
      // Interrupting the job (its registry closing) stops the command too, unless the server is handing its daemon
      // over: then the command keeps running for the next server.
      onInterrupt(
        () => shell.handoffPrepared() ? void_ : shell.stop(info.id, "killed").pipe(ignore, asVoid)
      )
    ),
    // Cancelling the job stops the command, keeping it and its output file.
    cancel: shell.stop(info.id, "killed").pipe(ignore, asVoid)
  });
  return { job, settled };
});
const backgroundToolResult = (info) => {
  const metadata = {
    shellID: info.id,
    status: "running",
    truncated: false,
    ...info.pid === void 0 ? {} : { pid: info.pid }
  };
  return {
    content: [backgroundText(info), BACKGROUND_INSTRUCTION].map((text) => ({
      type: "text",
      text
    })),
    metadata
  };
};
const reattach = fnUntraced(function* (input) {
  const { job, settled } = yield* startJob(input.jobs, input.shell, { ...input, background: true });
  const notifying = notify(input.sessions, input.jobs, {
    sessionID: input.sessionID,
    id: job.id,
    shellID: input.info.id,
    command: input.info.command,
    settled
  });
  const current = yield* input.shell.get(input.info.id).pipe(option);
  if (isSome(current) && current.value.status !== "running")
    return yield* notifying.pipe(
      catch_(
        (error) => logWarning("failed to report a recovered shell command", { id: input.info.id, error })
      )
    );
  yield* input.shell.watch(notifying);
});
const Plugin = {
  id: "opencode.tool.shell",
  effect: fn("ShellTool.Plugin")(function* (ctx) {
    const sessions = yield* Service;
    const agents = yield* Service$1;
    const jobs = yield* Service$2;
    const access = yield* Service$3;
    const currentWorkingDirectory = yield* workingDirectoryResolver;
    const shell = yield* Service$4;
    const shellSelect = yield* Service$5;
    const compatibleShell = shellSelect.resolve({ priority: "compat" });
    const permission = yield* Service$6;
    const flags = yield* Service$7;
    const prepare = fn("ShellTool.prepare")(function* (invocation$1, context, requested) {
      const workingDirectory = yield* currentWorkingDirectory;
      const target = invocation$1.cwd === requested.cwd ? requested.target : yield* access.resolve({
        path: invocation$1.cwd,
        base: requested.target.environment.id === workingDirectory.environment.id ? workingDirectory : requested.target,
        kind: "directory"
      });
      invocation$1.cwd = target.absolute;
      const timeout = invocation$1.timeout;
      const requests$1 = yield* requests(access, {
        command: invocation$1.command,
        program: invocation$1.shell,
        target,
        policy: gen(function* () {
          const session = yield* sessions.get(context.sessionID);
          const agent = yield* agents.resolve(context.agent);
          return fromRules(agent?.permissions ?? [], session.permissions ?? []);
        })
      });
      yield* forEach(
        requests$1,
        (request) => permission.assert({ ...request, ...invocation(context) }),
        { discard: true }
      );
      const workdir = yield* typeFollowing(target.environment.files, target.absolute).pipe(
        catchTag(
          "Environment.NotFound",
          () => fail(
            new Error(
              target.machine === void 0 ? `Working directory does not exist: ${target.absolute}` : `Working directory does not exist on ${target.machine}: ${target.absolute}`
            )
          )
        )
      );
      if (workdir !== "directory")
        return yield* fail(new Error(`Working directory is not a directory: ${target.absolute}`));
      return timeout;
    });
    const notifyWhenDone = (sessionID, id, shellID, command, settled) => shell.watch(notify(sessions, jobs, { sessionID, id, shellID, command, settled }));
    const cancelled = fnUntraced(function* (info, jobID) {
      yield* shell.stop(info.id, "killed").pipe(ignore);
      const result = yield* shell.result(info, { wait: INTERRUPT_WAIT });
      yield* jobs.cancel(jobID);
      const stopped = interrupted(result);
      return yield* new ToolFailure({
        message: stopped.message,
        // The notice ends the message; renderers show what precedes it as the output, like a finished call's.
        metadata: {
          interrupted: true,
          truncated: result.capture?.truncated ?? false,
          shellID: info.id,
          notice: stopped.notice
        }
      });
    });
    const bus = yield* Service$8;
    yield* bus.subscribe(Event.Updated).pipe(
      runForEach(() => ctx.tool.reload()),
      forkScoped({ startImmediately: true })
    );
    const runSync = runSyncWith(yield* context());
    yield* ctx.tool.transform((editor) => {
      const shellName = name$1(runSync(compatibleShell));
      editor.add({
        name,
        // With full_codemode, shell is allowed in Code Mode and pinned so the catalog always lists it.
        options: flags.current().full_codemode.enabled ? {
          codemode: {
            pinned: true,
            description: description(shellName, true),
            input: CodeModeInput
          }
        } : { codemode: false },
        description: description(shellName),
        input: Input,
        output: StructuredOutput,
        execute: (input, context) => {
          const background = "background" in input && input.background === true;
          const foreground = input.timeout || (context.codemode ? CODE_MODE_TIMEOUT_MS : DEFAULT_TIMEOUT_MS);
          const timeout = background ? input.timeout ?? 0 : foreground;
          let finalTimeout = timeout;
          return uninterruptibleMask(
            (restore) => gen(function* () {
              const stopped = yield* make();
              const listener = context.cancel ? yield* context.cancel.pipe(
                andThen(succeed(stopped, void 0)),
                interruptible,
                forkChild({ startImmediately: true })
              ) : void 0;
              const stoppedBeforeStart = _await(stopped).pipe(
                andThen(
                  fail(new ToolFailure({ message: "Command interrupted by the user before it started." }))
                )
              );
              const timeoutBackgrounds = !background && context.automation === void 0;
              return yield* gen(function* () {
                const workingDirectory = yield* currentWorkingDirectory;
                const cwd = input.workdir ?? workingDirectory.absolute;
                const target = yield* restore(
                  raceFirst(
                    access.resolve({
                      path: cwd,
                      base: input.workdir === void 0 ? workingDirectory : void 0,
                      kind: "directory"
                    }),
                    stoppedBeforeStart
                  )
                );
                const info = yield* shell.create(
                  {
                    command: input.command,
                    cwd,
                    // The environment a command runs in is settled from the requested working directory, before
                    // hooks run. A hook may move the directory; today that cannot change the environment.
                    environment: target.environment,
                    timeout,
                    shell: yield* compatibleShell,
                    // The call in the transcript that started the command, so clients can tell whose it is.
                    metadata: {
                      sessionID: context.sessionID,
                      callID: (yield* Parent) ?? context.id,
                      ...background ? { background: true } : {}
                    },
                    waited: timeoutBackgrounds,
                    toolCall: {
                      sessionID: context.sessionID,
                      assistantMessageID: context.messageID,
                      callID: context.id
                    }
                  },
                  (invocation) => gen(function* () {
                    invocation.env.AGENT = "1";
                    invocation.env.OPENCODE = "1";
                    invocation.env.AI_AGENT ||= "opencode";
                    invocation.env.OPENCODE_SESSION_ID = context.sessionID;
                    finalTimeout = yield* restore(
                      raceFirst(prepare(invocation, context, { cwd, target }), stoppedBeforeStart)
                    );
                    if (timeoutBackgrounds) invocation.timeout = 0;
                  })
                );
                yield* context.progress({ shellID: info.id });
                if (context.automation) {
                  const output = yield* restore(finished(shell, info)).pipe(
                    onInterrupt(() => shell.stop(info.id, "killed").pipe(ignore))
                  );
                  if (output.timeout)
                    return yield* new ToolFailure({ message: resultMessages(output, finalTimeout).join("\n\n") });
                  return output;
                }
                const { job, settled } = yield* startJob(jobs, shell, {
                  sessionID: context.sessionID,
                  info,
                  timeout: () => finalTimeout
                });
                if (yield* isDone(stopped)) return yield* cancelled(info, job.id);
                if (background) {
                  yield* jobs.background(job.id);
                  yield* notifyWhenDone(context.sessionID, job.id, info.id, info.command, settled);
                  return backgroundResult(info, yield* currentTimeMillis);
                }
                const waiting = jobs.block({ id: job.id, sessionID: context.sessionID });
                const blocked = finalTimeout > 0 ? waiting.pipe(
                  timeoutOption(finalTimeout),
                  flatMap(
                    (result2) => isSome(result2) ? succeed$1(result2.value) : jobs.background(job.id).pipe(
                      map(
                        (info2) => info2 ? { type: "backgrounded", info: info2, timedOut: true } : void 0
                      )
                    )
                  )
                ) : waiting;
                const outcome = yield* restore(
                  raceFirst(
                    blocked.pipe(map((result2) => ({ type: "settled", result: result2 }))),
                    _await(stopped).pipe(as({ type: "cancelled" }))
                  )
                ).pipe(
                  onInterrupt(
                    () => shell.handoffPrepared() ? void_ : jobs.cancel(job.id).pipe(ignore)
                  )
                );
                if (outcome.type === "cancelled") return yield* cancelled(info, job.id);
                const result = outcome.result;
                if (result?.type === "backgrounded") {
                  yield* shell.timeout(info.id, 0);
                  const elapsed = "timedOut" in result ? finalTimeout : void 0;
                  finalTimeout = 0;
                  yield* notifyWhenDone(context.sessionID, job.id, info.id, info.command, settled);
                  return backgroundResult(info, yield* currentTimeMillis, elapsed);
                }
                if (result?.info.status === "error")
                  return yield* fail(new Error(result.info.error ?? "Command failed"));
                if (result?.info.status === "cancelled") return yield* fail(new Error("Command cancelled"));
                return yield* _await(settled);
              }).pipe(ensuring(listener ? interrupt(listener) : void_));
            })
          ).pipe(
            // Shell spans, including the job that waits for a backgrounded command, name the call that started them.
            annotateSpans({
              "gen_ai.tool.call.id": context.id,
              ...background ? { "opencode.shell.background": true } : {}
            }),
            map((output) => toolResult(output, finalTimeout)),
            mapError(toolFailure(`Unable to execute command: ${input.command}`))
          );
        }
      });
    }).pipe(orDie);
  })
};

export { DEFAULT_TIMEOUT_MS, Input, Plugin, backgroundToolResult, name, reattach };
