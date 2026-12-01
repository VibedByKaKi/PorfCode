import { url } from '../media.mjs';
import { identity, json, status, state, failure, expiringUrl, queued } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { seconds, VideoResponse, VideoModel } from '../video.mjs';
import { mediaReference, optionalNull } from './shared.mjs';
import { fn, forEach, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { toMillis, hours } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { String, Struct, Boolean, Number } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const VOLCENGINE_BASE_URL = "https://ark.cn-beijing.volces.com/api/v3";
const BYTEPLUS_BASE_URL = "https://ark.ap-southeast.bytepluses.com/api/v3";
const PATH = "/contents/generations/tasks";
const OUTPUT_RETENTION = hours(24);
const Token = String;
const StartResponse = Struct({ id: String });
const Task = Struct({
  id: optionalNull(String),
  model: optionalNull(String),
  status: String,
  content: optionalNull(
    Struct({
      video_url: optionalNull(String),
      last_frame_url: optionalNull(String)
    })
  ),
  error: optionalNull(
    Struct({
      code: optionalNull(String),
      message: optionalNull(String)
    })
  ),
  usage: optionalNull(
    Struct({
      completion_tokens: optionalNull(Number),
      total_tokens: optionalNull(Number)
    })
  ),
  updated_at: optionalNull(Number),
  seed: optionalNull(Number),
  resolution: optionalNull(String),
  ratio: optionalNull(String),
  duration: optionalNull(Number),
  frames: optionalNull(Number),
  framespersecond: optionalNull(Number),
  generate_audio: optionalNull(Boolean),
  output_format: optionalNull(String),
  draft: optionalNull(Boolean),
  service_tier: optionalNull(String)
});
const STATUS = {
  queued: "running",
  running: "running",
  succeeded: "completed",
  failed: "failed",
  cancelled: "cancelled",
  expired: "expired"
};
const FAILURE = {
  InvalidParameter: "InvalidRequest",
  MissingParameter: "InvalidRequest",
  InvalidArgumentError: "InvalidRequest",
  InvalidImageURL: "InvalidRequest",
  AuthenticationError: "Authentication",
  AccessDenied: "Authentication",
  QuotaExceeded: "RateLimit",
  RateLimitExceeded: "RateLimit"
};
const moderated = (code) => code !== void 0 && code.includes("SensitiveContentDetected");
const nativeOptions = (options) => {
  if (!options) return void 0;
  const { draft_task: _draftTask, ...native } = options;
  return native;
};
const durationSeconds = (task) => {
  if (task.frames !== void 0 && task.frames !== null && task.framespersecond)
    return task.frames / task.framespersecond;
  return task.duration ?? void 0;
};
const make = (provider) => {
  const route = identity({ id: "seedance-video", name: "Seedance Video", provider });
  const item = (asset, type, role) => mediaReference(asset, route.provider, route.name).pipe(
    map(
      (reference2) => ({
        type,
        [type]: { url: reference2.type === "ref" ? `asset://${reference2.value}` : reference2.value },
        role
      })
    )
  );
  const reference = (asset) => {
    if (asset.kind === "video") return item(asset, "video_url", "reference_video");
    if (asset.kind === "audio") return item(asset, "audio_url", "reference_audio");
    return item(asset, "image_url", "reference_image");
  };
  const fromRequest = fn("SeedanceVideo.fromRequest")(function* (request) {
    const content = [
      // Every media mode accepts an optional prompt, so an empty one adds no text item.
      ...request.prompt === "" ? [] : [{ type: "text", text: request.prompt }],
      ...request.start === void 0 ? [] : [yield* item(request.start, "image_url", "first_frame")],
      ...request.end === void 0 ? [] : [yield* item(request.end, "image_url", "last_frame")],
      ...yield* forEach(request.references ?? [], reference),
      ...request.providerOptions?.draft_task === void 0 ? [] : [{ type: "draft_task", draft_task: request.providerOptions.draft_task }]
    ];
    return json(
      mergeJsonRecords(
        {
          model: request.model.id,
          content,
          duration: request.duration === void 0 ? void 0 : seconds(request.duration),
          ratio: request.aspect === "auto" ? "adaptive" : request.aspect,
          resolution: request.resolution,
          generate_audio: request.sound
        },
        nativeOptions(request.providerOptions),
        request.http?.body
      ) ?? {}
    );
  });
  const decodeStart = route.decodeStarted(StartResponse, (value) => ({
    token: value.id,
    snapshot: { id: value.id, status: "running" }
  }));
  const decodeTask = route.decodeJson(Task);
  const decodeStatus = fn("SeedanceVideo.decodeStatus")(function* (response, context) {
    const output = yield* decodeTask(response);
    return { id: context.token, ...status(STATUS, output.value.status) };
  });
  const decodeResult = fn("SeedanceVideo.decodeResult")(function* (response, context) {
    const output = yield* decodeTask(response);
    const task = output.value;
    const status = state(STATUS, task.status);
    if (status === "running") return yield* output.pending(context.token);
    if (status === "failed") {
      const code = task.error?.code ?? void 0;
      const detail = task.error?.message ?? void 0;
      const message = `${route.name} generation failed${code === void 0 ? "" : ` (${code})`}${detail === void 0 ? "" : `: ${detail}`}`;
      if (moderated(code)) return yield* output.contentPolicy(message);
      return yield* output.ended("failed", message, failure(FAILURE, code?.split(".")[0]));
    }
    if (status === "cancelled")
      return yield* output.ended("cancelled", `${route.name} task ${context.token} was cancelled`);
    if (status === "expired") return yield* output.ended("expired", `${route.name} task ${context.token} expired`);
    const videoURL = task.content?.video_url ?? void 0;
    if (videoURL === void 0) return yield* output.invalid(`${route.name} completed without a video URL`);
    const duration = durationSeconds(task);
    const options = {
      mediaType: task.output_format === "mov" ? "video/quicktime" : "video/mp4",
      info: duration === void 0 ? void 0 : { durationSeconds: duration }
    };
    const video = task.updated_at === void 0 || task.updated_at === null ? yield* expiringUrl(videoURL, OUTPUT_RETENTION, options) : url(videoURL, {
      ...options,
      expiresAt: task.updated_at * 1e3 + toMillis(OUTPUT_RETENTION)
    });
    return new VideoResponse({
      videos: [video],
      usage: task.usage?.completion_tokens === void 0 || task.usage.completion_tokens === null ? void 0 : {
        type: "tokens",
        output: task.usage.completion_tokens,
        total: task.usage.total_tokens ?? void 0
      },
      providerMetadata: {
        [provider]: {
          taskId: context.token,
          model: task.model ?? void 0,
          seed: task.seed ?? void 0,
          ratio: task.ratio ?? void 0,
          resolution: task.resolution ?? void 0,
          duration: task.duration ?? void 0,
          frames: task.frames ?? void 0,
          framesPerSecond: task.framespersecond ?? void 0,
          generateAudio: task.generate_audio ?? void 0,
          outputFormat: task.output_format ?? void 0,
          draft: task.draft ?? void 0,
          serviceTier: task.service_tier ?? void 0,
          lastFrameUrl: task.content?.last_frame_url ?? void 0
        }
      }
    });
  });
  const taskPath = (token) => `${PATH}/${encodeURIComponent(token)}`;
  const protocol = queued(route, {
    token: Token,
    start: { body: { from: fromRequest }, decode: decodeStart },
    status: { path: taskPath, decode: decodeStatus },
    result: { path: taskPath, decode: decodeResult },
    cancel: { method: "DELETE", path: taskPath }
  });
  const model = (input) => VideoModel.fromRoute(
    {
      protocol,
      baseURL: provider === "volcengine" ? VOLCENGINE_BASE_URL : BYTEPLUS_BASE_URL,
      path: PATH
    },
    input
  );
  return { protocol, model };
};
const SeedanceVideo = {
  volcengine: make("volcengine"),
  byteplus: make("byteplus")
};

export { BYTEPLUS_BASE_URL, PATH, SeedanceVideo, Token, VOLCENGINE_BASE_URL };
