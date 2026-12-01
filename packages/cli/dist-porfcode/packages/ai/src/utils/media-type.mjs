const ascii = (bytes, start, end) => String.fromCharCode(...bytes.subarray(start, end));
const startsWith = (bytes, prefix) => bytes.length >= prefix.length && prefix.every((value, index) => bytes[index] === value);
const detectMediaType = (bytes) => {
  if (startsWith(bytes, [137, 80, 78, 71, 13, 10, 26, 10])) return "image/png";
  if (startsWith(bytes, [255, 216, 255])) return "image/jpeg";
  if (startsWith(bytes, [71, 73, 70, 56])) return "image/gif";
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF") {
    const riffType = ascii(bytes, 8, 12);
    if (riffType === "WEBP") return "image/webp";
    if (riffType === "WAVE") return "audio/wav";
  }
  if (startsWith(bytes, [37, 80, 68, 70])) return "application/pdf";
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
  if (startsWith(bytes, [26, 69, 223, 163])) return "video/webm";
  if (startsWith(bytes, [73, 68, 51])) return "audio/mpeg";
  if (bytes.length >= 2 && bytes[0] === 255 && (bytes[1] & 224) === 224)
    return (bytes[1] & 6) === 0 ? "audio/aac" : "audio/mpeg";
  if (startsWith(bytes, [79, 103, 103, 83])) return "audio/ogg";
  if (startsWith(bytes, [102, 76, 97, 67])) return "audio/flac";
  return void 0;
};
const EXTENSIONS = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  heic: "image/heic",
  heif: "image/heif",
  pdf: "application/pdf",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  ogg: "audio/ogg",
  flac: "audio/flac",
  aac: "audio/aac",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv"
};
const EXTENSION_ALIASES = {
  "audio/mp3": "mp3",
  "audio/m4a": "m4a",
  "audio/x-m4a": "m4a",
  "audio/webm": "webm",
  "audio/wave": "wav",
  "audio/x-wav": "wav",
  "audio/x-flac": "flac"
};
const mediaTypeExtension = (mediaType) => {
  const type = mediaType.split(";", 1)[0].trim().toLowerCase();
  return EXTENSION_ALIASES[type] ?? Object.entries(EXTENSIONS).find(([, known]) => known === type)?.[0];
};

export { detectMediaType, mediaTypeExtension };
