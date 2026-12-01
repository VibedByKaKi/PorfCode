import * as WebSearchProvider from "./provider.mjs";
import { fn, gen } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const register = fn("WebSearchProvider.register")(function* (ctx, provider) {
  yield* ctx.integration.transform((editor) => {
    editor.update(provider.id, (integration) => integration.name = provider.name);
    editor.method.update({
      integrationID: provider.id,
      method: { type: "key" }
    });
    editor.method.update({
      integrationID: provider.id,
      method: { type: "env", names: [provider.env] }
    });
  });
  yield* ctx.websearch.transform((editor) => {
    editor.add({
      id: provider.id,
      name: provider.name,
      execute: (input) => gen(function* () {
        const connection = yield* ctx.integration.connection.active(provider.id);
        const credential = connection ? yield* ctx.integration.connection.resolve(connection) : void 0;
        return yield* provider.execute(input, credential);
      })
    });
  });
});

export { register };
