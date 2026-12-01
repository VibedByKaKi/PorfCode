import * as VerbosityPlugin from "./verbosity.mjs";
import { define } from '../../../plugin/src/effect/plugin.mjs';
import { Service } from '../model.mjs';
import '../provider.mjs';
import { aisdk } from '../aisdk-native.mjs';
import { fn, gen } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const direct = /* @__PURE__ */ new Set([
  "@opencode/ai/providers/openai",
  "@opencode/ai/providers/openai/responses",
  "@opencode/ai/providers/azure",
  "@opencode/ai/providers/azure/responses"
]);
const gateways = /* @__PURE__ */ new Set([
  "@opencode/ai/providers/cloudflare-ai-gateway",
  "@opencode/ai/providers/vercel-ai-gateway",
  aisdk("@ai-sdk/gateway")
]);
const Plugin = define({
  id: "opencode.prompt.verbosity",
  effect: fn("VerbosityPlugin")(function* (ctx) {
    const models = yield* Service;
    const hook = (event) => gen(function* () {
      if (event.options.textVerbosity !== void 0) return;
      const model = yield* models.get(event.model.providerID, event.model.id);
      if (!model) return;
      const id = openAIModelID(model);
      if (!id || !supportsVerbosity(id)) return;
      if (model.settings?.textVerbosity !== void 0) return;
      const variant = model.variants.find((item) => item.id === event.model.variant);
      if (variant?.settings?.textVerbosity !== void 0) return;
      event.options.textVerbosity = "low";
    });
    yield* ctx.session.hook("context", hook);
    yield* ctx.session.hook("compaction", hook);
    yield* ctx.session.hook("generate", hook);
    yield* ctx.session.hook("title", hook);
  })
});
function supportsVerbosity(id) {
  if (id.includes("gpt-6")) return true;
  if (id.includes("-chat") || id.includes("-image")) return false;
  return /(?:^|[/.])gpt-5\.[1-6](?:[.:-]|$)/.test(id) || /(?:^|[/.])gpt-5(?:-(?:mini|nano)(?:[.:-]|$)|$)/.test(id);
}
function openAIModelID(model) {
  const id = model.modelID.toLowerCase();
  if (direct.has(model.package ?? "")) return id;
  if (model.package === "@opencode/ai/providers/amazon-bedrock/mantle/responses" && id.startsWith("openai."))
    return id.slice("openai.".length);
  if (gateways.has(model.package ?? "") && id.startsWith("openai/")) return id.slice("openai/".length);
}

export { Plugin };
