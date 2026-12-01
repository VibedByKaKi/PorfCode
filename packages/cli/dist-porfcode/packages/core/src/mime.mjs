import * as Mime from "./mime.mjs";
function detect(bytes) {
  return detectMedia(bytes) ?? (isText(bytes) ? "text/plain" : "application/octet-stream");
}
function detectMedia(bytes) {
  if (startsWith(bytes, [137, 80, 78, 71, 13, 10, 26, 10])) return "image/png";
  if (startsWith(bytes, [255, 216, 255])) return "image/jpeg";
  const signature = ascii(bytes, 0, 6);
  if (signature === "GIF87a" || signature === "GIF89a") return "image/gif";
  if (bytes.length >= 18 && startsWith(bytes, [66, 77])) {
    const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const pixels = header.getUint32(10, true);
    const dib = header.getUint32(14, true);
    if ([12, 16, 40, 52, 56, 64, 108, 124].includes(dib) && pixels >= 14 + dib) return "image/bmp";
  }
  if (startsWith(bytes, [37, 80, 68, 70, 45])) return "application/pdf";
  if (startsWith(bytes, [82, 73, 70, 70]) && startsWith(bytes.subarray(8), [87, 69, 66, 80]))
    return "image/webp";
  if (bytes.length >= 12 && ascii(bytes, 4, 8) === "ftyp") {
    const brand = ascii(bytes, 8, 12);
    const boxEnd = Math.min(new DataView(bytes.buffer, bytes.byteOffset).getUint32(0), bytes.length);
    const compatible = Array.from(
      { length: Math.floor((boxEnd - 16) / 4) },
      (_, index) => ascii(bytes, 16 + index * 4, 20 + index * 4)
    );
    const generic = brand === "mif1" || brand === "msf1";
    if (brand === "avif" || brand === "avis" || generic && (compatible.includes("avif") || compatible.includes("avis")))
      return "image/avif";
    if (generic || ["heic", "heix", "hevc", "hevx"].includes(brand)) return "image/heic";
    if (brand === "qt  ") return "video/quicktime";
    if (brand === "M4A ") return "audio/mp4";
    return "video/mp4";
  }
  const pdf = ascii(bytes, 0, 1024).search(/%PDF-\d\.\d\s*%[\x80-\xff]{4}/);
  if (pdf > 0 && isText(bytes.subarray(0, pdf)) && !isText(bytes)) return "application/pdf";
  return void 0;
}
const isTextual = (mime) => !mime || mime.startsWith("text/") || mime === "application/json" || mime.endsWith("+json") || mime === "application/xml" || mime.endsWith("+xml") || mime === "application/javascript" || mime === "application/x-javascript";
function ascii(bytes, start, end) {
  return String.fromCharCode(...bytes.subarray(start, end));
}
function startsWith(bytes, prefix) {
  return prefix.every((value, index) => bytes[index] === value);
}
function isText(bytes) {
  if (bytes.length === 0) return true;
  if (bytes.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes, { stream: true });
  } catch {
    return false;
  }
  const controls = bytes.reduce((count, byte) => count + Number(byte < 9 || byte > 13 && byte < 32), 0);
  return controls / bytes.length <= 0.3;
}

export { detect, detectMedia, isTextual };
