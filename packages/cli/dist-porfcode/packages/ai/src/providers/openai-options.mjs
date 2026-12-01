import '../schema/ids.mjs';
import { mergeProviderOptions } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';

const definedEntries = (input) => Object.entries(input).filter((entry) => entry[1] !== void 0);
const openAIProviderOptions = (options) => {
  const result = Object.fromEntries(
    definedEntries({
      store: options?.store,
      reasoningEffort: options?.reasoningEffort,
      reasoningSummary: options?.reasoningSummary,
      include: options?.include,
      textVerbosity: options?.textVerbosity,
      serviceTier: options?.serviceTier
    })
  );
  if (Object.keys(result).length === 0) return void 0;
  return result;
};
const gpt5DefaultOptions = (modelID) => {
  const id = modelID.toLowerCase();
  if (!id.includes("gpt-5") || id.includes("gpt-5-chat") || id.includes("gpt-5-pro")) return void 0;
  return openAIProviderOptions({
    reasoningEffort: "medium",
    reasoningSummary: "auto",
    // GPT-5 reasoning models are configured stateless (`store: false`) by
    // `openAIDefaultOptions` below, so the only way a follow-up turn can
    // carry reasoning state is via the encrypted reasoning include. Without
    // this, callers using the default model facade get reasoning summaries
    // they cannot replay statelessly.
    include: ["reasoning.encrypted_content"]
  });
};
const openAIDefaultOptions = (modelID) => mergeProviderOptions(openAIProviderOptions({ store: false }), gpt5DefaultOptions(modelID));
const withOpenAIOptions = (modelID, options) => {
  return {
    ...options,
    providerOptions: mergeProviderOptions(openAIDefaultOptions(modelID), options.providerOptions)
  };
};

export { gpt5DefaultOptions, openAIDefaultOptions, withOpenAIOptions };
