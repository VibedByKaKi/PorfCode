import { define } from '../../../../plugin/src/effect/plugin.mjs';
import { ID } from '../../integration.mjs';
import { ID as ID$1 } from '../../provider.mjs';
import { storedCredential } from './credential-settings.mjs';
import { onSwitch, reloadIfChanged } from './refresh.mjs';
import { fn } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const integrationID = ID.make("openai");
const methodIDs = /* @__PURE__ */ new Set(["chatgpt-browser", "chatgpt-headless", "chatgpt-token-sharing"]);
const legacyInput = 272e3;
const currentInput = 5e5;
const OpenAIContextCapsPlugin = define({
  id: "opencode.provider.openai-context-caps",
  effect: fn(function* (ctx) {
    let signedIn = false;
    const load = fn("OpenAIContextCapsPlugin.load")(function* () {
      const { credential } = yield* storedCredential(ctx, integrationID);
      const previous = signedIn;
      signedIn = credential?.type === "oauth" && methodIDs.has(credential.methodID);
      return signedIn !== previous;
    });
    yield* load();
    yield* ctx.model.transform((models) => {
      if (!signedIn) return;
      for (const model of models.list(ID$1.openai)) {
        models.update(model.providerID, model.id, (draft) => {
          const input = cap(draft.modelID ?? draft.id);
          if ((draft.limit.input || draft.limit.context) <= input) return;
          draft.limit = { ...draft.limit, input, context: input + draft.limit.output };
        });
      }
    });
    yield* onSwitch(integrationID, reloadIfChanged(load(), ctx.provider.reload()));
  })
});
function cap(apiID) {
  const match = apiID.match(/^gpt-(\d+)(?:\.(\d+))?/);
  if (!match) return currentInput;
  if (apiID.includes("-astra")) return legacyInput;
  const major = Number(match[1]);
  const minor = Number(match[2] ?? 0);
  return major > 6 || major === 6 && minor >= 1 ? currentInput : legacyInput;
}

export { OpenAIContextCapsPlugin };
