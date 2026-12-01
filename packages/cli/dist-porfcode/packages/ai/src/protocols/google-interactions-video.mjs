import { ref } from '../media.mjs';
import { queued, identity, json, status, state, failure } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import { tokenUsage } from '../schema/events.mjs';
import '../schema/errors.mjs';
import { VideoModel, seconds, VideoResponse } from '../video.mjs';
import { DEFAULT_BASE_URL as DEFAULT_BASE_URL$1, mediaContent } from './google-interactions.mjs';
import { optionalNull } from './shared.mjs';
import { contentFiltered } from './utils/gemini-generate-content.mjs';
import { decodedAsset } from './utils/media-input.mjs';
import { Struct, String, StructWithRest, Record, Unknown, Number, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, forEach, succeed, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const route = identity({
  id: "google-interactions-video",
  name: "Google Interactions Video",
  provider: "google"
});
const DEFAULT_BASE_URL = DEFAULT_BASE_URL$1;
const PATH = "/interactions";
const Token = String;
const Content = Struct({
  type: String,
  data: optionalNull(String),
  uri: optionalNull(String),
  mime_type: optionalNull(String),
  text: optionalNull(String)
});
const Usage = StructWithRest(
  Struct({
    total_input_tokens: optionalNull(Number),
    total_output_tokens: optionalNull(Number),
    total_thought_tokens: optionalNull(Number),
    total_tokens: optionalNull(Number)
  }),
  [Record(String, Unknown)]
);
const Interaction = Struct({
  id: String,
  status: String,
  model: optionalNull(String),
  steps: optionalNull(
    ArraySchema(Struct({ type: String, content: optionalNull(ArraySchema(Content)) }))
  ),
  usage: optionalNull(Usage),
  errors: optionalNull(
    ArraySchema(Struct({ code: optionalNull(String), message: optionalNull(String) }))
  )
});
const STATUS = {
  in_progress: "running",
  completed: "completed",
  incomplete: "completed",
  failed: "failed",
  cancelled: "cancelled"
};
const FAILURE = {
  INVALID_ARGUMENT: "InvalidRequest",
  FAILED_PRECONDITION: "InvalidRequest",
  OUT_OF_RANGE: "InvalidRequest",
  PERMISSION_DENIED: "Authentication",
  UNAUTHENTICATED: "Authentication",
  RESOURCE_EXHAUSTED: "RateLimit"
};
const errorCode = (code) => code?.split("/").at(-1)?.trim().toUpperCase().replaceAll("-", "_") || void 0;
const task = (request) => {
  const frames = request.start !== void 0 || request.end !== void 0;
  const references = (request.references ?? []).length > 0;
  if (frames && !references) return "image_to_video";
  if (references && !frames) return "reference_to_video";
  return void 0;
};
const fromRequest = fn("GoogleInteractionsVideo.fromRequest")(function* (request) {
  if (request.end !== void 0 && request.start === void 0)
    return yield* route.unsupported("video.end", `${route.name} reads a lone image as the start frame; send start too`);
  const media = yield* forEach(
    [request.start, request.end, ...request.references ?? []].filter(
      (asset) => asset !== void 0
    ),
    mediaContent
  );
  const responseFormat = {
    // `auto` follows the input image, which Omni expresses by leaving the ratio out.
    aspect_ratio: request.aspect === "auto" ? void 0 : request.aspect,
    resolution: request.resolution?.toLowerCase(),
    duration: request.duration === void 0 ? void 0 : `${seconds(request.duration)}s`
  };
  const videoTask = task(request);
  return json(
    mergeJsonRecords(
      {
        model: request.model.id,
        input: [...media, { type: "text", text: request.prompt }],
        background: true,
        response_format: Object.values(responseFormat).some((value) => value !== void 0) ? { type: "video", ...responseFormat } : void 0,
        generation_config: videoTask === void 0 ? void 0 : { video_config: { task: videoTask } }
      },
      request.providerOptions,
      request.http?.body
    ) ?? {}
  );
});
const decodeStart = route.decodeStarted(Interaction, (value) => ({
  token: value.id,
  snapshot: { id: value.id, ...status(STATUS, value.status) }
}));
const decodeInteraction = route.decodeJson(Interaction);
const decodeStatus = fn("GoogleInteractionsVideo.decodeStatus")(function* (response, context) {
  const output = yield* decodeInteraction(response);
  return { id: context.token, ...status(STATUS, output.value.status) };
});
const decodeResult = fn("GoogleInteractionsVideo.decodeResult")(function* (response, context) {
  const output = yield* decodeInteraction(response);
  const decoded = output.value;
  const status = state(STATUS, decoded.status);
  if (status === "running") return yield* output.pending(context.token);
  const errors = decoded.errors ?? [];
  const codes = errors.flatMap((error) => {
    const code = errorCode(error.code);
    return code === void 0 ? [] : [code];
  });
  const messages = errors.flatMap((error) => error.message?.trim() ? [error.message.trim()] : []);
  if (status === "cancelled")
    return yield* output.ended("cancelled", `${route.name} interaction ${context.token} was cancelled`);
  if (status === "failed") {
    const message = `${route.name} generation failed${codes.length === 0 ? "" : ` (${codes.join(", ")})`}${messages.length === 0 ? "" : `: ${messages.join("\n")}`}`;
    if (codes.some((code) => code === "CONTENT_BLOCKED" || contentFiltered(code)))
      return yield* output.contentPolicy(message);
    return yield* output.ended("failed", message, failure(FAILURE, codes[0]));
  }
  const contents = (decoded.steps ?? []).flatMap((step) => step.type === "model_output" ? step.content ?? [] : []);
  const videos = yield* forEach(
    contents.filter((content) => content.type === "video"),
    (content, index) => {
      const mediaType = content.mime_type ?? void 0;
      if (content.data)
        return decodedAsset(output.invalid, `${route.name} video ${index}`, content.data, mediaType);
      if (content.uri) return succeed(ref(route.provider, content.uri, mediaType));
      return fail(output.invalid(`${route.name} returned a video without data or a URI`));
    }
  );
  if (videos.length === 0) {
    if (codes.some((code) => code === "CONTENT_BLOCKED" || contentFiltered(code)))
      return yield* output.contentPolicy(
        `${route.name} withheld the video${messages.length === 0 ? "" : `: ${messages.join("\n")}`}`
      );
    return yield* output.invalid(`${route.name} ${decoded.status} without a video`);
  }
  const usage = decoded.usage ?? void 0;
  return new VideoResponse({
    videos,
    usage: usage === void 0 ? void 0 : tokenUsage({
      input: usage.total_input_tokens ?? void 0,
      output: usage.total_output_tokens ?? void 0,
      total: usage.total_tokens ?? void 0,
      details: { reasoningTokens: usage.total_thought_tokens ?? void 0, google: usage }
    }),
    providerMetadata: {
      google: {
        interactionId: decoded.id,
        model: decoded.model ?? void 0,
        status: decoded.status
      }
    }
  });
});
const interactionPath = (token) => `${PATH}/${encodeURIComponent(token)}`;
const protocol = queued(route, {
  token: Token,
  start: { body: { from: fromRequest }, decode: decodeStart },
  status: { path: interactionPath, decode: decodeStatus },
  result: { path: interactionPath, decode: decodeResult },
  cancel: { method: "POST", path: (token) => `${interactionPath(token)}/cancel` }
});
const model = (input) => VideoModel.fromRoute({ protocol, baseURL: DEFAULT_BASE_URL, path: PATH }, input);
const GoogleInteractionsVideo = {
  protocol,
  model
};

export { DEFAULT_BASE_URL, GoogleInteractionsVideo, PATH, Token, model, protocol };
