import { EmbeddingResponse, EmbeddingUsage } from '../embedding.mjs';
import { make, protocol as protocol$1 } from '../route/embedding.mjs';
import { path } from '../route/endpoint.mjs';
import { identity } from '../route/media-protocol.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, UnsupportedOperationError } from '../schema/errors.mjs';
import { Struct, optional, StructWithRest, Record, Unknown, String, Number, Array as ArraySchema, Union, Int } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, forEach, succeed, fromResult, map, mapError } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decode } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Base64.mjs';

const ID = "openai-embeddings";
const NAME = "OpenAI Embeddings";
const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const PATH = "/embeddings";
const Response = Struct({
  data: ArraySchema(
    Struct({
      index: optional(Int),
      // `base64` encoding returns little-endian float32 bytes instead of a number list.
      embedding: Union([ArraySchema(Number), String])
    })
  ),
  model: optional(String),
  usage: optional(
    StructWithRest(
      Struct({ prompt_tokens: optional(Number), total_tokens: optional(Number) }),
      [Record(String, Unknown)]
    )
  )
});
const fromRequest = fn("OpenAIEmbeddings.fromRequest")(function* (request) {
  const input = request.values.filter((value) => typeof value === "string");
  if (input.length !== request.values.length)
    return yield* new AIError({
      reason: new UnsupportedOperationError({
        operation: "embedding.media",
        provider: request.model.provider,
        route: request.model.route.id,
        message: `${NAME} embeds text only; pass media values to a host with a multimodal embedding API`
      })
    });
  return {
    ...mergeJsonRecords({ encoding_format: "float", ...request.providerOptions }, request.http?.body),
    model: request.model.id,
    input,
    ...request.dimensions === void 0 ? {} : { dimensions: request.dimensions }
  };
});
const decodeDocument = identity({ id: ID, name: NAME, provider: "openai" }).decodeJson(Response);
const protocol = protocol$1({
  id: ID,
  name: NAME,
  body: { from: fromRequest },
  response: {
    decode: fn("OpenAIEmbeddings.decodeResponse")(function* (response, context) {
      const output = yield* decodeDocument(response);
      const embeddings = yield* forEach(
        output.value.data.map((item, position) => ({ index: item.index ?? position, embedding: item.embedding })).toSorted((a, b) => a.index - b.index),
        (item) => typeof item.embedding !== "string" ? succeed(item.embedding) : fromResult(decode(item.embedding)).pipe(
          map((bytes) => Array.from(new Float32Array(bytes.slice().buffer))),
          mapError((cause) => output.invalid(`${NAME} returned an invalid base64 embedding`, cause))
        )
      );
      const usage = output.value.usage;
      return new EmbeddingResponse({
        embeddings,
        usage: usage?.prompt_tokens === void 0 ? void 0 : new EmbeddingUsage({ inputTokens: usage.prompt_tokens }),
        providerMetadata: {
          [context.providerMetadataKey]: {
            ...output.value.model === void 0 ? {} : { model: output.value.model },
            ...usage === void 0 ? {} : { usage }
          }
        }
      });
    })
  }
});
const route = make({
  id: ID,
  provider: "openai",
  protocol,
  endpoint: path(PATH, { baseURL: DEFAULT_BASE_URL })
});
const OpenAIEmbeddings = {
  route
};

export { DEFAULT_BASE_URL, OpenAIEmbeddings, PATH, protocol, route };
