import * as OpenAICompatibleChat from "./openai-compatible-chat.mjs";
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { framing, protocol } from './openai-chat.mjs';

const ADAPTER = "openai-compatible-chat";
const route = Route.make({
  id: ADAPTER,
  providerMetadataKey: "openai",
  protocol: protocol,
  endpoint: path("/chat/completions"),
  framing: framing
});

export { route };
