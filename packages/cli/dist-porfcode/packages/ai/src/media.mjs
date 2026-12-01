import * as Media from "./media.mjs";
import { ProviderID } from './schema/ids.mjs';
import { AIError, InvalidRequestError } from './schema/errors.mjs';
import { ProviderMetadata } from './schema/options.mjs';
import { Service, CurrentMiddleware, responseBytes, responseStream } from './route/executor-service.mjs';
import { detectMediaType } from './utils/media-type.mjs';
import { encode, decode } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Base64.mjs';
import { suspend, succeed, fail, fromResult, mapError, tap, sync, map, fn, provideService } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { fromEffect, unwrap } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Stream.mjs';
import { is, makeFilter, brand, decodeTo, declare, Struct, optional, Union, toTaggedUnion, String, Number, Uint8Array as Uint8Array$1, Literal, Literals } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { get, setHeaders } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/http/HttpClientRequest.mjs';
import { getOrUndefined } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Result.mjs';
import { transform } from '../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/SchemaGetter.mjs';

const OCTET_STREAM = "application/octet-stream";
const BytesSource = Struct({
  type: Literal("bytes"),
  data: Uint8Array$1,
  mediaType: String
});
const Base64Source = Struct({
  type: Literal("base64"),
  data: String,
  mediaType: String
});
const UrlSource = Struct({
  type: Literal("url"),
  url: String,
  mediaType: optional(String),
  /** Epoch milliseconds after which the provider no longer serves the URL. */
  expiresAt: optional(Number)
});
const RefSource = Struct({
  type: Literal("ref"),
  provider: ProviderID,
  id: String,
  mediaType: optional(String)
});
const Source = Union([BytesSource, Base64Source, UrlSource, RefSource]).pipe(toTaggedUnion("type")).annotate({ identifier: "Media.Source" });
const AspectRatio = declare(
  (value) => typeof value === "string" && /^\d+(?:\.\d+)?:\d+(?:\.\d+)?$/.test(value),
  { title: "Media.AspectRatio" }
);
Literals(["image", "video", "audio", "document", "other"]);
const kindOf = (mediaType) => {
  const lower = mediaType.toLowerCase();
  if (lower.startsWith("image/")) return "image";
  if (lower.startsWith("video/")) return "video";
  if (lower.startsWith("audio/")) return "audio";
  if (lower === "application/pdf" || lower.startsWith("text/")) return "document";
  return "other";
};
const Info = Struct({
  width: optional(Number),
  height: optional(Number),
  durationSeconds: optional(Number),
  sampleRate: optional(Number),
  channels: optional(Number),
  encoding: optional(String),
  format: optional(String)
}).annotate({ identifier: "Media.Info" });
const invalid = (message, cause) => new AIError({ reason: new InvalidRequestError({ message, cause }) });
class Asset {
  source;
  /** Derived from the source: declared type, sniffed magic bytes, then `application/octet-stream`. */
  mediaType;
  kind;
  info;
  /** Epoch milliseconds after which a `url` source stops resolving. */
  expiresAt;
  providerMetadata;
  /** Transient download credentials for `url` sources; see `Asset.Input.headers`. */
  headers;
  /** Middleware for downloading a `url` source; see `Asset.Input.middleware`. */
  middleware;
  // Derived payload forms are cached on the instance because every protocol lowering re-reads the same payload. The
  // cache is check-then-set (concurrent first reads of a `url` source may both download) and is never observable
  // through `source`, so round-tripping through `Media.from(asset.source)` stays lossless.
  #bytes;
  #base64;
  constructor(input) {
    this.source = input.source;
    this.mediaType = input.source.mediaType ?? (input.source.type === "bytes" ? detectMediaType(input.source.data) : void 0) ?? OCTET_STREAM;
    this.kind = kindOf(this.mediaType);
    this.info = input.info;
    this.expiresAt = input.source.type === "url" ? input.source.expiresAt : void 0;
    this.providerMetadata = input.providerMetadata;
    this.headers = input.source.type === "url" ? input.headers : void 0;
    this.middleware = input.source.type === "url" ? input.middleware : void 0;
  }
  /** Inline payload without effects, for protocols that embed base64 or data URLs directly. */
  inline() {
    const source = this.source;
    if (source.type !== "bytes" && source.type !== "base64") return void 0;
    const base642 = source.type === "base64" ? source.data : this.#base64 ??= encode(source.data);
    const mime = this.mediaType.toLowerCase();
    return { mime, base64: base642, dataUrl: `data:${mime};base64,${base642}` };
  }
  /** Decoded payload; downloads `url` sources through the request executor and caches the result. */
  bytes() {
    return suspend(() => {
      const source = this.source;
      if (source.type === "bytes") return succeed(source.data);
      if (this.#bytes !== void 0) return succeed(this.#bytes);
      if (source.type === "ref")
        return fail(invalid(`Cannot materialize provider ref ${source.provider}:${source.id}`));
      const decoded = source.type === "base64" ? fromResult(decode(source.data)).pipe(
        mapError((cause) => invalid(`Media asset contains invalid base64 data`, cause))
      ) : download(source, this.headers, this.middleware);
      return decoded.pipe(tap((data) => sync(() => this.#bytes = data)));
    });
  }
  /** The payload as a byte stream; `url` sources stream from the network without being buffered or cached. */
  stream() {
    const source = this.source;
    if (source.type !== "url" || this.#bytes !== void 0) return fromEffect(this.bytes());
    return unwrap(downloadStream(source, this.headers, this.middleware));
  }
  base64() {
    return suspend(() => {
      const source = this.source;
      if (source.type === "base64") return succeed(source.data);
      if (this.#base64 !== void 0) return succeed(this.#base64);
      return this.bytes().pipe(map((data) => this.#base64 = encode(data)));
    });
  }
  dataUrl() {
    return this.base64().pipe(map((data) => `data:${this.mediaType};base64,${data}`));
  }
  /**
   * The `AssetEncoded` JSON form with `bytes` sources as base64, matching `Schema.toCodecJson(AssetSchema)`, so a
   * plain `JSON.stringify` of messages or events stays lossless and decodes back through the JSON codec.
   */
  toJSON() {
    const source = this.source;
    return {
      source: source.type === "bytes" ? { ...source, data: encode(source.data) } : source,
      info: this.info,
      providerMetadata: this.providerMetadata
    };
  }
  /** Pull `url` sources into owned bytes before the URL expires. Inline sources return themselves. */
  materialize() {
    if (this.source.type === "bytes" || this.source.type === "base64") return succeed(this);
    return this.bytes().pipe(
      map(
        (data) => bytes(data, this.source.mediaType, { info: this.info, providerMetadata: this.providerMetadata })
      )
    );
  }
}
const AssetEncoded = Struct({
  source: Source,
  info: optional(Info),
  providerMetadata: optional(ProviderMetadata)
}).annotate({ identifier: "Media.AssetEncoded" });
const encodeAsset = (asset) => ({
  source: asset.source,
  info: asset.info,
  providerMetadata: asset.providerMetadata
});
const AssetInstance = declare((value) => value instanceof Asset, {
  expected: "Media.Asset"
});
const AssetSchema = AssetEncoded.pipe(
  decodeTo(AssetInstance, {
    decode: transform((encoded) => new Asset(encoded)),
    encode: transform(encodeAsset)
  })
);
const ImageAssetSchema = AssetInstance.check(
  makeFilter(
    (asset) => asset.kind === "image" || (asset.source.type === "url" || asset.source.type === "ref") && asset.source.mediaType === void 0 || `expected an image, got ${asset.mediaType}`
  )
).pipe(brand("Media.ImageAsset"));
const download = fn("Media.download")(function* (source, headers, middleware) {
  const executor = yield* Service;
  const response = yield* executor.execute(get(source.url).pipe(setHeaders(headers ?? {}))).pipe(provideService(CurrentMiddleware, middleware));
  return yield* responseBytes(response);
});
const downloadStream = fn("Media.downloadStream")(function* (source, headers, middleware) {
  const executor = yield* Service;
  const response = yield* executor.execute(get(source.url).pipe(setHeaders(headers ?? {}))).pipe(provideService(CurrentMiddleware, middleware));
  return responseStream(response);
});
const from = (source, options) => new Asset({ ...options, source });
const bytes = (data, mediaType, options) => from({ type: "bytes", data, mediaType: mediaType ?? detectMediaType(data) ?? OCTET_STREAM }, options);
const base64 = (data, mediaType, options) => from({ type: "base64", data, mediaType }, options);
const url = (value, options) => {
  const { mediaType, expiresAt, ...rest } = options ?? {};
  return from({ type: "url", url: value, mediaType, expiresAt }, rest);
};
const ref = (provider, id, mediaType, options) => from({ type: "ref", provider: ProviderID.make(provider), id, mediaType }, options);
const DATA_URL = /^data:([^;,]+)(?:;[^,]*)*;base64,(.*)$/is;
const parseDataUrl = (value, options) => {
  const match = DATA_URL.exec(value);
  return match === null ? void 0 : base64(match[2], match[1], options);
};
const image = (input, mediaType) => {
  const asset = make(input, mediaType);
  if (!is(ImageAssetSchema)(asset)) throw invalid(`expected an image, got ${asset.mediaType}`);
  return asset;
};
const make = (input, mediaType) => {
  if (input instanceof Asset) return input;
  if (input instanceof ArrayBuffer) return make(new Uint8Array(input), mediaType);
  if (input instanceof Uint8Array) return bytes(input, mediaType ?? requireMediaType(detectMediaType(input)));
  const value = input instanceof URL ? input.href : input;
  if (/^data:/i.test(value)) {
    const match = DATA_URL.exec(value);
    if (match === null) throw invalid("Media data URLs must contain a MIME type and base64 data");
    return base64(match[2], mediaType ?? match[1]);
  }
  if (input instanceof URL || /^https?:\/\//i.test(value)) return url(value, { mediaType });
  if (!BASE64.test(value))
    throw invalid("Media strings must be base64, a data URL or an http(s) URL; read files with Media.file");
  return base64(value, mediaType ?? requireMediaType(sniffBase64(value)));
};
const BASE64 = /^[A-Za-z0-9+/\-_\s]*={0,2}\s*$/;
const sniffBase64 = (value) => {
  const head = getOrUndefined(decode(value.slice(0, 64)));
  return head === void 0 ? void 0 : detectMediaType(head);
};
const requireMediaType = (detected) => {
  if (detected === void 0) throw invalid("Media data needs a mediaType because its type cannot be detected");
  return detected;
};

export { AspectRatio, Asset, AssetEncoded, AssetSchema, ImageAssetSchema, Info, Source, base64, bytes, detectMediaType, from, image, kindOf, make, parseDataUrl, ref, url };
