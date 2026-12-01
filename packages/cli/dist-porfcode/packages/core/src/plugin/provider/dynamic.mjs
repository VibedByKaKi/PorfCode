import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { Service } from '../../../../util/src/npm.mjs';
import { loadSDKFactory } from './sdk-factory.mjs';
import { fn } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const DynamicProviderPlugin = define({
  id: "opencode.provider.dynamic",
  effect: fn(function* (ctx) {
    const npm = yield* Service;
    yield* ctx.aisdk.hook(
      "sdk",
      fn(function* (evt) {
        if (evt.sdk) return;
        evt.sdk = (yield* loadSDKFactory(npm, evt.package))(evt.options);
      })
    );
  })
});

export { DynamicProviderPlugin };
