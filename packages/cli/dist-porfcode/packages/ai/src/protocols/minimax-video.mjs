import { url } from '../media.mjs';
import { queued, state, expiringUrl, status, json, identity, failure } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, QuotaExceededError } from '../schema/errors.mjs';
import { VideoModel, VideoResponse, seconds } from '../video.mjs';
import { optionalNull, mediaReference } from './shared.mjs';
import { String as String$1, Struct, Number as Number$1, Record, Unknown, Union } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, forEach, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { hours } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const route = identity({ id: "minimax-video", name: "MiniMax Video", provider: "minimax" });
const hailuoRoute = identity({
  id: "minimax-hailuo-video",
  name: "MiniMax Hailuo Video",
  provider: "minimax"
});
const DEFAULT_BASE_URL = "https://api.minimax.io";
const PATH = "/v2/video_generation";
const STATUS_PATH = "/v2/query/video_generation";
const HAILUO_PATH = "/v1/video_generation";
const HAILUO_STATUS_PATH = "/v1/query/video_generation";
const FILE_PATH = "/v1/files/retrieve";
const DOWNLOAD_RETENTION = hours(1);
const Token = String$1;
const BaseResp = optionalNull(
  Struct({
    status_code: Number$1,
    status_msg: optionalNull(String$1)
  })
);
const StartResponse = Struct({ task_id: String$1 });
const Task = Struct({
  id: optionalNull(String$1),
  model: optionalNull(String$1),
  status: optionalNull(String$1),
  error: optionalNull(
    Struct({
      code: optionalNull(Union([String$1, Number$1])),
      message: optionalNull(String$1)
    })
  ),
  content: optionalNull(Struct({ url: optionalNull(String$1) })),
  resolution: optionalNull(String$1),
  duration: optionalNull(Number$1),
  ratio: optionalNull(String$1),
  usage: optionalNull(Record(String$1, Unknown))
});
const TaskResponse = Struct({ ...Task.fields, task: optionalNull(Task) });
const HailuoStartResponse = Struct({ task_id: optionalNull(String$1), base_resp: BaseResp });
const HailuoTask = Struct({
  status: optionalNull(String$1),
  file_id: optionalNull(String$1),
  video_width: optionalNull(Number$1),
  video_height: optionalNull(Number$1),
  base_resp: BaseResp
});
const HailuoFile = Struct({
  file: optionalNull(
    Struct({
      download_url: optionalNull(String$1)
    })
  ),
  base_resp: BaseResp
});
const STATUS = {
  queued: "running",
  running: "running",
  succeeded: "completed",
  failed: "failed",
  cancelled: "cancelled"
};
const HAILUO_STATUS = {
  Preparing: "running",
  Queueing: "running",
  Processing: "running",
  Success: "completed",
  Fail: "failed"
};
const FAILURE = {
  1002: "RateLimit",
  1004: "Authentication",
  1039: "RateLimit",
  2013: "InvalidRequest",
  2049: "Authentication"
};
const INSUFFICIENT_BALANCE = 1008;
const CONTENT_POLICY = /* @__PURE__ */ new Set(["1026", "1027"]);
const failed = (output, name, code, detail) => {
  const message = `${name} generation failed${code === void 0 ? "" : ` (${code})`}${detail === void 0 ? "" : `: ${detail}`}`;
  if (code !== void 0 && CONTENT_POLICY.has(String(code))) return output.contentPolicy(message);
  if (code !== void 0 && Number(code) === INSUFFICIENT_BALANCE)
    return new AIError({ reason: new QuotaExceededError({ message, body: output.body, http: output.http }) });
  return output.ended("failed", message, failure(FAILURE, code));
};
const baseError = (output, base) => base === void 0 || base === null || base.status_code === 0 ? void 0 : failed(output, hailuoRoute.name, base.status_code, base.status_msg ?? void 0);
const mediaUrl = (asset) => mediaReference(asset, route.provider, route.name).pipe(
  map((reference2) => reference2.type === "ref" ? `mm_file://${reference2.value}` : reference2.value)
);
const ROLES = { image: "reference_image", video: "reference_video", audio: "reference_audio" };
const item = (asset, role) => mediaUrl(asset).pipe(
  map((url) => {
    const type = asset.kind === "video" ? "video_url" : asset.kind === "audio" ? "audio_url" : "image_url";
    return { type, [type]: { url }, role };
  })
);
const reference = (asset) => item(asset, asset.kind === "video" || asset.kind === "audio" ? ROLES[asset.kind] : ROLES.image);
const resolution = (request) => request.resolution?.toUpperCase();
const fromRequest = fn("MiniMaxVideo.fromRequest")(function* (request) {
  const content = [
    { type: "text", text: request.prompt },
    ...request.start === void 0 ? [] : [yield* item(request.start, "first_frame")],
    ...request.end === void 0 ? [] : [yield* item(request.end, "last_frame")],
    ...yield* forEach(request.references ?? [], reference)
  ];
  const ratio = content.length === 1 && (request.aspect === void 0 || request.aspect === "auto") ? "16:9" : request.aspect === "auto" ? "adaptive" : request.aspect;
  return json(
    mergeJsonRecords(
      {
        model: request.model.id,
        content,
        resolution: resolution(request),
        duration: request.duration === void 0 ? void 0 : seconds(request.duration),
        ratio
      },
      request.providerOptions,
      request.http?.body
    ) ?? {}
  );
});
const hailuoUrl = (asset) => mediaReference(asset, void 0, hailuoRoute.name).pipe(map((reference2) => reference2.value));
const hailuoFromRequest = fn("MiniMaxHailuoVideo.fromRequest")(function* (request) {
  const references = request.references ?? [];
  if (references.some((asset) => asset.kind === "video" || asset.kind === "audio"))
    return yield* hailuoRoute.unsupported(
      "video.references",
      `${hailuoRoute.name} takes only image (subject) references`
    );
  if (request.aspect !== void 0 && request.aspect !== "auto")
    return yield* hailuoRoute.unsupported("video.aspect", `${hailuoRoute.name} has no aspect ratio input`);
  const subjects = yield* forEach(
    references,
    (asset) => hailuoUrl(asset).pipe(map((url) => ({ type: "character", image: [url] })))
  );
  return json(
    mergeJsonRecords(
      {
        model: request.model.id,
        prompt: request.prompt,
        first_frame_image: request.start === void 0 ? void 0 : yield* hailuoUrl(request.start),
        last_frame_image: request.end === void 0 ? void 0 : yield* hailuoUrl(request.end),
        subject_reference: subjects.length === 0 ? void 0 : subjects,
        duration: request.duration === void 0 ? void 0 : seconds(request.duration),
        resolution: resolution(request)
      },
      request.providerOptions,
      request.http?.body
    ) ?? {}
  );
});
const decodeStart = route.decodeStarted(StartResponse, (value) => ({
  token: value.task_id,
  snapshot: { id: value.task_id, status: "running" }
}));
const decodeTask = route.decodeJson(TaskResponse);
const decodeStatus = fn("MiniMaxVideo.decodeStatus")(function* (response, context) {
  const output = yield* decodeTask(response);
  const task = output.value.task ?? output.value;
  return { id: context.token, ...status(STATUS, task.status ?? "") };
});
const decodeResult = fn("MiniMaxVideo.decodeResult")(function* (response, context) {
  const output = yield* decodeTask(response);
  const task = output.value.task ?? output.value;
  const status = state(STATUS, task.status ?? "");
  if (status === "running") return yield* output.pending(context.token);
  if (status === "failed")
    return yield* failed(output, route.name, task.error?.code ?? void 0, task.error?.message ?? void 0);
  if (status !== "completed")
    return yield* output.ended("cancelled", `${route.name} task ${context.token} was cancelled`);
  const url$1 = task.content?.url ?? void 0;
  if (url$1 === void 0) return yield* output.invalid(`${route.name} completed without a video URL`);
  const duration = task.duration ?? void 0;
  const total = task.usage?.total_seconds;
  return new VideoResponse({
    // The URL is time-limited without a documented window; reading the result again returns a fresh one.
    videos: [
      url(url$1, {
        mediaType: "video/mp4",
        info: duration === void 0 ? void 0 : { durationSeconds: duration }
      })
    ],
    usage: typeof total === "number" ? { type: "seconds", seconds: total } : void 0,
    providerMetadata: {
      minimax: {
        taskId: context.token,
        model: task.model ?? void 0,
        resolution: task.resolution ?? void 0,
        ratio: task.ratio ?? void 0,
        usage: task.usage ?? void 0
      }
    }
  });
});
const decodeHailuoStart = fn("MiniMaxHailuoVideo.decodeStart")(function* (response) {
  const output = yield* hailuoRoute.decodeJson(HailuoStartResponse)(response);
  const error = baseError(output, output.value.base_resp);
  if (error) return yield* error;
  const taskID = output.value.task_id ?? "";
  if (taskID === "") return yield* output.invalid(`${hailuoRoute.name} returned no task_id`);
  return { token: taskID, snapshot: { id: taskID, status: "running" } };
});
const decodeHailuoTask = hailuoRoute.decodeJson(HailuoTask);
const decodeHailuoStatus = fn("MiniMaxHailuoVideo.decodeStatus")(function* (response, context) {
  const output = yield* decodeHailuoTask(response);
  const status$1 = status(HAILUO_STATUS, output.value.status ?? "");
  const error = status$1.reason === "failed" ? void 0 : baseError(output, output.value.base_resp);
  if (error) return yield* error;
  return { id: context.token, ...status$1 };
});
const decodeHailuoFile = hailuoRoute.decodeJson(HailuoFile);
const decodeHailuoResult = fn("MiniMaxHailuoVideo.decodeResult")(function* (response, context) {
  const output = yield* decodeHailuoTask(response);
  const task = output.value;
  const status = state(HAILUO_STATUS, task.status ?? "");
  const error = baseError(output, task.base_resp);
  if (status === "failed") return yield* error ?? failed(output, hailuoRoute.name, void 0, void 0);
  if (error) return yield* error;
  if (status !== "completed") return yield* output.pending(context.token);
  const fileID = task.file_id ?? "";
  if (fileID === "") return yield* output.invalid(`${hailuoRoute.name} completed without a file_id`);
  const file = yield* decodeHailuoFile(yield* context.get(`${FILE_PATH}?file_id=${encodeURIComponent(fileID)}`));
  const fileError = baseError(file, file.value.base_resp);
  if (fileError) return yield* fileError;
  const url = file.value.file?.download_url ?? void 0;
  if (url === void 0) return yield* file.invalid(`${hailuoRoute.name} returned no download_url for ${fileID}`);
  const width = task.video_width ?? void 0;
  const height = task.video_height ?? void 0;
  return new VideoResponse({
    videos: [
      yield* expiringUrl(url, DOWNLOAD_RETENTION, {
        mediaType: "video/mp4",
        info: width === void 0 && height === void 0 ? void 0 : { width, height }
      })
    ],
    providerMetadata: {
      minimax: { taskId: context.token, fileId: fileID }
    }
  });
});
const protocol = queued(route, {
  token: Token,
  start: { body: { from: fromRequest }, decode: decodeStart },
  status: { path: (token) => `${STATUS_PATH}/${encodeURIComponent(token)}`, decode: decodeStatus },
  result: { path: (token) => `${STATUS_PATH}/${encodeURIComponent(token)}`, decode: decodeResult },
  // Cancels a queued task; MiniMax rejects it once the task is running.
  cancel: { method: "DELETE", path: (token) => `${PATH}/${encodeURIComponent(token)}` }
});
const hailuoStatusPath = (token) => `${HAILUO_STATUS_PATH}?task_id=${encodeURIComponent(token)}`;
const hailuoProtocol = queued(hailuoRoute, {
  token: Token,
  start: { body: { from: hailuoFromRequest }, decode: decodeHailuoStart },
  status: { path: hailuoStatusPath, decode: decodeHailuoStatus },
  result: { path: hailuoStatusPath, decode: decodeHailuoResult }
});
const h3Model = (input) => VideoModel.fromRoute({ protocol, baseURL: DEFAULT_BASE_URL, path: PATH }, input);
const hailuoModel = (input) => VideoModel.fromRoute(
  { protocol: hailuoProtocol, baseURL: DEFAULT_BASE_URL, path: HAILUO_PATH },
  input
);
const isHailuo = (modelID) => /^(minimax-hailuo-|[tis]2v-01|video-01)/i.test(modelID);
const model = (input) => isHailuo(input.id) ? hailuoModel(input) : h3Model(input);
const MiniMaxVideo = {
  protocol,
  hailuoProtocol,
  model,
  h3Model,
  hailuoModel
};

export { DEFAULT_BASE_URL, FILE_PATH, HAILUO_PATH, HAILUO_STATUS_PATH, MiniMaxVideo, PATH, STATUS_PATH, Token, h3Model, hailuoModel, hailuoProtocol, model, protocol };
