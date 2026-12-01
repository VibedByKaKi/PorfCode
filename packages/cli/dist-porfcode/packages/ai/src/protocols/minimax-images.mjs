import { ImageModel, ImageResponse } from '../image.mjs';
import '../media.mjs';
import { inline, failure, expiringUrl, json, identity } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import { AIError, QuotaExceededError } from '../schema/errors.mjs';
import { invalidRequest, mediaReference, optionalNull } from './shared.mjs';
import { isRequested, exact, nearest, tier } from './utils/image-sizing.mjs';
import { decodedAsset } from './utils/media-input.mjs';
import { fn, forEach, map, succeed, fail } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { Struct, Number as Number$1, String, Union, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { hours } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';

const route = identity({ id: "minimax-images", name: "MiniMax Images", provider: "minimax" });
const DEFAULT_BASE_URL = "https://api.minimax.io/v1";
const PATH = "/image_generation";
const OUTPUT_RETENTION = hours(24);
const MiniMaxImageResponse = Struct({
  id: optionalNull(String),
  data: optionalNull(
    Struct({
      image_urls: optionalNull(ArraySchema(String)),
      image_base64: optionalNull(ArraySchema(String))
    })
  ),
  metadata: optionalNull(
    Struct({
      success_count: optionalNull(Union([Number$1, String])),
      failed_count: optionalNull(Union([Number$1, String]))
    })
  ),
  base_resp: optionalNull(
    Struct({
      status_code: Number$1,
      status_msg: optionalNull(String)
    })
  )
});
const FAILURE = {
  1002: "RateLimit",
  1004: "Authentication",
  2013: "InvalidRequest",
  2049: "Authentication"
};
const INSUFFICIENT_BALANCE = 1008;
const CONTENT_POLICY = 1026;
const PRESETS = {
  "1:1": { width: 1024, height: 1024 },
  "16:9": { width: 1280, height: 720 },
  "4:3": { width: 1152, height: 864 },
  "3:2": { width: 1248, height: 832 },
  "2:3": { width: 832, height: 1248 },
  "3:4": { width: 864, height: 1152 },
  "9:16": { width: 720, height: 1280 },
  "21:9": { width: 1344, height: 576 }
};
const LIMITS = { multiple: 8, minEdge: 512, maxEdge: 2048 };
const nativeOptions = (options = {}) => {
  const { responseFormat, promptOptimizer, ...native } = options;
  return { response_format: responseFormat ?? "base64", prompt_optimizer: promptOptimizer, ...native };
};
const presets = (model2) => model2 === "image-01" ? PRESETS : Object.fromEntries(Object.entries(PRESETS).filter(([key]) => key !== "21:9"));
const preset = (request) => {
  const aspect = request.aspect ?? "1:1";
  if (!Object.hasOwn(presets(request.model.id), aspect)) return void 0;
  if (request.resolution !== void 0 && tier(request.resolution) !== 1) return void 0;
  return aspect;
};
const sizing = (request) => {
  if (!isRequested(request)) return succeed({});
  const aspect = preset(request);
  if (aspect !== void 0) return succeed({ aspect_ratio: aspect });
  if (request.model.id === "image-01") return exact(route, request, LIMITS);
  const available = presets(request.model.id);
  const closest = nearest(request, Object.values(available));
  const name = Object.keys(available).find((key) => available[key] === closest);
  return fail(
    route.unsupported(
      request.resolution === void 0 ? "media.aspect" : "media.resolution",
      `${request.model.id} can't render ${[request.aspect, request.resolution].filter((value) => value !== void 0).join(" at ")}; the closest size it takes is ${closest.width}x${closest.height} (${name}). Change aspect or resolution, or set aspect_ratio in providerOptions`
    )
  );
};
const isNativeSize = (options) => options?.aspect_ratio !== void 0 || options?.width !== void 0 || options?.height !== void 0;
const subject = (asset) => mediaReference(asset, void 0, `${route.name} input`).pipe(
  map((item) => ({ type: "character", image_file: item.value }))
);
const fromRequest = fn("MiniMaxImages.fromRequest")(function* (request) {
  if ((request.images?.length ?? 0) > 1)
    return yield* route.unsupported("media.images", `${route.name} takes one subject reference image`);
  if (isNativeSize(request.providerOptions) && isRequested(request))
    return yield* invalidRequest(
      "MiniMax providerOptions aspect_ratio, width and height replace aspect and resolution; set one or the other"
    );
  const references = yield* forEach(request.images ?? [], subject);
  return json(
    mergeJsonRecords(
      {
        model: request.model.id,
        prompt: request.prompt,
        subject_reference: references.length === 0 ? void 0 : references,
        n: request.n,
        ...yield* sizing(request)
      },
      nativeOptions(request.providerOptions),
      request.http?.body
    ) ?? {}
  );
});
const decodeDocument = route.decodeJson(MiniMaxImageResponse);
const decodeResponse = fn("MiniMaxImages.decodeResponse")(function* (response) {
  const output = yield* decodeDocument(response);
  const decoded = output.value;
  const status = decoded.base_resp;
  if (status && status.status_code !== 0) {
    const message = `${route.name} failed (${status.status_code}): ${status.status_msg ?? "unknown error"}`;
    if (status.status_code === CONTENT_POLICY) return yield* output.contentPolicy(message);
    if (status.status_code === INSUFFICIENT_BALANCE)
      return yield* new AIError({ reason: new QuotaExceededError({ message, body: output.body, http: output.http }) });
    return yield* output.ended("failed", message, failure(FAILURE, status.status_code));
  }
  const images = [
    ...yield* forEach(
      decoded.data?.image_base64 ?? [],
      (data, index) => decodedAsset(output.invalid, `${route.name} result ${index}`, data, void 0)
    ),
    // MiniMax returns no content type for URLs; the media type resolves when the asset is materialized.
    ...yield* forEach(
      decoded.data?.image_urls ?? [],
      (url) => expiringUrl(url, OUTPUT_RETENTION)
    )
  ];
  const failed = Number(decoded.metadata?.failed_count ?? 0);
  if (images.length === 0 && failed > 0)
    return yield* output.contentPolicy(`${route.name} blocked ${failed} image(s) for content safety`);
  if (images.length === 0) return yield* output.invalid(`${route.name} returned no images`);
  return new ImageResponse({
    images,
    providerMetadata: {
      minimax: {
        id: decoded.id ?? void 0,
        successCount: decoded.metadata?.success_count ?? void 0,
        failedCount: decoded.metadata?.failed_count ?? void 0
      }
    }
  });
});
const protocol = inline(route, {
  body: { from: fromRequest },
  response: { decode: decodeResponse }
});
const model = (input) => ImageModel.fromRoute({ protocol, baseURL: DEFAULT_BASE_URL, path: PATH }, input);
const MiniMaxImages = {
  protocol,
  model
};

export { DEFAULT_BASE_URL, MiniMaxImages, PATH, model, protocol };
