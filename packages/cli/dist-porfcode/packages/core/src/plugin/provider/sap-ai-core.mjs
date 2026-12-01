import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { Service } from '../../../../util/src/npm.mjs';
import { ID } from '../../provider.mjs';
import { loadSDKFactory } from './sdk-factory.mjs';
import { fn, die } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const SapAICorePlugin = define({
  id: "opencode.provider.sap.ai.core",
  effect: fn(function* (ctx) {
    const npm = yield* Service;
    yield* ctx.aisdk.hook(
      "sdk",
      fn(function* (evt) {
        const serviceKey = process.env.AICORE_SERVICE_KEY ?? (typeof evt.options.serviceKey === "string" ? evt.options.serviceKey : void 0);
        if (serviceKey && !process.env.AICORE_SERVICE_KEY) process.env.AICORE_SERVICE_KEY = serviceKey;
        const factory = yield* loadSDKFactory(npm, evt.package);
        if (typeof factory !== "function")
          return yield* die(new Error(`Package ${evt.package} provider factory export is not callable`));
        evt.sdk = factory(
          serviceKey ? { deploymentId: process.env.AICORE_DEPLOYMENT_ID, resourceGroup: process.env.AICORE_RESOURCE_GROUP } : {}
        );
      }),
      { providerID: ID.make("sap-ai-core") }
    );
    yield* ctx.aisdk.hook(
      "language",
      fn(function* (evt) {
        evt.language = evt.sdk(evt.model.modelID ?? evt.model.id);
      }),
      { providerID: ID.make("sap-ai-core") }
    );
  })
});

export { SapAICorePlugin };
