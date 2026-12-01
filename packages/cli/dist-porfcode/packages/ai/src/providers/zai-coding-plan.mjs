import * as ZAICodingPlan from "./zai-coding-plan.mjs";
import { framing as framing$1 } from '../protocols/anthropic-messages.mjs';
import { framing } from '../protocols/openai-chat.mjs';
import { protocol as protocol$2 } from '../protocols/open-responses.mjs';
import { protocol, capabilities, compatibility } from '../protocols/zai-chat.mjs';
import { protocol as protocol$1 } from '../protocols/zai-messages.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { sse } from '../route/framing.mjs';
import { ProviderID } from '../schema/ids.mjs';
import '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { bearerRouteDefaults, toConfig } from './settings.mjs';

const id = ProviderID.make("zai-coding-plan");
const chatRoute = Route.make({
  id: "zai-coding-chat",
  provider: id,
  providerMetadataKey: "zai",
  protocol: protocol,
  endpoint: path("/chat/completions", { baseURL: "https://api.z.ai/api/coding/paas/v4" }),
  framing: framing
});
const messagesRoute = Route.make({
  id: "zai-coding-messages",
  provider: id,
  providerMetadataKey: "zai",
  protocol: protocol$1,
  endpoint: path("/messages", { baseURL: "https://api.z.ai/api/anthropic/v1" }),
  framing: framing$1,
  headers: () => ({ "anthropic-version": "2023-06-01" })
});
const responsesRoute = Route.make({
  id: "zai-coding-responses",
  provider: id,
  providerMetadataKey: "zai",
  protocol: protocol$2,
  endpoint: path("/responses", { baseURL: "https://api.z.ai/api/v1" }),
  framing: sse
});
const routes = [chatRoute, messagesRoute, responsesRoute];
const configure = (input = {}) => {
  const defaults = bearerRouteDefaults(input, "ZAI_API_KEY");
  const chat2 = (modelID) => chatRoute.with(defaults).model({
    id: modelID,
    compatibility: compatibility,
    capabilities: capabilities
  });
  const messages2 = (modelID) => messagesRoute.with(defaults).model({ id: modelID, compatibility: { requireSignature: false } });
  const responses2 = (modelID) => responsesRoute.with(defaults).model({ id: modelID });
  return { id, model: chat2, chat: chat2, messages: messages2, responses: responses2, configure };
};
const provider = configure();
const chat = provider.chat;
const messages = provider.messages;
const responses = provider.responses;
const model = (modelID, settings) => configure(toConfig(settings)).model(modelID);

export { zaiCodingPlan as ZAICodingPlan, chat, configure, id, messages, model, provider, responses, routes };
