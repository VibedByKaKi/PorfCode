import { EmbeddingResponse, EmbeddingUsage } from '../embedding.mjs';
import { protocol as protocol$1 } from '../route/embedding.mjs';
import { identity } from '../route/media-protocol.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, UnsupportedOperationError } from '../schema/errors.mjs';
import { fn } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, optional, Record, Unknown, String, Array as ArraySchema, Number, StructWithRest, Boolean } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const ID = "google-vertex-predict-embeddings";
const NAME = "Google Vertex text embeddings";
const MAX_INSTANCES = 250;
const Statistics = StructWithRest(
  Struct({ token_count: optional(Number), truncated: optional(Boolean) }),
  [Record(String, Unknown)]
);
const Response = Struct({
  predictions: ArraySchema(
    Struct({
      embeddings: Struct({ values: ArraySchema(Number), statistics: optional(Statistics) })
    })
  ),
  metadata: optional(Record(String, Unknown))
});
const TASK_TYPES = { query: "RETRIEVAL_QUERY", document: "RETRIEVAL_DOCUMENT" };
const fromRequest = fn("GoogleVertexPredictEmbeddings.fromRequest")(function* (request) {
  const contents = request.values.filter((value) => typeof value === "string");
  if (contents.length !== request.values.length)
    return yield* new AIError({
      reason: new UnsupportedOperationError({
        operation: "embedding.media",
        provider: request.model.provider,
        route: request.model.route.id,
        message: `${request.model.id} on Vertex :predict embeds text only; use gemini-embedding-2 for media values`
      })
    });
  const { taskType, title, ...parameters } = request.providerOptions ?? {};
  const instance = {
    ...taskType === void 0 ? request.inputType === void 0 ? {} : { task_type: TASK_TYPES[request.inputType] } : { task_type: taskType },
    ...title === void 0 ? {} : { title }
  };
  const merged = {
    ...request.dimensions === void 0 ? {} : { outputDimensionality: request.dimensions },
    ...parameters
  };
  return mergeJsonRecords(
    {
      instances: contents.map((content) => ({ content, ...instance })),
      ...Object.keys(merged).length === 0 ? {} : { parameters: merged }
    },
    request.http?.body
  ) ?? {};
});
const decodeDocument = identity({ id: ID, name: NAME, provider: "google-vertex" }).decodeJson(Response);
const protocol = protocol$1({
  id: ID,
  name: NAME,
  body: { from: fromRequest },
  response: {
    decode: fn("GoogleVertexPredictEmbeddings.decodeResponse")(function* (response, context) {
      const output = yield* decodeDocument(response);
      const statistics = output.value.predictions.map((prediction) => prediction.embeddings.statistics ?? {});
      const tokens = statistics.map((item) => item.token_count);
      return new EmbeddingResponse({
        embeddings: output.value.predictions.map((prediction) => prediction.embeddings.values),
        usage: tokens.every((count) => count !== void 0) ? new EmbeddingUsage({ inputTokens: tokens.reduce((sum, count) => sum + count, 0) }) : void 0,
        providerMetadata: {
          [context.providerMetadataKey]: {
            statistics,
            ...output.value.metadata === void 0 ? {} : { metadata: output.value.metadata }
          }
        }
      });
    })
  }
});
const GoogleVertexPredictEmbeddings = {
  protocol
};

export { GoogleVertexPredictEmbeddings, MAX_INSTANCES, protocol };
