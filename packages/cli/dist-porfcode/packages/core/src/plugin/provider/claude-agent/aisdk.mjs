import * as ClaudeAISDK from "./aisdk.mjs";
import { make } from './claude/accounts.mjs';
import { connectionEnv, configDirs } from './claude/query-options.mjs';
import { Model } from './language-model/claude-agent-language-model.mjs';
import { PACKAGE, ID } from './provider.mjs';
import { fn, context, sync, runPromiseWith } from '../../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const register = fn("ClaudeAISDK.register")(function* (ctx, sessions) {
  const context$1 = yield* context();
  const run = runPromiseWith(context$1);
  const accounts = make({ sessions, storage: ctx.storage });
  yield* ctx.aisdk.hook(
    "sdk",
    (evt) => sync(() => {
      if (evt.package !== PACKAGE) return;
      const connection = connectionEnv({
        settings: evt.options,
        headers: evt.options.headers,
        body: evt.options.body
      });
      const configDirs$1 = configDirs(evt.options.configDir);
      const dependencies = {
        run: (request, signal) => run(accounts.run(request, configDirs$1), { signal })
      };
      evt.sdk = {
        languageModel: (modelID) => new Model(modelID, dependencies, connection)
      };
    }),
    { providerID: ID }
  );
});

export { register };
