import { ImageModel, ImageResponse } from '../image.mjs';
import { inline, identity, json, expiringUrl } from '../route/media-protocol.mjs';
import '../route/media.mjs';
import '../schema/ids.mjs';
import { mergeJsonRecords } from '../schema/options.mjs';
import '../schema/messages.mjs';
import '../schema/events.mjs';
import '../schema/errors.mjs';
import { lenient, JsonObject, mediaReference } from './shared.mjs';
import { exact } from './utils/image-sizing.mjs';
import { hours } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Duration.mjs';
import { Struct, optional, String, Array as ArraySchema } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fn, forEach, map } from '../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';

const route = identity({ id: "alibaba-images", name: "Alibaba Images", provider: "alibaba" });
const PATH = "/services/aigc/multimodal-generation/generation";
const OUTPUT_RETENTION = hours(24);
const AlibabaImageResponse = Struct({
  output: Struct({
    choices: ArraySchema(
      Struct({
        message: Struct({
          content: ArraySchema(Struct({ image: optional(String) }))
        })
      })
    )
  }),
  usage: lenient(JsonObject),
  request_id: optional(String)
});
const nativeOptions = (options) => {
  if (!options) return void 0;
  const { negativePrompt, promptExtend, thinkingMode, enableSequential, ...native } = options;
  return {
    negative_prompt: negativePrompt,
    prompt_extend: promptExtend,
    thinking_mode: thinkingMode,
    enable_sequential: enableSequential,
    ...native
  };
};
const fromRequest = fn("AlibabaImages.fromRequest")(function* (request) {
  const images = yield* forEach(
    request.images ?? [],
    (image) => mediaReference(image, void 0, `${route.name} input`).pipe(
      map((item) => ({ image: item.value }))
    )
  );
  const size = yield* exact(route, request, { multiple: 16, minPixels: 512 * 512, maxPixels: 2048 * 2048 });
  return json(
    mergeJsonRecords(
      {
        model: request.model.id,
        input: { messages: [{ role: "user", content: [...images, { text: request.prompt }] }] },
        parameters: mergeJsonRecords(
          { size: size === void 0 ? void 0 : `${size.width}*${size.height}`, n: request.n },
          nativeOptions(request.providerOptions)
        )
      },
      request.http?.body
    ) ?? {}
  );
});
const decodeDocument = route.decodeJson(AlibabaImageResponse);
const decodeResponse = fn("AlibabaImages.decodeResponse")(function* (response) {
  const output = yield* decodeDocument(response);
  const decoded = output.value;
  const urls = decoded.output.choices.flatMap(
    (choice) => choice.message.content.flatMap((item) => item.image === void 0 ? [] : [item.image])
  );
  if (urls.length === 0) return yield* output.invalid(`${route.name} returned no images`);
  return new ImageResponse({
    images: yield* forEach(urls, (url) => expiringUrl(url, OUTPUT_RETENTION)),
    providerMetadata: { alibaba: { requestID: decoded.request_id, usage: decoded.usage } }
  });
});
const protocol = inline(route, {
  body: { from: fromRequest },
  response: { decode: decodeResponse }
});
const model = (input) => ImageModel.fromRoute({ protocol, path: PATH }, input);
const AlibabaImages = {
  protocol,
  model
};

export { AlibabaImages, PATH, model, protocol };
