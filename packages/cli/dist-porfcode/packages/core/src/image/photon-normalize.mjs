import * as PhotonNormalize from "./photon-normalize.mjs";
import photonWasm from './photon-wasm.node.mjs';
import path__default from 'node:path';
import { fileURLToPath } from 'node:url';

const PNG_PASSTHROUGH_MAX_BASE64_BYTES = 384 * 1024;
const SMALL_PNG_MAX_PIXELS = 256 * 256;
const JPEG_QUALITIES = [80, 70, 55, 40];
const available = photonWasm !== "";
async function load() {
  if (!available) throw new Error("photon wasm is unavailable");
  globalThis.__OPENCODE_PHOTON_WASM_PATH = path__default.isAbsolute(photonWasm) ? photonWasm : fileURLToPath(new URL(photonWasm, import.meta.url));
  return await import('../../../../_virtual/photon_rs.mjs').then(n => n.p);
}
const base64Length = (bytes) => Math.ceil(bytes.length / 3) * 4;
function hasTransparency(pixels, width, height) {
  const columns = Math.min(64, width);
  const rows = Math.min(64, height);
  let transparent = 0;
  for (let row = 0; row < rows; row++) {
    const y = Math.floor((row + 0.5) * height / rows);
    for (let column = 0; column < columns; column++) {
      const x = Math.floor((column + 0.5) * width / columns);
      if (pixels[(y * width + x) * 4 + 3] < 250) transparent++;
    }
  }
  return transparent / (columns * rows) > 0.05;
}
function normalize(photon, content, limits) {
  let decoded;
  try {
    decoded = photon.PhotonImage.new_from_byteslice(Buffer.from(content.content, "base64"));
  } catch {
    return { _tag: "DecodeError" };
  }
  try {
    const width = decoded.get_width();
    const height = decoded.get_height();
    const bytes = Buffer.byteLength(content.content, "utf-8");
    const sizeError = {
      _tag: "SizeError",
      width,
      height,
      bytes,
      maxWidth: limits.maxWidth,
      maxHeight: limits.maxHeight,
      maxBytes: limits.maxBase64Bytes
    };
    const fits = width <= limits.maxWidth && height <= limits.maxHeight && bytes <= limits.maxBase64Bytes;
    const smallPng = bytes <= PNG_PASSTHROUGH_MAX_BASE64_BYTES || width * height <= SMALL_PNG_MAX_PIXELS;
    if (fits && (!limits.autoResize || content.mime !== "image/png" || smallPng)) return { _tag: "Unchanged" };
    if (!limits.autoResize) return sizeError;
    const transparent = content.mime !== "image/jpeg" && hasTransparency(decoded.get_raw_pixels(), width, height);
    if (fits) {
      if (transparent) return { _tag: "Unchanged" };
      const jpeg = decoded.get_bytes_jpeg(JPEG_QUALITIES[0]);
      return base64Length(jpeg) < bytes ? {
        _tag: "Content",
        content: {
          ...content,
          content: Buffer.from(jpeg).toString("base64"),
          encoding: "base64",
          mime: "image/jpeg"
        }
      } : { _tag: "Unchanged" };
    }
    const scale = Math.min(1, limits.maxWidth / width, limits.maxHeight / height);
    const sizes = Array.from({ length: 32 }).reduce((acc) => {
      const previous = acc.at(-1) ?? {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale))
      };
      const next = acc.length === 0 ? previous : {
        width: previous.width === 1 ? 1 : Math.max(1, Math.floor(previous.width * 0.75)),
        height: previous.height === 1 ? 1 : Math.max(1, Math.floor(previous.height * 0.75))
      };
      return acc.some((item) => item.width === next.width && item.height === next.height) ? acc : [...acc, next];
    }, []);
    for (const size of sizes) {
      const resized = size.width === width && size.height === height ? decoded : photon.resize(decoded, size.width, size.height, photon.SamplingFilter.Lanczos3);
      try {
        const pngEncoder = ["image/png", () => resized.get_bytes()];
        const jpegEncoders = JPEG_QUALITIES.map(
          (quality) => ["image/jpeg", () => resized.get_bytes_jpeg(quality)]
        );
        const pngFirst = transparent || size.width * size.height <= SMALL_PNG_MAX_PIXELS;
        const encoders = pngFirst ? [pngEncoder, ...jpegEncoders] : [...jpegEncoders, pngEncoder];
        for (const [mime, encode] of encoders) {
          const candidate = encode();
          if (base64Length(candidate) <= limits.maxBase64Bytes)
            return {
              _tag: "Content",
              content: { ...content, content: Buffer.from(candidate).toString("base64"), encoding: "base64", mime }
            };
        }
      } finally {
        if (resized !== decoded) resized.free();
      }
    }
    return sizeError;
  } finally {
    decoded.free();
  }
}

export { available, load, normalize };
