import * as ClaudeIntegration from "./integration.mjs";
import { onSwitch } from '../refresh.mjs';
import { isLoggedIn, loginMessage } from './claude/probe.mjs';
import { ID } from './provider.mjs';
import { fn, gen, forkScoped } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { changes } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SubscriptionRef.mjs';
import { runForEach } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';

const METHOD_ID = "claude-login";
const register = fn("ClaudeIntegration.register")(function* (ctx, status) {
  yield* ctx.integration.transform((editor) => {
    editor.update(ID, (integration) => {
      integration.name = "Claude Agent";
    });
    editor.method.update({
      integrationID: ID,
      method: { id: METHOD_ID, type: "external", label: "Claude Code login (claude auth login)" }
    });
  });
  yield* changes(status.state).pipe(
    runForEach(
      (state) => gen(function* () {
        if (state.type === "checking") return;
        const connection = yield* ctx.integration.connection.active(ID);
        if (!connection) return;
        yield* ctx.integration.connection.status({
          integrationID: ID,
          connection,
          status: problem(state)
        });
      })
    ),
    forkScoped
  );
  yield* onSwitch(ID, status.refresh());
});
function problem(state) {
  if (state.type === "missing")
    return {
      status: "needs_auth",
      message: "Claude Code is not installed. Install it, then run `claude auth login`.",
      url: "https://code.claude.com/docs/en/setup"
    };
  if (state.type === "failed") return { status: "needs_auth", message: state.message };
  if (state.type === "ready" && !isLoggedIn(state.probe.account))
    return { status: "needs_auth", message: loginMessage(state.configDir) };
  return void 0;
}

export { METHOD_ID, register };
