import * as MediaInput from "./media-input.mjs";
import { bytes, parseDataUrl, url } from '../../media.mjs';
import '../../schema/ids.mjs';
import { mergeJsonRecords } from '../../schema/options.mjs';
import '../../schema/messages.mjs';
import '../../schema/events.mjs';
import '../../schema/errors.mjs';
import { encodeJson } from '../../utils/json.mjs';
import { inlineRequired, invalidRequest } from '../shared.mjs';
import { fromResult, mapError, map, succeed, fail } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decode } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Base64.mjs';

const inlineBytes = (route, asset) => {
  if (asset.source.type === "bytes") return succeed(asset.source.data);
  const inline = asset.inline();
  if (!inline) return fail(inlineRequired(route, asset));
  return fromResult(decode(inline.base64)).pipe(
    mapError((cause) => invalidRequest(`${route} media contains invalid base64 data`, cause))
  );
};
const blob = (data, mediaType) => {
  const buffer = new ArrayBuffer(data.byteLength);
  new Uint8Array(buffer).set(data);
  return new Blob([buffer], { type: mediaType });
};
const isScalar = (value) => typeof value === "string" || typeof value === "number" || typeof value === "boolean";
const refID = (asset, provider) => asset.source.type === "ref" && asset.source.provider === provider ? asset.source.id : void 0;
const decodedAsset = (invalid, label, data, mediaType, options) => fromResult(decode(data)).pipe(
  mapError((cause) => invalid(`${label} contains invalid base64 data`, cause)),
  map((bytes$1) => bytes(bytes$1, mediaType, options))
);
const imageOutput = (invalid, label, item, mediaType, options) => {
  if (item.b64_json) return decodedAsset(invalid, label, item.b64_json, mediaType, options);
  if (item.url?.startsWith("data:")) {
    const asset = parseDataUrl(item.url, options);
    return asset === void 0 ? fail(invalid(`${label} has an invalid data URL`)) : succeed(asset);
  }
  if (item.url) return succeed(url(item.url, { ...options, mediaType }));
  return fail(invalid(`${label} has neither image data nor a URL`));
};
const appendFields = (form, fields, options) => {
  const overlay = Object.entries(options.overlay ?? {}).filter(([key]) => !options.reserved.has(key));
  Object.entries(mergeJsonRecords(fields, Object.fromEntries(overlay)) ?? {}).forEach(([key, value]) => {
    if (Array.isArray(value) && value.every(isScalar) && options.repeatArrays !== void 0)
      return value.forEach((item) => form.append(options.repeatArrays === "key[]" ? `${key}[]` : key, String(item)));
    form.append(key, typeof value === "string" ? value : encodeJson(value));
  });
};

export { appendFields, blob, decodedAsset, imageOutput, inlineBytes, refID };
