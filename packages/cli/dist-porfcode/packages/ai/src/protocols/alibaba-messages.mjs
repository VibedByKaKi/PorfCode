import * as AlibabaMessages from "./alibaba-messages.mjs";
import { make } from '../route/protocol.mjs';
import { protocol as protocol$1, AnthropicMessagesBody } from './anthropic-messages.mjs';
import { validateWith, fitThinkingBudget, knownString } from './shared.mjs';
import './utils/open-responses-options.mjs';
import { fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Struct, optional, String, Int } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { ReasoningEffort } from '../schema/options.mjs';

const Options = Struct({
  effort: optional(ReasoningEffort),
  thinking: optional(
    Struct({
      type: knownString(),
      budgetTokens: optional(Int),
      budget_tokens: optional(Int)
    })
  )
});
const protocol = make({
  id: "alibaba-messages",
  body: {
    schema: Struct({
      ...AnthropicMessagesBody.fields,
      thinking: optional(Struct({ type: String, budget_tokens: optional(Int) }))
    }),
    from: fn("AlibabaMessages.fromRequest")(function* (req) {
      const opts = yield* validateWith(decodeUnknownEffect(Options))(req.providerOptions ?? {});
      const body = yield* protocol$1.body.from({
        ...req,
        providerOptions: { ...req.providerOptions, thinking: void 0 }
      });
      const budget = opts.thinking?.budgetTokens ?? opts.thinking?.budget_tokens;
      return {
        ...body,
        thinking: opts.thinking === void 0 ? void 0 : {
          type: opts.thinking.type,
          budget_tokens: budget === void 0 ? void 0 : fitThinkingBudget(budget, body.max_tokens)
        }
      };
    })
  },
  stream: protocol$1.stream,
  supportsEffortUpdates: protocol$1.supportsEffortUpdates,
  toolUpdates: protocol$1.toolUpdates
});

export { protocol };
