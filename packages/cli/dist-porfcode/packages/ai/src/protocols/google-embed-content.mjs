import { EmbeddingResponse, EmbeddingUsage } from '../embedding.mjs';
import { make, protocol as protocol$1 } from '../route/embedding.mjs';
import { path } from '../route/endpoint.mjs';
import { identity as identity$1 } from '../route/media-protocol.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { mediaPart } from './utils/gemini-generate-content.mjs';
import { fn, forEach, succeed, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, optional, Boolean, Array as ArraySchema, Number, StructWithRest, Record, Unknown, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = "google-embed-content";
const NAME = "Google embedContent";
const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const MAX_BATCH = 100;
const Values = Struct({ values: ArraySchema(Number) });
const UsageMetadata = StructWithRest(Struct({ promptTokenCount: optional(Number) }), [
  Record(String, Unknown)
]);
const BatchResponse = Struct({
  embeddings: ArraySchema(Values),
  usageMetadata: optional(UsageMetadata)
});
const SingleResponse = Struct({
  embedding: Values,
  usageMetadata: optional(UsageMetadata),
  truncated: optional(Boolean)
});
const TASK_TYPES = { query: "RETRIEVAL_QUERY", document: "RETRIEVAL_DOCUMENT" };
const content = (value) => typeof value === "string" ? succeed({ parts: [{ text: value }] }) : mediaPart(NAME, value).pipe(map((part) => ({ parts: [part] })));
const config = (request) => ({
  ...request.inputType === void 0 ? {} : { taskType: TASK_TYPES[request.inputType] },
  ...request.dimensions === void 0 ? {} : { outputDimensionality: request.dimensions },
  ...request.providerOptions
});
const identity = identity$1({ id: ID, name: NAME, provider: "google" });
const decodeBatch = identity.decodeJson(BatchResponse);
const decodeSingle = identity.decodeJson(SingleResponse);
const usage = (metadata) => metadata?.promptTokenCount === void 0 ? void 0 : new EmbeddingUsage({ inputTokens: metadata.promptTokenCount });
const protocol = protocol$1({
  id: ID,
  name: NAME,
  body: {
    from: fn("GoogleEmbedContent.fromRequest")(function* (request) {
      const contents = yield* forEach(request.values, content);
      const fields = config(request);
      return mergeJsonRecords(
        { requests: contents.map((item) => ({ model: `models/${request.model.id}`, content: item, ...fields })) },
        request.http?.body
      ) ?? {};
    })
  },
  response: {
    decode: fn("GoogleEmbedContent.decodeResponse")(function* (response, context) {
      const output = yield* decodeBatch(response);
      return new EmbeddingResponse({
        embeddings: output.value.embeddings.map((item) => item.values),
        usage: usage(output.value.usageMetadata),
        providerMetadata: {
          [context.providerMetadataKey]: output.value.usageMetadata === void 0 ? {} : { usageMetadata: output.value.usageMetadata }
        }
      });
    })
  }
});
const vertexProtocol = protocol$1({
  id: "google-vertex-embed-content",
  name: "Google Vertex embedContent",
  body: {
    from: fn("GoogleEmbedContent.vertexFromRequest")(function* (request) {
      const contents = yield* forEach(request.values, content);
      const fields = config(request);
      return mergeJsonRecords(
        {
          content: contents[0],
          ...Object.keys(fields).length === 0 ? {} : { embedContentConfig: fields }
        },
        request.http?.body
      ) ?? {};
    })
  },
  response: {
    decode: fn("GoogleEmbedContent.vertexDecodeResponse")(function* (response, context) {
      const output = yield* decodeSingle(response);
      return new EmbeddingResponse({
        embeddings: [output.value.embedding.values],
        usage: usage(output.value.usageMetadata),
        providerMetadata: {
          [context.providerMetadataKey]: {
            ...output.value.usageMetadata === void 0 ? {} : { usageMetadata: output.value.usageMetadata },
            ...output.value.truncated === void 0 ? {} : { truncated: output.value.truncated }
          }
        }
      });
    })
  }
});
const route = make({
  id: ID,
  provider: "google",
  protocol,
  endpoint: path(({ request }) => `/models/${request.model.id}:batchEmbedContents`, {
    baseURL: DEFAULT_BASE_URL
  }),
  maxValues: MAX_BATCH
});
const GoogleEmbedContent = {
  vertexProtocol,
  route
};

export { DEFAULT_BASE_URL, GoogleEmbedContent, MAX_BATCH, protocol, route, vertexProtocol };
