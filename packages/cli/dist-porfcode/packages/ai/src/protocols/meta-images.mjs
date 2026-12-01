import * as MetaImages from "./meta-images.mjs";
import { ImageModel, ImageResponse } from '../image.mjs';
import '../media.mjs';
import { inline, json, identity } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import { tokenUsage } from '../schema/events.mjs';
import '../schema/errors.mjs';
import { invalidRequest, validateWith, mediaReference, JsonObject, optionalNull } from './shared.mjs';
import { fit } from './utils/image-sizing.mjs';
import { imageOutput } from './utils/media-input.mjs';
import { fn, forEach, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decodeUnknownEffect, StructWithRest, Struct, String, optional, Record, Boolean, Number, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';

const route = identity({ id: "meta-images", name: "Meta Images", provider: "meta" });
const DEFAULT_BASE_URL = "https://api.meta.ai/v1";
const Body = StructWithRest(
  Struct({
    model: String,
    prompt: String,
    images: optional(ArraySchema(JsonObject)),
    n: optional(Number),
    /** Aspect ratio hint, not an exact output resolution. */
    size: optional(String),
    output_format: optional(String),
    response_format: optional(String),
    reasoning_strength: optional(String),
    tool_enablement: optional(Record(String, Boolean))
  }),
  [JsonObject]
);
const Response = Struct({
  data: ArraySchema(Struct({ b64_json: optionalNull(String), url: optionalNull(String) })),
  output_format: optional(String),
  usage: optional(
    Struct({
      input_tokens: optional(Number),
      output_tokens: optional(Number),
      total_tokens: optional(Number)
    })
  )
});
const isEdit = (request) => (request.images?.length ?? 0) > 0;
const reference = (asset) => mediaReference(asset, void 0, route.name).pipe(map((item) => ({ image_url: item.value })));
const fromRequest = fn("MetaImages.fromRequest")(function* (request) {
  const images = yield* forEach(request.images ?? [], reference);
  const { outputFormat, responseFormat, reasoningStrength, toolEnablement, ...native } = request.providerOptions ?? {};
  if (native.size !== void 0 && request.aspect !== void 0)
    return yield* invalidRequest("Meta providerOptions.size replaces aspect; set one or the other");
  const hint = request.aspect === void 0 ? void 0 : fit({ aspect: request.aspect }, { multiple: 16 });
  const payload = yield* validateWith(decodeUnknownEffect(Body))(
    mergeJsonRecords(
      {
        model: request.model.id,
        prompt: request.prompt,
        images: images.length === 0 ? void 0 : images,
        n: request.n,
        size: hint === void 0 ? void 0 : `${hint.width}x${hint.height}`,
        output_format: outputFormat,
        response_format: responseFormat,
        reasoning_strength: reasoningStrength,
        tool_enablement: toolEnablement
      },
      native,
      request.http?.body
    )
  );
  return json(payload);
});
const decodeDocument = route.decodeJson(Response);
const decodeResponse = fn("MetaImages.decodeResponse")(function* (response, context) {
  const output = yield* decodeDocument(response);
  const decoded = output.value;
  const requested = context.body.type === "json" ? context.body.value.output_format : void 0;
  const format = decoded.output_format ?? (typeof requested === "string" ? requested : "webp");
  const mediaType = `image/${format}`;
  const images = yield* forEach(
    decoded.data,
    (item, index) => imageOutput(output.invalid, `${route.name} result ${index}`, item, mediaType, {
      info: { format }
    })
  );
  if (images.length === 0) return yield* output.invalid(`${route.name} returned no images`);
  return new ImageResponse({
    images,
    usage: decoded.usage === void 0 ? void 0 : tokenUsage({
      input: decoded.usage.input_tokens,
      output: decoded.usage.output_tokens,
      total: decoded.usage.total_tokens,
      details: { meta: decoded.usage }
    }),
    providerMetadata: { meta: { outputFormat: format } }
  });
});
const protocol = inline(route, {
  body: { from: fromRequest },
  response: { decode: decodeResponse }
});
const model = (input) => ImageModel.fromRoute(
  {
    protocol,
    baseURL: DEFAULT_BASE_URL,
    path: ({ request }) => `/images/${isEdit(request) ? "edits" : "generations"}`
  },
  input
);

export { DEFAULT_BASE_URL, model, protocol };
