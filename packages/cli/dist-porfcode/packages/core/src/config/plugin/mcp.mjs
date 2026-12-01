import * as ConfigMcpPlugin from "./mcp.mjs";
import { define } from '../../../../plugin/src/effect/plugin.mjs';
import '../../../../schema/src/config.mjs';
import { Service } from '../../config.mjs';
import { Service as Service$1 } from '../../mcp/index.mjs';
import { fn, tap, sync, andThen, catchCause, logError, ignore, forkScoped } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { filter, runForEach } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const Plugin = define({
  id: "opencode.config.mcp",
  effect: fn(function* (ctx) {
    yield* register(ctx.event.subscribe({ types: ["config.updated"] }));
  })
});
const register = fn("ConfigMCPPlugin.register")(function* (events) {
  const config = yield* Service;
  const mcp = yield* Service$1;
  const loaded = { entries: [] };
  yield* events.pipe(
    filter((event) => event.type === "config.updated"),
    runForEach(
      () => config.entries().pipe(
        tap((entries) => sync(() => loaded.entries = entries)),
        andThen(mcp.reload()),
        catchCause((cause) => logError("failed to reload MCP config", { cause }))
      )
    ),
    ignore,
    forkScoped({ startImmediately: true })
  );
  loaded.entries = yield* config.entries();
  yield* mcp.transform((editor) => {
    const documents = loaded.entries.filter((entry) => entry.type === "document");
    const timeout = Object.assign(
      {},
      ...documents.flatMap((entry) => entry.info.mcp?.timeout ? [entry.info.mcp.timeout] : [])
    );
    const servers = /* @__PURE__ */ new Map();
    for (const document of documents) {
      for (const [name, server] of Object.entries(document.info.mcp?.servers ?? {})) {
        servers.set(name, server);
      }
    }
    for (const [name, server] of servers) {
      if (editor.get(name)) continue;
      editor.set(name, { ...server, timeout: { ...timeout, ...server.timeout } });
    }
  });
});

export { Plugin, register };
