import { ImageModel, ImageFinishEvent, ImagePartialEvent, ImageOutputEvent } from '../image.mjs';
import '../media.mjs';
import { classifyProviderFailure } from '../provider-error.mjs';
import { sse, document } from '../route/framing.mjs';
import { stream, json, multipart, identity } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import { ProviderID } from '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import { tokenUsage } from '../schema/events.mjs';
import { AIError } from '../schema/errors.mjs';
import { invalidRequest, mediaReference, optionalNull } from './shared.mjs';
import { isRequested, fit, nearest } from './utils/image-sizing.mjs';
import { appendFields, inlineBytes, blob, imageOutput, decodedAsset } from './utils/media-input.mjs';
import { map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { fail, succeed, fn, forEach, fnUntraced, mapError, map as map$1 } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, fromJsonString, Union, Struct, String, Number as Number$1, Literals, optional, Literal, Array as ArraySchema, makeFilter, decodeTo, Record, Unknown } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { forbidden, transform } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';

const route = identity({ id: "openai-images", name: "OpenAI Images", provider: "openai" });
const DEFAULT_BASE_URL = "https://api.openai.com/v1";
const PATH = "/images/generations";
const EDIT_PATH = "/images/edits";
const Usage = Struct({
  input_tokens: optional(Number$1),
  output_tokens: optional(Number$1),
  total_tokens: optional(Number$1),
  input_tokens_details: optional(Record(String, Unknown)),
  output_tokens_details: optional(Record(String, Unknown))
});
const Settings = {
  output_format: optional(String),
  size: optional(String),
  quality: optional(String),
  background: optional(String)
};
const OpenAIImageResponse = Struct({
  // GPT Image models always return `b64_json`; compatible hosts that default to `url` can return either.
  data: ArraySchema(Struct({ b64_json: optionalNull(String), url: optionalNull(String) })),
  ...Settings,
  usage: optional(Usage)
});
const EVENT_TYPES = /* @__PURE__ */ new Set([
  "image_generation.partial_image",
  "image_edit.partial_image",
  "image_generation.completed",
  "image_edit.completed",
  "error"
]);
const UnknownEvent = Struct({
  type: String.check(makeFilter((type) => !EVENT_TYPES.has(type)))
}).pipe(
  decodeTo(Struct({ type: Literal("unknown"), rawType: String }), {
    decode: transform((event) => ({ type: "unknown", rawType: event.type })),
    encode: forbidden(() => "Unknown OpenAI Images stream events are decode-only")
  })
);
const StreamEvent = Union([
  Struct({
    type: Literals(["image_generation.partial_image", "image_edit.partial_image"]),
    b64_json: String,
    partial_image_index: Number$1,
    ...Settings,
    output_format: String
  }),
  Struct({
    type: Literals(["image_generation.completed", "image_edit.completed"]),
    b64_json: String,
    ...Settings,
    output_format: String,
    usage: optional(Usage)
  }),
  Struct({
    type: Literal("error"),
    error: optional(Struct({ message: optional(String) }))
  }),
  UnknownEvent
]);
const decodeEvent = route.decodeFrame(StreamEvent);
const decodeDocument = decodeUnknownEffect(fromJsonString(OpenAIImageResponse));
const RESERVED_FORM_FIELDS = /* @__PURE__ */ new Set(["model", "prompt", "image", "image[]", "images", "mask"]);
const nativeOptions = (options) => {
  if (!options) return void 0;
  const { outputCompression, outputFormat, partialImages: _, mask: __, ...native } = options;
  return {
    output_compression: outputCompression,
    output_format: outputFormat,
    ...native,
    response_format: native.response_format ?? void 0
  };
};
const sizes = (model2) => {
  const id = model2.slice(model2.lastIndexOf("/") + 1);
  if (id.startsWith("dall-e-2")) return [256, 512, 1024].map((edge) => ({ width: edge, height: edge }));
  if (id.startsWith("dall-e-3"))
    return [
      { width: 1024, height: 1024 },
      { width: 1792, height: 1024 },
      { width: 1024, height: 1792 }
    ];
  if (/^(gpt-image-1|chatgpt-image)/.test(id))
    return [
      { width: 1024, height: 1024 },
      { width: 1536, height: 1024 },
      { width: 1024, height: 1536 }
    ];
  if (id.startsWith("gpt-image-"))
    return { multiple: 16, maxEdge: 3840, minPixels: 655360, maxPixels: 8294400, maxRatio: 3 };
  return { multiple: 16 };
};
const pixelSize = (request) => {
  if (!isRequested(request)) return void 0;
  const options = sizes(request.model.id);
  const size = "multiple" in options ? fit(request, options) : nearest(request, options);
  return { size: `${size.width}x${size.height}` };
};
const streamOptions = (request) => {
  if (request.mode !== "stream") return succeed(void 0);
  if (request.n !== void 0 && request.n > 1)
    return fail(
      route.unsupported("media.n", `${route.name} streams one image; use Image.generate for n=${request.n}`)
    );
  return succeed({ stream: true, partial_images: request.providerOptions?.partialImages ?? 2 });
};
const isEdit = (request) => (request.images?.length ?? 0) > 0;
const isInline = (asset) => asset.source.type === "bytes" || asset.source.type === "base64";
const reference = (asset, provider) => mediaReference(asset, provider, route.name).pipe(
  map$1((item) => item.type === "ref" ? { file_id: item.value } : { image_url: item.value })
);
const fromRequest = fn("OpenAIImages.fromRequest")(function* (request, options) {
  const images = request.images ?? [];
  const mask = request.providerOptions?.mask;
  if (options.imageInput === "references" && mask !== void 0)
    return yield* route.unsupported("media.mask", `${request.model.provider} image edits take no mask`);
  if (mask !== void 0 && images.length === 0)
    return yield* invalidRequest("An OpenAI image mask requires at least one input image");
  if (request.providerOptions?.size !== void 0 && isRequested(request))
    return yield* invalidRequest(
      "OpenAI providerOptions.size replaces aspect and resolution; set one or the other"
    );
  const fields = mergeJsonRecords(
    {
      n: request.n,
      ...options.sizing(request),
      ...yield* streamOptions(request)
    },
    nativeOptions(request.providerOptions),
    request.http?.body
  );
  if (options.imageInput === "references") {
    const references2 = yield* forEach(
      images,
      (image) => mediaReference(image, void 0, route.name)
    );
    return json(
      mergeJsonRecords(
        {
          model: request.model.id,
          prompt: request.prompt,
          input_references: references2.length === 0 ? void 0 : references2.map((item) => ({ type: "image_url", image_url: { url: item.value } }))
        },
        fields
      ) ?? {}
    );
  }
  if (options.imageInput === "edits" && images.length > 0 && images.every(isInline) && (mask === void 0 || isInline(mask))) {
    const form = new FormData();
    appendFields(
      form,
      { model: request.model.id, prompt: request.prompt },
      { overlay: fields, reserved: RESERVED_FORM_FIELDS }
    );
    const uploads = yield* forEach(images, (image) => inlineBytes(route.id, image));
    uploads.forEach(
      (data, index) => form.append("image[]", blob(data, images[index].mediaType), `image-${index}`)
    );
    if (mask !== void 0)
      form.append("mask", blob(yield* inlineBytes(route.id, mask), mask.mediaType), "mask");
    return multipart(form);
  }
  const references = yield* forEach(images, (image) => reference(image, request.model.provider));
  const maskReference = mask === void 0 ? void 0 : yield* reference(mask, request.model.provider);
  return json(
    mergeJsonRecords(
      {
        model: request.model.id,
        prompt: request.prompt,
        images: references.length === 0 ? void 0 : references,
        mask: maskReference
      },
      fields
    ) ?? {}
  );
});
const usage = (value, provider) => value === void 0 ? void 0 : tokenUsage({
  input: value.input_tokens,
  output: value.output_tokens,
  total: value.total_tokens,
  details: { [provider]: value }
});
const info = (format, size) => {
  const match = size?.match(/^(\d+)x(\d+)$/);
  return match ? { format, width: Number(match[1]), height: Number(match[2]) } : { format };
};
const eventImage = (frame, label, data, format, size) => decodedAsset((message, cause) => route.frameError(message, frame, cause), label, data, `image/${format}`, {
  info: info(format, size)
});
const onEvent = fnUntraced(function* (state, frame) {
  const event = yield* decodeEvent(frame);
  if (event.type === "unknown") return [state, []];
  if (event.type === "error")
    return yield* new AIError({
      reason: classifyProviderFailure({
        message: `${route.name} stream failed: ${event.error?.message ?? "unknown error"}`,
        rawBody: frame
      })
    });
  const format = event.output_format;
  if ("partial_image_index" in event) {
    const image2 = yield* eventImage(frame, `${route.name} partial image`, event.b64_json, format, event.size);
    return [state, [ImagePartialEvent.make({ index: event.partial_image_index, image: image2 })]];
  }
  const image = yield* eventImage(frame, `${route.name} result ${state.completed}`, event.b64_json, format, event.size);
  return [
    {
      completed: state.completed + 1,
      format,
      size: event.size,
      quality: event.quality,
      background: event.background,
      usage: event.usage
    },
    [ImageOutputEvent.make({ index: state.completed, image })]
  ];
});
const onDocument = fnUntraced(function* (frame) {
  const invalid = (message, cause) => route.frameError(message, frame.document, cause);
  const decoded = yield* decodeDocument(frame.document).pipe(
    mapError((cause) => invalid(`${route.name} returned an invalid response`, cause))
  );
  const format = decoded.output_format;
  const mediaType = format === void 0 ? void 0 : `image/${format}`;
  const images = yield* forEach(
    decoded.data,
    (item, index) => imageOutput(invalid, `${route.name} result ${index}`, item, mediaType, {
      info: info(format, decoded.size)
    })
  );
  if (images.length === 0) return yield* invalid(`${route.name} returned no images`);
  const state = {
    completed: images.length,
    format,
    size: decoded.size,
    quality: decoded.quality,
    background: decoded.background,
    usage: decoded.usage
  };
  return [state, images.map((image, index) => ImageOutputEvent.make({ index, image }))];
});
const step = (state, frame) => typeof frame === "string" ? onEvent(state, frame) : onDocument(frame);
const finish = (state, context) => {
  if (state.completed === 0) return fail(route.incomplete());
  const provider = context.request.model.provider;
  return succeed([
    ImageFinishEvent.make({
      usage: usage(state.usage, provider),
      providerMetadata: {
        [provider]: {
          outputFormat: state.format,
          size: state.size,
          quality: state.quality,
          background: state.background
        }
      }
    })
  ]);
};
const makeProtocol = (options) => stream(route, {
  body: { from: (request) => fromRequest(request, options) },
  frames: (bytes, context) => context.request.mode === "stream" ? sse.frame(bytes) : document.frame(bytes).pipe(map((document) => ({ document }))),
  initial: () => ({ completed: 0 }),
  step,
  finish
});
const protocol = makeProtocol({ sizing: pixelSize, imageInput: "edits" });
const model = (input) => {
  const imageInput = input.imageInput ?? "edits";
  const base = input.sizing === void 0 && imageInput === "edits" ? protocol : makeProtocol({ sizing: input.sizing ?? pixelSize, imageInput });
  return ImageModel.fromRoute(
    {
      protocol: input.provider === void 0 ? base : { ...base, provider: ProviderID.make(input.provider) },
      baseURL: DEFAULT_BASE_URL,
      path: ({ request }) => imageInput !== "references" && isEdit(request) ? EDIT_PATH : PATH
    },
    input
  );
};
const OpenAIImages = {
  protocol,
  model,
  pixelSize
};

export { DEFAULT_BASE_URL, EDIT_PATH, OpenAIImages, PATH, model, protocol };
