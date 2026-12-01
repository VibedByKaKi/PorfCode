import * as Alibaba from "./alibaba.mjs";
import { protocol, capabilities, compatibility } from '../protocols/alibaba-chat.mjs';
import { AlibabaImages } from '../protocols/alibaba-images.mjs';
import { OpenAIEmbeddings } from '../protocols/openai-embeddings.mjs';
import { protocol as protocol$1 } from '../protocols/alibaba-messages.mjs';
import { protocol as protocol$2 } from '../protocols/alibaba-responses.mjs';
import { bearer } from '../route/auth-options.mjs';
import { Route } from '../route/client.mjs';
import { path } from '../route/endpoint.mjs';
import { sse } from '../route/framing.mjs';
import { deployment } from '../route/media.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeTransport } from '../schema/options.mjs';
import { ToolDefinition } from '../schema/messages.mjs';
import '../schema/events.mjs';
import { ProviderConfigurationError } from '../schema/errors.mjs';
import { omit } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Struct.mjs';

const id = ProviderID.make("alibaba");
const hosts = /* @__PURE__ */ new Map([
  ["ap-southeast-1", "dashscope-intl.aliyuncs.com"],
  ["cn-beijing", "dashscope.aliyuncs.com"],
  ["cn-hongkong", "cn-hongkong.dashscope.aliyuncs.com"],
  ["us-east-1", "dashscope-us.aliyuncs.com"]
]);
const chatRoute = Route.make({
  id: "alibaba-chat",
  provider: id,
  providerMetadataKey: "alibaba",
  protocol: protocol,
  endpoint: path("/chat/completions"),
  framing: sse
});
const messagesRoute = Route.make({
  id: "alibaba-messages",
  provider: id,
  providerMetadataKey: "alibaba",
  protocol: protocol$1,
  endpoint: path("/messages"),
  framing: sse,
  headers: () => ({ "anthropic-version": "2023-06-01" })
});
const responsesRoute = Route.make({
  id: "alibaba-responses",
  provider: id,
  providerMetadataKey: "alibaba",
  protocol: protocol$2,
  endpoint: path("/responses"),
  framing: sse
});
const routes = [chatRoute, messagesRoute, responsesRoute];
const configure = (input) => {
  const { apiKey: _key, auth: _auth, region, workspaceID, baseURL, ...rest } = input;
  const host = region === void 0 ? void 0 : workspaceID === void 0 ? hosts.get(region) : `${workspaceID}.${region}.maas.aliyuncs.com`;
  if (baseURL === void 0) {
    if (region === void 0)
      throw new ProviderConfigurationError({ provider: id, message: "Alibaba requires region or baseURL" });
    if (host === void 0)
      throw new ProviderConfigurationError({
        provider: id,
        message: `Alibaba region ${region} requires workspaceID or baseURL`
      });
  }
  const opts = { ...rest, auth: bearer(input, ["DASHSCOPE_API_KEY", "ALIBABA_API_KEY"]) };
  const common = { ...opts, endpoint: { baseURL: baseURL ?? `https://${host}/compatible-mode/v1` } };
  const chat2 = (id2) => chatRoute.with(common).model({ id: id2, compatibility: compatibility, capabilities: capabilities });
  const messages2 = (id2) => messagesRoute.with({
    ...opts,
    endpoint: { baseURL: baseURL ?? `https://${host}/apps/anthropic/v1` }
  }).model({ id: id2, compatibility: { requireSignature: false } });
  const responses2 = (id2) => responsesRoute.with(common).model({ id: id2 });
  const media = deployment({ ...input, baseURL: baseURL ?? `https://${host}/api/v1` }, opts.auth);
  const image = (id2, providerOptions) => AlibabaImages.model({ ...media, id: id2, providerOptions });
  const embeddingRoute = OpenAIEmbeddings.route.with({
    provider: id,
    endpoint: common.endpoint,
    auth: opts.auth,
    ...mergeTransport(input)
  });
  const embedding = (id2, providerOptions) => embeddingRoute.model({ id: id2, providerOptions });
  return { id, model: chat2, chat: chat2, messages: messages2, responses: responses2, image, embedding, configure };
};
const provider = { id, configure };
const model = (id2, input) => configure(config(input)).chat(id2);
const messagesModel = (id2, input) => configure(config(input)).messages(id2);
const responsesModel = (id2, input) => configure(config(input)).responses(id2);
const chat = model;
const messages = messagesModel;
const responses = responsesModel;
const imageModel = (id2, settings) => {
  const input = config(settings);
  return configure(input).image(id2, input.providerOptions);
};
const embeddingModel = (id2, settings) => {
  const input = config(settings);
  return configure(input).embedding(id2, input.providerOptions);
};
function config(input) {
  const { body, headers, ...rest } = input;
  return {
    ...rest,
    http: { headers, body },
    providerOptions: omit(rest, ["apiKey", "baseURL", "region", "workspaceID"])
  };
}
const webSearch = () => hostedTool("web_search", "Search the web with Alibaba's hosted search tool.");
const webExtractor = () => hostedTool("web_extractor", "Extract web page content with Alibaba's hosted tool.");
const codeInterpreter = () => hostedTool("code_interpreter", "Execute code with Alibaba's hosted interpreter.");
function hostedTool(type, description) {
  return ToolDefinition.make({
    name: type,
    description,
    inputSchema: { type: "object", properties: {} },
    native: { alibaba: { type } }
  });
}

export { alibaba as Alibaba, chat, codeInterpreter, configure, embeddingModel, id, imageModel, messages, messagesModel, model, provider, responses, responsesModel, routes, webExtractor, webSearch };
