import * as ClaudeAccounts from "./accounts.mjs";
import { make as make$1 } from '../language-model/claude-agent-error.mjs';
import { fn, logInfo } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { getOrUndefined } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';
import { decodeUnknownOption, String } from '../../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const LAST = "last-account";
const key = (sessionID) => `accounts/${sessionID}`;
function make(input) {
  const read = fn("ClaudeAccounts.read")(function* (key2) {
    return getOrUndefined(decodeUnknownOption(String)(yield* input.storage.get(key2)));
  });
  const run = fn("ClaudeAccounts.run")(function* (request, configDirs) {
    const connection = request.connection;
    if (configDirs.length < 2 || connection?.ANTHROPIC_API_KEY || connection?.ANTHROPIC_AUTH_TOKEN) {
      return yield* input.sessions.run(request);
    }
    const own = request.sessionID ? yield* read(key(request.sessionID)) : void 0;
    const last = yield* read(LAST);
    const parent = !own && request.sourceID ? yield* read(key(request.sourceID)) : void 0;
    const from = own ?? parent ?? last;
    const start = from ? Math.max(0, configDirs.indexOf(from)) : 0;
    const dirs = [...configDirs.slice(start), ...configDirs.slice(0, start)];
    for (let i = 0; i < dirs.length; i++) {
      const dir = dirs[i];
      const attempt = watch(request.emit);
      yield* input.sessions.run({
        ...request,
        connection: { ...connection, CLAUDE_CONFIG_DIR: dir },
        emit: attempt.emit
      });
      const error = attempt.error();
      if (!error) {
        if (request.sessionID && dir !== own) yield* input.storage.set(key(request.sessionID), dir);
        if (dir !== last) yield* input.storage.set(LAST, dir);
        attempt.flush();
        return;
      }
      if (!error.limited || attempt.shown() || i === dirs.length - 1) {
        attempt.flush();
        return;
      }
      yield* logInfo("Claude account refused the request, retrying on the next one", {
        from: dir,
        to: dirs[i + 1]
      });
    }
  });
  return { run };
}
function watch(emit) {
  const failure = make$1();
  let held = [];
  let error;
  const flush = () => {
    if (!held) return;
    const messages = held;
    held = void 0;
    for (const message of messages) emit(message);
  };
  return {
    emit(message) {
      const failed = failure(message);
      if (failed) error = failed;
      if (!held) {
        emit(message);
        return;
      }
      const visible = message.type === "stream_event" || message.type === "assistant" && !message.error;
      if (!visible) {
        held.push(message);
        return;
      }
      flush();
      emit(message);
    },
    flush,
    shown: () => held === void 0,
    error: () => error
  };
}

export { LAST, key, make };
