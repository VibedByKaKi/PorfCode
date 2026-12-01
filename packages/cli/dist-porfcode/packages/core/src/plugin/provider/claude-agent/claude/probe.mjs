import * as ClaudeProbe from "./probe.mjs";
import { load } from './sdk.mjs';
import { TaggedError, Defect } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, acquireUseRelease, sync, gen, tryPromise, timeoutOrElse, fail, catch as catch_, logWarning } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

class ProbeError extends TaggedError()("ClaudeProbe.ProbeError", {
  cause: Defect()
}) {
}
const MINIMUM_VERSION = "2.1.248";
const CONTEXT_DISCOVERY_VERSION = "2.1.257";
function versionError(version) {
  if (version && atLeast(version, MINIMUM_VERSION)) return;
  const message = version ? `Claude Code ${version} is too old; ${MINIMUM_VERSION} or later is required.` : "Claude Code did not report its version, so compatibility could not be checked.";
  return new Error(`${message} Run \`claude update\`.`);
}
function atLeast(version, minimum) {
  const parse = (value) => value.split(/[-+]/)[0].split(".").map(Number);
  const current = parse(version);
  const required = parse(minimum);
  const index = required.findIndex((part, position) => (current[position] ?? 0) !== part);
  return index === -1 || (current[index] ?? 0) > required[index];
}
const run = fn("ClaudeProbe.run")(function* (options) {
  const stop = Promise.withResolvers();
  return yield* acquireUseRelease(
    tryPromise({
      try: async () => {
        const { query } = await load();
        return query({ prompt: waitFor(stop.promise), options: { ...options, persistSession: false } });
      },
      catch: (cause) => new ProbeError({ cause })
    }),
    (session) => gen(function* () {
      const init = yield* tryPromise({
        try: () => session.initializationResult(),
        catch: (cause) => new ProbeError({ cause })
      }).pipe(
        timeoutOrElse({
          duration: "30 seconds",
          orElse: () => fail(new ProbeError({ cause: new Error("claude did not start within 30 seconds") }))
        })
      );
      const version = init.claude_code_version;
      const models = init.models.map((model) => ({ ...model }));
      if (version && atLeast(version, CONTEXT_DISCOVERY_VERSION)) yield* discoverContext(session, models);
      return { version, account: init.account, models };
    }),
    (session) => sync(() => {
      stop.resolve();
      session.close();
    })
  );
});
const discoverContext = fn("ClaudeProbe.discoverContext")(
  function* (session, models) {
    for (const model of models) {
      if (model.value === "default") continue;
      yield* tryPromise(async () => {
        await session.setModel(model.value);
        const usage = await session.getContextUsage({ detail: "summary" });
        if (!Number.isSafeInteger(usage.rawMaxTokens) || usage.rawMaxTokens <= 0) {
          throw new Error("Claude Code did not report a valid context window");
        }
        model.contextWindow = usage.rawMaxTokens;
      }).pipe(
        catch_(
          (error) => logWarning("Claude Code context discovery failed", {
            model: model.value,
            cause: error.cause
          })
        )
      );
    }
  },
  timeoutOrElse({
    duration: "30 seconds",
    // A stuck control must not become a login failure. Closing this query cancels the pending request.
    orElse: () => logWarning("Claude Code context discovery timed out; undiscovered models use conservative limits")
  })
);
function isLoggedIn(account) {
  return account.tokenSource !== "none" || account.apiKeySource !== void 0;
}
function loginMessage(configDir) {
  if (!configDir) return "Claude Code is not logged in. Run `claude auth login` in a terminal.";
  if (process.platform === "win32")
    return `Claude Code is not logged in. Run \`$env:CLAUDE_CONFIG_DIR = "${configDir}"; claude auth login\` in PowerShell.`;
  return `Claude Code is not logged in. Run \`CLAUDE_CONFIG_DIR="${configDir}" claude auth login\` in a terminal.`;
}
async function* waitFor(done) {
  await done;
}

export { ProbeError, isLoggedIn, loginMessage, run, versionError };
