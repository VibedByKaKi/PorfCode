import * as SessionUsage from "./usage.mjs";
import '../../../ai/src/decision.mjs';
import '../../../ai/src/embedding.mjs';
import '../../../ai/src/image.mjs';
import '../../../ai/src/route/media.mjs';
import '../../../ai/src/schema/ids.mjs';
import '../../../ai/src/schema/options.mjs';
import '../../../ai/src/schema/messages.mjs';
import { Usage } from '../../../ai/src/schema/events.mjs';
import '../../../ai/src/schema/errors.mjs';
import '../../../ai/src/route/client.mjs';
import '../../../ai/src/utils/json.mjs';
import '../../../ai/src/protocols/shared.mjs';
import '../../../ai/src/speech.mjs';
import '../../../ai/src/transcription.mjs';
import '../../../ai/src/video.mjs';
import '../../../ai/src/ai.mjs';
import '../../../ai/src/route/executor.mjs';
import '../../../ai/src/media.mjs';
import '../../../ai/src/generation.mjs';
import '../../../ai/src/provider-error.mjs';
import { USD } from '../../../schema/src/money.mjs';

const finite = (value) => Number.isFinite(value) ? value : 0;
const safe = (value) => Math.max(0, finite(value ?? 0));
const tokens = (usage) => ({
  input: safe(usage?.nonCachedInputTokens),
  output: safe(usage && Usage.visibleOutputTokens(usage)),
  reasoning: safe(usage?.reasoningTokens),
  cache: {
    read: safe(usage?.cacheReadInputTokens),
    write: safe(usage?.cacheWriteInputTokens)
  }
});
function calculateCost(costs, usage) {
  const context = usage.input + usage.cache.read + usage.cache.write;
  const tier = costs.filter((cost2) => cost2.tier?.type === "context" && context > cost2.tier.size).toSorted((a, b) => (b.tier?.size ?? 0) - (a.tier?.size ?? 0))[0];
  const cost = tier ?? costs.find((cost2) => cost2.tier === void 0);
  if (!cost) return USD.zero;
  return USD.make(
    (usage.input * finite(cost.input) + (usage.output + usage.reasoning) * finite(cost.output) + usage.cache.read * finite(cost.cache.read) + usage.cache.write * finite(cost.cache.write)) / 1e6
  );
}
const record = (usage, costs) => {
  const normalized = tokens(usage);
  return {
    tokens: normalized,
    // What an endpoint says it charged beats the catalog, which can't see its peak pricing, subscriptions or routing.
    // A reported zero is authoritative.
    cost: usage?.cost === void 0 ? calculateCost(costs, normalized) : USD.make(usage.cost)
  };
};
const add = (a, b) => ({
  cost: USD.make(a.cost + b.cost),
  tokens: {
    input: a.tokens.input + b.tokens.input,
    output: a.tokens.output + b.tokens.output,
    reasoning: a.tokens.reasoning + b.tokens.reasoning,
    cache: {
      read: a.tokens.cache.read + b.tokens.cache.read,
      write: a.tokens.cache.write + b.tokens.cache.write
    }
  }
});

export { add, calculateCost, record, tokens };
