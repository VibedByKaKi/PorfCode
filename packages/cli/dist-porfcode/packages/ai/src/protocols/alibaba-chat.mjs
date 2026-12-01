import * as AlibabaChat from "./alibaba-chat.mjs";
import { make } from '../route/protocol.mjs';
import { protocol as protocol$1, fromRequest, bodyFields } from './openai-chat.mjs';
import { validateWith, fitThinkingBudget, knownString, JsonObject } from './shared.mjs';
import { cacheControl } from './utils/cache.mjs';
import './utils/open-responses-options.mjs';
import { fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Struct, optional, Int, Boolean, Number } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { ReasoningEffort } from '../schema/options.mjs';

const Options = Struct({
  reasoningEffort: optional(ReasoningEffort),
  enableThinking: optional(Boolean),
  thinkingBudget: optional(Int),
  preserveThinking: optional(Boolean),
  clearThinking: optional(Boolean),
  thinking: optional(
    Struct({
      type: knownString()
    })
  ),
  toolStream: optional(Boolean),
  parallelToolCalls: optional(Boolean),
  repetitionPenalty: optional(Number),
  responseFormat: optional(
    Struct({
      type: knownString(),
      json_schema: optional(JsonObject)
    })
  ),
  enableSearch: optional(Boolean),
  searchOptions: optional(
    Struct({
      forced_search: optional(Boolean),
      search_strategy: optional(knownString()),
      enable_search_extension: optional(Boolean)
    })
  )
});
const compatibility = {
  maxTokensField: "max_completion_tokens",
  reasoningField: "reasoning_content",
  zaiToolStream: false
};
const capabilities = { tools: { strict: false } };
const protocol = make({
  id: "alibaba-chat",
  body: {
    schema: Struct({
      ...bodyFields,
      enable_thinking: Options.fields.enableThinking,
      thinking_budget: Options.fields.thinkingBudget,
      preserve_thinking: Options.fields.preserveThinking,
      clear_thinking: Options.fields.clearThinking,
      thinking: Options.fields.thinking,
      parallel_tool_calls: Options.fields.parallelToolCalls,
      repetition_penalty: Options.fields.repetitionPenalty,
      top_k: optional(Int),
      response_format: Options.fields.responseFormat,
      enable_search: Options.fields.enableSearch,
      search_options: Options.fields.searchOptions
    }),
    from: fn("AlibabaChat.fromRequest")(function* (req) {
      const opts = yield* validateWith(decodeUnknownEffect(Options))(req.providerOptions ?? {});
      return {
        ...yield* fromRequest(req, { cacheControl: cacheControl() }),
        enable_thinking: opts.enableThinking,
        // Alibaba also rejects an explicit budget that is not below `max_completion_tokens`.
        thinking_budget: opts.thinkingBudget === void 0 ? void 0 : fitThinkingBudget(opts.thinkingBudget, req.maxTokens),
        preserve_thinking: opts.preserveThinking,
        clear_thinking: opts.clearThinking,
        thinking: opts.thinking,
        tool_stream: opts.toolStream,
        parallel_tool_calls: opts.parallelToolCalls ?? (req.toolChoice?.disableParallelToolUse === void 0 ? void 0 : !req.toolChoice.disableParallelToolUse),
        repetition_penalty: opts.repetitionPenalty,
        top_k: req.topK,
        response_format: opts.responseFormat,
        enable_search: opts.enableSearch,
        search_options: opts.searchOptions
      };
    })
  },
  stream: protocol$1.stream
});

export { capabilities, compatibility, protocol };
