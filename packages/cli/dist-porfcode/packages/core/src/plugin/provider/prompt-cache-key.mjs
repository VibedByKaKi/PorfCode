import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { fn } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const providerIDs = [
  "abliteration-ai",
  "aihubmix",
  "anyapi",
  "auriko",
  "edenai",
  "jalapeno",
  "llama",
  "morph",
  "snowflake-cortex",
  "tencent-tokenhub",
  "upstage",
  "venice"
];
const PromptCacheKeyPlugin = define({
  id: "opencode.provider.prompt-cache-key",
  effect: fn(function* (ctx) {
    yield* ctx.provider.transform((providers) => {
      for (const id of providerIDs) {
        if (!providers.get(id)) continue;
        providers.update(id, (provider) => {
          provider.compatibility = { ...provider.compatibility, supportsPromptCacheKey: true };
        });
      }
    });
  })
});

export { PromptCacheKeyPlugin };
