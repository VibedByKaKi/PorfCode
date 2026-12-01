import { Service } from './ai.mjs';
import { make, AssetSchema } from './media.mjs';
import { tryRequest } from './media-model.mjs';
import { ProviderID, ModelID } from './schema/ids.mjs';
import { ProviderMetadata, ProviderOptions } from './schema/options.mjs';
import './schema/messages.mjs';
import './schema/events.mjs';
import './schema/errors.mjs';
import { flatMap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Class, optional, Array as ArraySchema, Number, Union, String, declare, Struct, Literals, Int, isGreaterThan, refine, decodeUnknownSync } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const EmbeddingValue = Union([String, AssetSchema]);
class EmbeddingModel {
  id;
  provider;
  route;
  /** Deployment `http` settings, below each request's own. */
  transport;
  /** Defaults under each request's `providerOptions`, such as options a provider package reads from its settings. */
  providerOptions;
  constructor(input) {
    this.id = input.id;
    this.provider = input.provider;
    this.route = input.route;
    this.transport = input.transport;
    this.providerOptions = input.providerOptions;
  }
  static make(input) {
    return new EmbeddingModel({
      ...input,
      id: ModelID.make(input.id),
      provider: ProviderID.make(input.provider)
    });
  }
}
const EmbeddingModelSchema = declare(
  (value) => value instanceof EmbeddingModel,
  { expected: "Embedding.Model" }
);
const EmbeddingRequestSchema = Struct({
  model: EmbeddingModelSchema,
  values: ArraySchema(EmbeddingValue).pipe(
    refine((x) => x.length > 0, { message: "Embedding values must not be empty" })
  ),
  dimensions: optional(Int.check(isGreaterThan(0))),
  inputType: optional(Literals(["query", "document"])),
  providerOptions: optional(ProviderOptions)
});
class EmbeddingUsage extends Class("Embedding.Usage")({
  inputTokens: optional(Number)
}) {
}
class EmbeddingResponse extends Class("Embedding.Response")({
  /** One vector per value, in value order. */
  embeddings: ArraySchema(ArraySchema(Number)),
  usage: optional(EmbeddingUsage),
  providerMetadata: optional(ProviderMetadata)
}) {
}
const request = (input) => ({
  ...input,
  values: input.values.map((value) => typeof value === "string" ? value : make(value))
});
const validate = decodeUnknownSync(EmbeddingRequestSchema);
function generate(input) {
  return tryRequest(() => {
    const normalized = request(input);
    validate(normalized);
    return normalized;
  }).pipe(flatMap((request2) => Service.use((ai) => ai.embedding.generate(request2))));
}
const Embedding = {
  request,
  generate
};

export { Embedding, EmbeddingModel, EmbeddingModelSchema, EmbeddingResponse, EmbeddingUsage, EmbeddingValue, generate, request };
