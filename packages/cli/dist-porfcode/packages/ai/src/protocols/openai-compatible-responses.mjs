import * as OpenAICompatibleResponses from "./openai-compatible-responses.mjs";
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { httpTransport, protocol, PATH } from './open-responses.mjs';

const ADAPTER = "openai-compatible-responses";
const route = Route.make({
  id: ADAPTER,
  providerMetadataKey: "openresponses",
  protocol: protocol,
  endpoint: path(PATH),
  transport: httpTransport,
  options: { providerOptions: { store: false, include: ["reasoning.encrypted_content"] } }
});

export { route };
