import * as OptimizePlugin from "./optimize.mjs";
import { define } from '../../../plugin/src/effect/plugin.mjs';
import { Info } from '../../../schema/src/model.mjs';
import { render } from '../session/system-prompt.mjs';
import PROMPT_GPT from './system-prompt/gpt.txt.mjs';
import PROMPT_GPT_6_2 from './system-prompt/gpt-6.2.txt.mjs';
import PROMPT_ASTRA from './system-prompt/gpt-astra.txt.mjs';
import PROMPT_META from './system-prompt/meta.txt.mjs';
import PROMPT_TRINITY from './system-prompt/trinity.txt.mjs';
import PROMPT_ANTHROPIC from './system-prompt/anthropic.txt.mjs';
import { fn, gen, catch as catch_, void as void_ } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const GPT_6_2 = [
  "gpt-6.2",
  "gpt-6-2",
  "gpt-62",
  "gpt-latest",
  "gpt-sol-latest",
  "gpt-astra-latest",
  "gpt-terra-latest"
];
const OpenAIPlugin = make("opencode.prompt.openai", (model) => {
  const id = model.id.toLowerCase();
  if (GPT_6_2.some((prefix) => id.includes(prefix))) return PROMPT_GPT_6_2;
  if (!id.includes("gpt")) return void 0;
  return id.includes("astra") ? PROMPT_ASTRA : PROMPT_GPT;
});
const AnthropicPlugin = make(
  "opencode.prompt.anthropic",
  (model) => {
    const id = model.id.toLowerCase();
    if (!id.includes("claude")) return void 0;
    return PROMPT_ANTHROPIC;
  },
  "append"
);
const ArceePlugin = make(
  "opencode.prompt.arcee",
  (model) => model.id.toLowerCase().includes("trinity") ? PROMPT_TRINITY : void 0
);
const MetaPlugin = make(
  "opencode.prompt.meta",
  (model) => model.id.toLowerCase().includes("muse") ? PROMPT_META : void 0,
  "append"
);
const Plugins = [OpenAIPlugin, AnthropicPlugin, ArceePlugin, MetaPlugin];
const models = /* @__PURE__ */ new WeakMap();
const resolveModel = (ctx, event) => gen(function* () {
  const cached = models.get(event);
  if (cached?.providerID === event.model.providerID && cached.id === event.model.id) return cached;
  const model = (yield* ctx.model.list()).data.find(
    (model2) => model2.providerID === event.model.providerID && model2.id === event.model.id
  ) ?? Info.default(event.model.providerID, event.model.id);
  models.set(event, model);
  return model;
});
function make(id, optimize, mode = "override") {
  return define({
    id,
    effect: fn(`OptimizePlugin.${id}`)(function* (ctx) {
      const hook = (event) => gen(function* () {
        const model = yield* resolveModel(ctx, event);
        const template = optimize(model);
        if (!template) return;
        if ((yield* ctx.agent.get({ agentID: event.agent })).data.system) return;
        const system = event.system[0];
        if (!system) return;
        const rendered = render(template, Object.keys(event.tools));
        const text = mode === "append" ? `${system.text}

${rendered}` : rendered;
        event.system[0] = { ...system, text };
      }).pipe(catch_(() => void_));
      yield* ctx.session.hook("context", hook);
      yield* ctx.session.hook("compaction", hook);
      yield* ctx.session.hook("generate", hook);
    })
  });
}

export { AnthropicPlugin, ArceePlugin, MetaPlugin, OpenAIPlugin, Plugins, resolveModel };
