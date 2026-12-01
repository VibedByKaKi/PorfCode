import { make, image, AssetSchema, AspectRatio, ImageAssetSchema } from './media.mjs';
import { MediaModel, composeQueuedRoute, tryRequest } from './media-model.mjs';
import './route/media.mjs';
import './schema/ids.mjs';
import { ProviderMetadata, ProviderOptions } from './schema/options.mjs';
import './schema/messages.mjs';
import { MediaUsage } from './schema/events.mjs';
import './schema/errors.mjs';
import { Service } from './ai.mjs';
import { flatMap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { declare, Class, optional, Array as ArraySchema, Union, Literal, Struct, String, Boolean, decodeUnknownSync } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { toSeconds, fromInputUnsafe } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

class VideoModel extends MediaModel {
  /** A video route's token is the provider's job ID, so `VideoJob.id` is exactly what `status` and `result` take. */
  static fromRoute(route, input) {
    return new VideoModel({
      id: input.id,
      provider: route.protocol.provider,
      transport: input.transport,
      providerOptions: input.providerOptions,
      route: composeQueuedRoute(route, input)
    });
  }
}
const VideoModelSchema = declare((value) => value instanceof VideoModel, {
  expected: "Video.Model"
});
const VideoAspectRatio = Union([AspectRatio, Literal("auto")]);
const VideoDuration = declare(
  (value) => typeof value === "string" && /^\d+(?:\.\d+)? seconds?$/.test(value),
  { title: "Video.Duration" }
);
const VideoRequestSchema = Struct({
  model: VideoModelSchema,
  prompt: String,
  /** Image the video starts on exactly. */
  start: optional(ImageAssetSchema),
  /** Image the video ends on exactly. */
  end: optional(ImageAssetSchema),
  /** Images, videos or audio that guide the subject or style without pinning a frame. */
  references: optional(ArraySchema(AssetSchema)),
  duration: optional(VideoDuration),
  aspect: optional(VideoAspectRatio),
  resolution: optional(String),
  /** Whether the video has a generated soundtrack; unset leaves the model's default. */
  sound: optional(Boolean),
  providerOptions: optional(ProviderOptions)
});
const seconds = (duration) => toSeconds(fromInputUnsafe(duration));
class VideoResponse extends Class("Video.Response")({
  videos: ArraySchema(AssetSchema),
  usage: optional(MediaUsage),
  providerMetadata: optional(ProviderMetadata)
}) {
  get video() {
    return this.videos[0];
  }
}
const request = (input) => ({
  ...input,
  start: input.start === void 0 ? void 0 : image(input.start),
  end: input.end === void 0 ? void 0 : image(input.end),
  references: input.references?.map((reference) => make(reference))
});
const validate = decodeUnknownSync(VideoRequestSchema);
const requestEffect = (input) => tryRequest(() => {
  const normalized = request(input);
  validate(normalized);
  return normalized;
});
function start(input) {
  return requestEffect(input).pipe(flatMap((request2) => Service.use((ai) => ai.video.start(request2))));
}
const status = (model, id) => Service.use((ai) => ai.video.status(model, id));
const result = (model, id) => Service.use((ai) => ai.video.result(model, id));
const cancel = (model, id) => Service.use((ai) => ai.video.cancel(model, id));
const Video = {
  request,
  start,
  status,
  result,
  cancel
};

export { Video, VideoAspectRatio, VideoDuration, VideoModel, VideoModelSchema, VideoResponse, cancel, request, result, seconds, start, status };
