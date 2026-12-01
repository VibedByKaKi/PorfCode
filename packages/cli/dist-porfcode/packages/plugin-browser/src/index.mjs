import { define } from '../../plugin/src/effect/plugin.mjs';
import '../../schema/src/agent.mjs';
import '../../schema/src/artifact.mjs';
import '../../schema/src/command.mjs';
import '../../schema/src/connection.mjs';
import '../../schema/src/credential.mjs';
import '../../schema/src/integration.mjs';
import '../../schema/src/location.mjs';
import '../../schema/src/mcp.mjs';
import '../../schema/src/model.mjs';
import '../../schema/src/persistent-pty.mjs';
import '../../schema/src/provider.mjs';
import '../../schema/src/reference.mjs';
import '../../schema/src/skill.mjs';
import '../../schema/src/tool.mjs';
import '../../schema/src/vcs.mjs';
import '../../schema/src/websearch.mjs';
import '../../schema/src/worktree.mjs';
import { make } from './connection.mjs';
import { register } from './tools.mjs';
import { gen } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const BrowserPlugin = define({
  id: "opencode.browser",
  effect: (ctx) => gen(function* () {
    const connection = yield* make(ctx);
    yield* register(ctx, connection);
  })
});

export { BrowserPlugin as default };
