import { ProgressEvent } from './generation.mjs';
import { make, AspectRatio, AssetSchema } from './media.mjs';
import { MediaModel, composeRoute, tryRequest } from './media-model.mjs';
import './route/media.mjs';
import './schema/ids.mjs';
import { ProviderOptions, ProviderMetadata } from './schema/options.mjs';
import './schema/messages.mjs';
import { MediaUsage } from './schema/events.mjs';
import './schema/errors.mjs';
import { Service } from './ai.mjs';
import { flatMap, die, succeed } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { unwrap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { declare, decodeUnknownSync, Struct, String, optional, Int, Array as ArraySchema, Class, tag, Number, Union, toTaggedUnion } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

class ImageModel extends MediaModel {
  static fromRoute(route, input) {
    return new ImageModel({
      id: input.id,
      provider: route.protocol.provider,
      transport: input.transport,
      providerOptions: input.providerOptions,
      route: composeRoute(route, input, collectResponse)
    });
  }
}
const ImageModelSchema = declare((value) => value instanceof ImageModel, {
  expected: "Image.Model"
});
const ImageAspectRatio = AspectRatio;
const ImageRequestSchema = Struct({
  model: ImageModelSchema,
  prompt: String,
  images: optional(ArraySchema(AssetSchema)),
  n: optional(Int),
  aspect: optional(ImageAspectRatio),
  resolution: optional(String),
  providerOptions: optional(ProviderOptions)
});
class ImageResponse extends Class("Image.Response")({
  images: ArraySchema(AssetSchema),
  usage: optional(MediaUsage),
  providerMetadata: optional(ProviderMetadata)
}) {
}
const ImagePartialEvent = Struct({
  type: tag("image-partial"),
  index: Number,
  image: AssetSchema
}).annotate({ identifier: "Image.Event.Partial" });
const ImageOutputEvent = Struct({
  type: tag("image"),
  index: Number,
  image: AssetSchema
}).annotate({ identifier: "Image.Event.Image" });
const ImageFinishEvent = Struct({
  type: tag("finish"),
  usage: optional(MediaUsage),
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "Image.Event.Finish" });
const imageEventTagged = Union([ProgressEvent, ImagePartialEvent, ImageOutputEvent, ImageFinishEvent]).pipe(
  toTaggedUnion("type")
);
const ImageEvent = Object.assign(imageEventTagged, {
  is: {
    generationProgress: imageEventTagged.guards["generation-progress"],
    imagePartial: imageEventTagged.guards["image-partial"],
    image: imageEventTagged.guards.image,
    finish: imageEventTagged.guards.finish
  }
});
const collectResponse = (events) => {
  const finish = events.find(ImageEvent.is.finish);
  if (finish === void 0) return die(new Error("The image stream completed without a finish event"));
  return succeed(
    new ImageResponse({
      images: events.filter(ImageEvent.is.image).map((event) => event.image),
      usage: finish.usage,
      providerMetadata: finish.providerMetadata
    })
  );
};
const request = (input) => ({
  ...input,
  images: input.images?.map((image) => make(image))
});
const validate = decodeUnknownSync(ImageRequestSchema);
const requestEffect = (input) => tryRequest(() => {
  const normalized = request(input);
  validate(normalized);
  return normalized;
});
function generate(input, options) {
  return requestEffect(input).pipe(
    flatMap((request2) => Service.use((ai) => ai.image.generate(request2, options)))
  );
}
function stream(input, options) {
  return unwrap(
    requestEffect(input).pipe(
      flatMap((request2) => Service.useSync((ai) => ai.image.stream(request2, options)))
    )
  );
}
function start(input) {
  return requestEffect(input).pipe(flatMap((request2) => Service.use((ai) => ai.image.start(request2))));
}
const status = (model, id) => Service.use((ai) => ai.image.status(model, id));
const result = (model, id) => Service.use((ai) => ai.image.result(model, id));
const cancel = (model, id) => Service.use((ai) => ai.image.cancel(model, id));
const Image = {
  request,
  generate,
  stream,
  start,
  status,
  result,
  cancel
};

export { Image, ImageAspectRatio, ImageEvent, ImageFinishEvent, ImageModel, ImageModelSchema, ImageOutputEvent, ImagePartialEvent, ImageResponse, cancel, generate, request, result, start, status, stream };
