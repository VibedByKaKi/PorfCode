import * as McpCodeModeDefaultsPlugin from "./mcp-codemode-defaults.mjs";
import { define } from '../../../plugin/src/effect/plugin.mjs';
import { fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const urls = [/^https:\/\/executor\.sh\/[^/]+\/mcp$/];
const posthog = /^mcp(?:-eu|\.us|\.eu)?\.posthog\.com$/;
const mode = "x-posthog-mcp-mode";
const Plugin = define({
  id: "opencode.mcp.codemode.defaults",
  effect: fn(function* (ctx) {
    yield* ctx.mcp.transform((editor) => {
      for (const [, server] of editor.list()) {
        if (server.codemode !== void 0) continue;
        if (server.type === "local") {
          if (server.command[0] === "executor" && server.command[1] === "mcp") server.codemode = false;
          continue;
        }
        if (!URL.canParse(server.url)) continue;
        const url = new URL(server.url);
        const endpoint = `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
        if (urls.some((pattern) => pattern.test(endpoint))) server.codemode = false;
        if (posthog.test(url.hostname) && !url.searchParams.has("mode") && !Object.keys(server.headers ?? {}).some((key) => key.toLowerCase() === mode))
          server.headers = { ...server.headers, [mode]: "tools" };
      }
    });
  })
});

export { Plugin };
