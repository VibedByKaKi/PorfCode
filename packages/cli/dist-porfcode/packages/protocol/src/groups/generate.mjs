import { ImageRequest, ImageResult, VideoRequest, VideoRunning, VideoID, VideoJob, DecisionRequest, DecisionResult } from '../../../schema/src/generate.mjs';
import { Ref } from '../../../schema/src/model.mjs';
import { InvalidRequestError, ProviderNotFoundError, ModelNotFoundError, UnsupportedModelError, ProviderRequestError, ServiceUnavailableError, LocationNotFoundError, VideoNotFoundError } from '../errors.mjs';
import { make } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiGroup.mjs';
import { post, get } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/HttpApiEndpoint.mjs';
import { annotations } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http-api/OpenApi.mjs';
import { Struct, String, optional } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const errors = [
  InvalidRequestError,
  ProviderNotFoundError,
  ModelNotFoundError,
  UnsupportedModelError,
  ProviderRequestError,
  ServiceUnavailableError,
  LocationNotFoundError
];
const textContract = {
  payload: Struct({
    prompt: String,
    model: Ref.pipe(optional)
  }),
  success: Struct({
    data: Struct({ text: String })
  }).annotate({ identifier: "GenerateTextResponse" }),
  error: errors
};
const GenerateGroup = make("server.generate").add(
  post("generate.text", "/api/experimental/generate/text", textContract).annotateMerge(
    annotations({
      identifier: "experimental.generate.text",
      summary: "Generate text",
      description: "Run one stateless model generation using the server's base configuration and return the assistant text. Uses the base configuration's default model when none is specified."
    })
  )
).add(
  post("generate.textLegacy", "/api/experimental/generate", textContract).annotateMerge(
    annotations({
      identifier: "experimental.generate.textLegacy",
      summary: "Generate text (deprecated path)",
      description: "Deprecated alias of POST /api/experimental/generate/text.",
      deprecated: true
    })
  )
).add(
  post("generate.image", "/api/experimental/generate/image", {
    payload: ImageRequest,
    success: Struct({ data: ImageResult }).annotate({ identifier: "GenerateImageResponse" }),
    error: errors
  }).annotateMerge(
    annotations({
      identifier: "experimental.generate.image",
      summary: "Generate images",
      description: "Generate or edit images with an image model using the server's base configuration and return them as base64. Stateless: nothing is stored."
    })
  )
).add(
  post("generate.video.create", "/api/experimental/generate/video", {
    payload: VideoRequest,
    success: Struct({ data: VideoRunning }).annotate({ identifier: "GenerateVideoCreateResponse" }),
    error: errors
  }).annotateMerge(
    annotations({
      identifier: "experimental.generate.video.create",
      summary: "Create a video generation",
      description: "Submit a video job to a video model using the server's base configuration and return its ID once the provider accepted it. The server polls the job and stores the finished videos as blobs; read the job with GET /api/experimental/generate/video/:id and the video with GET /api/experimental/blob/:blobID/content. Experimental: may change without compatibility guarantees."
    })
  )
).add(
  get("generate.video.get", "/api/experimental/generate/video/:id", {
    params: { id: VideoID },
    success: Struct({ data: VideoJob }).annotate({ identifier: "GenerateVideoGetResponse" }),
    error: [VideoNotFoundError, LocationNotFoundError]
  }).annotateMerge(
    annotations({
      identifier: "experimental.generate.video.get",
      summary: "Read a video generation",
      description: "Read a video job: running, completed with its videos' blobs, or error with a reason. Jobs survive a server restart, which resumes polling running ones. A job is not found 24 hours after it finished, or once none of its blobs remain. Experimental: may change without compatibility guarantees."
    })
  )
).add(
  post("generate.decisions", "/api/experimental/generate/decisions", {
    payload: DecisionRequest,
    success: Struct({ data: DecisionResult }).annotate({ identifier: "GenerateDecisionsResponse" }),
    error: errors
  }).annotateMerge(
    annotations({
      identifier: "experimental.generate.decisions",
      summary: "Generate decisions",
      description: "Ask a decision model typed predicate, choice and score questions about the input and return one probability-bearing answer per question, in question order. Stateless: nothing is stored."
    })
  )
).annotateMerge(
  annotations({
    title: "generate",
    description: "Experimental one-shot generation routes."
  })
);

export { GenerateGroup };
