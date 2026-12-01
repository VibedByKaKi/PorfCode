import * as ClaudeWebSearchProvider from "./websearch.mjs";
import { LAST } from './claude/accounts.mjs';
import { connectionEnv, configDirs, withoutDefaultFolder } from './claude/query-options.mjs';
import { search as search$1 } from './claude/websearch.mjs';
import { ID } from './provider.mjs';
import { fn, gen, forkScoped, fail, option } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { filter, runForEach } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { getOrUndefined } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Option.mjs';

const register = fn("ClaudeWebSearchProvider.register")(function* (ctx, io) {
  const state = { connected: (yield* ctx.integration.connection.active(ID)) !== void 0 };
  yield* ctx.websearch.transform((editor) => {
    if (!state.connected) return;
    editor.add({ id: ID, name: "Claude Agent", execute: (input) => search(ctx, io, input.query) });
  });
  yield* ctx.event.subscribe({ types: ["credential.switched"] }).pipe(
    filter((event) => String(event.data.integrationID) === ID),
    runForEach(
      () => gen(function* () {
        state.connected = (yield* ctx.integration.connection.active(ID)) !== void 0;
        yield* ctx.websearch.reload();
      })
    ),
    forkScoped({ startImmediately: true })
  );
});
const search = fn("ClaudeWebSearchProvider.search")(function* (ctx, io, query) {
  const executable = io.which();
  if (!executable) return yield* fail(new Error("Install Claude Code and run `claude auth login` first"));
  const provider = getOrUndefined(yield* ctx.provider.get({ providerID: ID }).pipe(option));
  const connection = connectionEnv({
    settings: provider?.data.settings,
    headers: provider?.data.headers,
    body: provider?.data.body
  });
  const last = yield* ctx.storage.get(LAST);
  const dir = configDirs(provider?.data.settings?.configDir).find((dir2) => dir2 === last);
  return yield* search$1({
    executable,
    io,
    connection: withoutDefaultFolder(
      dir ? { ...connection, CLAUDE_CONFIG_DIR: dir } : connection,
      io
    ),
    query
  });
});

export { register };
