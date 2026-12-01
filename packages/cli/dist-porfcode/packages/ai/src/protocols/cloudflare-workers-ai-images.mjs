import { ImageModel, ImageResponse } from '../image.mjs';
import { bytes } from '../media.mjs';
import { inline, identity, json, multipart } from '../route/media-protocol.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { inlineRequired } from './shared.mjs';
import { exact } from './utils/image-sizing.mjs';
import { appendFields, inlineBytes, blob, decodedAsset } from './utils/media-input.mjs';
import { Struct, optional, Record, Unknown, String } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, forEach, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const route = identity({
  id: "cloudflare-workers-ai-images",
  name: "Cloudflare Workers AI",
  provider: "cloudflare-workers-ai"
});
const MULTIPART_MODEL_PREFIX = "@cf/black-forest-labs/flux-2-";
const RESERVED_FORM_FIELDS = /* @__PURE__ */ new Set(["prompt"]);
const RunResponse = Struct({
  result: Struct({
    image: optional(String),
    usage: optional(Record(String, Unknown))
  })
});
const fromRequest = fn("CloudflareWorkersAIImages.fromRequest")(function* (request) {
  if (request.n !== void 0 && request.n > 1)
    return yield* route.unsupported("media.n", `${route.name} generates one image per request; call it once per image`);
  const fields = {
    prompt: request.prompt,
    ...yield* exact(route, request, { multiple: 16, minEdge: 256, maxEdge: 2048 })
  };
  const native = mergeJsonRecords(request.providerOptions, request.http?.body);
  const images = request.images ?? [];
  if (!request.model.id.startsWith(MULTIPART_MODEL_PREFIX)) {
    if (images.length > 1)
      return yield* route.unsupported("media.images", `${request.model.id} takes one input image as image_b64`);
    const image = images[0]?.inline();
    if (images[0] !== void 0 && image === void 0) return yield* inlineRequired(route.id, images[0]);
    return json(mergeJsonRecords({ ...fields, image_b64: image?.base64 }, native) ?? {});
  }
  const body = new FormData();
  appendFields(body, fields, { overlay: native, reserved: RESERVED_FORM_FIELDS });
  yield* forEach(
    images,
    (image, index) => inlineBytes(route.id, image).pipe(
      map(
        (bytes) => body.append(`input_image_${index}`, blob(bytes, image.mediaType), `image_${index}`)
      )
    )
  );
  return multipart(body);
});
const decodeDocument = route.decodeJson(RunResponse);
const decodeResponse = fn("CloudflareWorkersAIImages.decodeResponse")(function* (response) {
  if (!response.headers["content-type"]?.startsWith("application/json"))
    return new ImageResponse({ images: [bytes(yield* route.bytes(response))] });
  const output = yield* decodeDocument(response);
  const result = output.value.result;
  if (result.image === void 0) return yield* output.invalid(`${route.name} returned no image`);
  return new ImageResponse({
    images: [yield* decodedAsset(output.invalid, `${route.name} result`, result.image, void 0)],
    providerMetadata: result.usage === void 0 ? void 0 : { "cloudflare-workers-ai": { usage: result.usage } }
  });
});
const protocol = inline(route, {
  body: { from: fromRequest },
  response: { decode: decodeResponse }
});
const model = (input) => ImageModel.fromRoute(
  { protocol, path: ({ request }) => `/${request.model.id}` },
  input
);
const CloudflareWorkersAIImages = {
  protocol,
  model
};

export { CloudflareWorkersAIImages, model, protocol };
