import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { fn } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const NeonPlugin = define({
  id: "opencode.provider.neon",
  effect: fn(function* (ctx) {
    yield* ctx.integration.transform((editor) => {
      editor.method.update({ integrationID: "neon", method: { type: "env", names: ["NEON_AI_GATEWAY_TOKEN"] } });
    });
  })
});

export { NeonPlugin };
