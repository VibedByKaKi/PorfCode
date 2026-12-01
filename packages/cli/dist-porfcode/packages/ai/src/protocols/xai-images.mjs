import { ImageModel, ImageResponse } from '../image.mjs';
import '../media.mjs';
import { inline, identity, json } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { lenient, JsonObject, optionalNull, mediaReference } from './shared.mjs';
import { tier } from './utils/image-sizing.mjs';
import { imageOutput } from './utils/media-input.mjs';
import { Struct, Array as ArraySchema, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, forEach, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const route = identity({ id: "xai-images", name: "xAI Images", provider: "xai" });
const DEFAULT_BASE_URL = "https://api.x.ai/v1";
const PATH = "/images/generations";
const EDIT_PATH = "/images/edits";
const XAIImageResponse = Struct({
  data: ArraySchema(
    Struct({
      b64_json: optionalNull(String),
      url: optionalNull(String),
      revised_prompt: optionalNull(String),
      mime_type: optionalNull(String)
    })
  ),
  usage: lenient(JsonObject)
});
const nativeOptions = (options) => {
  const { responseFormat, ...native } = options ?? {};
  return { response_format: responseFormat ?? "b64_json", ...native };
};
const resolution = (request) => {
  if (request.resolution === void 0) return void 0;
  return (tier(request.resolution) ?? 1) < 1.5 ? "1k" : "2k";
};
const isEdit = (request) => (request.images?.length ?? 0) > 0;
const reference = (asset) => mediaReference(asset, route.provider, route.name).pipe(
  map(
    (item) => item.type === "ref" ? { file_id: item.value } : { url: item.value, type: "image_url" }
  )
);
const fromRequest = fn("XAIImages.fromRequest")(function* (request) {
  const references = yield* forEach(request.images ?? [], reference);
  return json(
    mergeJsonRecords(
      {
        model: request.model.id,
        prompt: request.prompt,
        // xAI takes one edit source as `image` and several as `images`.
        image: references.length === 1 ? references[0] : void 0,
        images: references.length > 1 ? references : void 0,
        n: request.n,
        aspect_ratio: request.aspect,
        resolution: resolution(request)
      },
      nativeOptions(request.providerOptions),
      request.http?.body
    ) ?? {}
  );
});
const decodeDocument = route.decodeJson(XAIImageResponse);
const decodeResponse = fn("XAIImages.decodeResponse")(function* (response) {
  const output = yield* decodeDocument(response);
  const decoded = output.value;
  const images = yield* forEach(
    decoded.data,
    (item, index) => imageOutput(output.invalid, `${route.name} result ${index}`, item, item.mime_type ?? void 0, {
      providerMetadata: item.revised_prompt === void 0 || item.revised_prompt === null ? void 0 : { xai: { revisedPrompt: item.revised_prompt } }
    })
  );
  if (images.length === 0) return yield* output.invalid(`${route.name} returned no images`);
  return new ImageResponse({
    images,
    providerMetadata: decoded.usage === void 0 ? void 0 : { xai: { usage: decoded.usage } }
  });
});
const protocol = inline(route, {
  body: { from: fromRequest },
  response: { decode: decodeResponse }
});
const model = (input) => ImageModel.fromRoute(
  { protocol, baseURL: DEFAULT_BASE_URL, path: ({ request }) => isEdit(request) ? EDIT_PATH : PATH },
  input
);
const XAIImages = {
  protocol,
  model,
  resolution
};

export { DEFAULT_BASE_URL, EDIT_PATH, PATH, XAIImages, model, protocol, resolution };
