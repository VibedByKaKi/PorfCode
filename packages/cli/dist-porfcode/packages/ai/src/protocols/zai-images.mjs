import { ImageModel, ImageResponse } from '../image.mjs';
import { inline, expiringUrl, json, identity } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { exact } from './utils/image-sizing.mjs';
import { fn, forEach } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, optional, Array as ArraySchema, Number, String, Int } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { days } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const route = identity({ id: "zai-images", name: "Z.ai Images", provider: "zai" });
const DEFAULT_BASE_URL = "https://api.z.ai/api/paas/v4";
const PATH = "/images/generations";
const OUTPUT_RETENTION = days(30);
const ZAIImageResponse = Struct({
  created: optional(Int),
  id: optional(String),
  request_id: optional(String),
  data: ArraySchema(Struct({ url: String })),
  content_filter: optional(
    ArraySchema(
      Struct({
        role: optional(String),
        level: optional(Number)
      })
    )
  )
});
const nativeOptions = (options) => {
  if (!options) return void 0;
  const { userID, ...native } = options;
  return { user_id: userID, ...native };
};
const limits = (model2) => model2.startsWith("glm-image") ? { multiple: 32, minEdge: 1024, maxEdge: 2048, maxPixels: 2 ** 22 } : { multiple: 16, minEdge: 512, maxEdge: 2048, maxPixels: 2 ** 21 };
const fromRequest = fn("ZAIImages.fromRequest")(function* (request) {
  const size = yield* exact(route, request, limits(request.model.id));
  return json(
    mergeJsonRecords(
      {
        model: request.model.id,
        prompt: request.prompt,
        size: size === void 0 ? void 0 : `${size.width}x${size.height}`
      },
      nativeOptions(request.providerOptions),
      request.http?.body
    ) ?? {}
  );
});
const decodeDocument = route.decodeJson(ZAIImageResponse);
const decodeResponse = fn("ZAIImages.decodeResponse")(function* (response) {
  const output = yield* decodeDocument(response);
  const decoded = output.value;
  if (decoded.data.length === 0) return yield* output.invalid(`${route.name} returned no images`);
  return new ImageResponse({
    // Z.ai returns only URLs and no content type; the media type resolves when the asset is materialized.
    images: yield* forEach(decoded.data, (item) => expiringUrl(item.url, OUTPUT_RETENTION)),
    providerMetadata: {
      zai: {
        created: decoded.created,
        id: decoded.id,
        requestID: decoded.request_id,
        contentFilter: decoded.content_filter
      }
    }
  });
});
const protocol = inline(route, {
  unsupported: ["images", "n"],
  body: { from: fromRequest },
  response: { decode: decodeResponse }
});
const model = (input) => ImageModel.fromRoute({ protocol, baseURL: DEFAULT_BASE_URL, path: PATH }, input);
const ZAIImages = {
  protocol,
  model
};

export { DEFAULT_BASE_URL, PATH, ZAIImages, model, protocol };
