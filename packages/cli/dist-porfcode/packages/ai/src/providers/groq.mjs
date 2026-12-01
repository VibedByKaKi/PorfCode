import * as Groq from "./groq.mjs";
import { protocol as protocol$1, fromRequest, bodyFields, framing } from '../protocols/openai-chat.mjs';
import { validateWith } from '../protocols/shared.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { make } from '../route/protocol.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { bearerRouteDefaults, toConfig } from './settings.mjs';
import { fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, Struct, optional, String, Boolean, Literal } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const id = ProviderID.make("groq");
const baseURL = "https://api.groq.com/openai/v1";
const Options = Struct({
  includeReasoning: optional(Boolean),
  user: optional(String)
});
const protocol = make({
  id: "groq-chat",
  body: {
    schema: Struct({
      ...bodyFields,
      reasoning_format: optional(Literal("parsed")),
      include_reasoning: optional(Boolean),
      user: optional(String)
    }),
    from: fn("Groq.fromRequest")(function* (request) {
      const options = yield* validateWith(decodeUnknownEffect(Options))(
        request.providerOptions ?? {}
      );
      const gptOSS = request.model.id.startsWith("openai/gpt-oss-");
      return {
        ...yield* fromRequest(request),
        reasoning_format: gptOSS ? void 0 : "parsed",
        include_reasoning: gptOSS ? options.includeReasoning : void 0,
        user: options.user
      };
    })
  },
  stream: protocol$1.stream
});
const route = Route.make({
  id: "groq-chat",
  provider: id,
  providerMetadataKey: "groq",
  protocol,
  endpoint: path("/chat/completions", { baseURL }),
  framing: framing
});
const configure = (input = {}) => {
  const configured = route.with(bearerRouteDefaults(input, "GROQ_API_KEY", baseURL));
  return {
    id,
    model: (modelID) => configured.model({
      id: modelID,
      compatibility: {
        maxTokensField: "max_completion_tokens",
        reasoningField: "reasoning",
        requireReasoning: false
      },
      capabilities: { tools: { strict: false } }
    }),
    configure
  };
};
const provider = configure();
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);

export { groq as Groq, configure, id, model, protocol, provider, route };
