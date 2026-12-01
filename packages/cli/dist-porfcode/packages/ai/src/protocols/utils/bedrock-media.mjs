import * as BedrockMedia from "./bedrock-media.mjs";
import { requireInlineMedia, invalidRequest } from '../shared.mjs';
import { Literals, Struct, String } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Schema.mjs';
import { fnUntraced, fromResult, mapError } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/Effect.mjs';
import { decode, encode } from '../../../../../node_modules/.bun/effect@4.1.0/node_modules/effect/dist/encoding/Base64.mjs';
import { encodeJson } from '../../utils/json.mjs';

const ImageFormat = Literals(["png", "jpeg", "gif", "webp"]);
const ImageBlock = Struct({
  image: Struct({
    format: ImageFormat,
    source: Struct({ bytes: String })
  })
});
const DocumentFormat = Literals(["pdf", "csv", "doc", "docx", "xls", "xlsx", "html", "txt", "md"]);
const DocumentBlock = Struct({
  document: Struct({
    format: DocumentFormat,
    name: String,
    source: Struct({ bytes: String })
  })
});
const IMAGE_FORMATS = {
  "image/png": "png",
  "image/jpeg": "jpeg",
  "image/jpg": "jpeg",
  "image/gif": "gif",
  "image/webp": "webp"
};
const DOCUMENT_FORMATS = {
  "application/pdf": "pdf",
  "text/csv": "csv",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/html": "html",
  "text/plain": "txt",
  "text/markdown": "md"
};
const documentBlock = (name, format, bytes) => ({
  document: {
    format,
    name,
    source: { bytes }
  }
});
function documentName(filename, names) {
  const base = (filename ?? "").replace(/\.[^.]*$/, "").replace(/[^a-zA-Z0-9 ()[\]-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200).trim() || "document";
  let name = base;
  for (let index = 2; names.has(name); index++) {
    const suffix = ` ${index}`;
    name = `${base.slice(0, 200 - suffix.length).trimEnd()}${suffix}`;
  }
  names.add(name);
  return name;
}
const mediaBase64 = fnUntraced(function* (part) {
  const media = yield* requireInlineMedia("Bedrock Converse", part.media);
  const bytes = yield* fromResult(decode(media.base64)).pipe(
    mapError(
      (cause) => invalidRequest("Bedrock Converse media data must be valid base64", cause)
    )
  );
  return encode(bytes);
});
const lower = fnUntraced(function* (part, documentNames) {
  const mime = part.media.mediaType.toLowerCase();
  const imageFormat = IMAGE_FORMATS[mime];
  if (imageFormat) {
    return [{ image: { format: imageFormat, source: { bytes: yield* mediaBase64(part) } } }];
  }
  if (mime.startsWith("image/"))
    return yield* invalidRequest(
      `Bedrock Converse does not support image media type ${part.media.mediaType}`
    );
  const documentFormat = DOCUMENT_FORMATS[mime];
  if (documentFormat) {
    const name = documentName(part.filename, documentNames);
    const block = documentBlock(name, documentFormat, yield* mediaBase64(part));
    return part.filename !== void 0 && part.filename !== name ? [
      {
        text: `Attached file ${encodeJson(part.filename)} has document label ${encodeJson(name)}.`
      },
      block
    ] : [block];
  }
  return yield* invalidRequest(`Bedrock Converse does not support media type ${part.media.mediaType}`);
});

export { DocumentBlock, DocumentFormat, ImageBlock, ImageFormat, lower };
