import path__default from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_PASTED_FILEPATHS = 32;
const MAX_LOCAL_ATTACHMENT_BYTES = 20 * 1024 * 1024;
function readLocalAttachment(file, maxBytes = MAX_LOCAL_ATTACHMENT_BYTES) {
  return readLocalAttachmentWith(
    {
      readText: async (value, limit) => (await readFileBounded(value, limit)).toString("utf8"),
      readBytes: readFileBounded,
      mime: async (value) => mimeTypes[path__default.extname(value).toLowerCase()] ?? "application/octet-stream"
    },
    file,
    maxBytes
  );
}
async function resolvePastedAttachments(text, platform) {
  const pastedContent = text.trim();
  const filepath = normalizePastedFilepath(pastedContent, platform);
  if (/^(https?):\/\//.test(filepath)) return void 0;
  const attachment = await readLocalAttachment(filepath);
  const attachments = attachment ? [{ filepath, attachment }] : [];
  if (!attachment) {
    const filepaths = parsePastedFilepaths(pastedContent, platform);
    if (filepaths.length <= 1) return void 0;
    let remaining = MAX_LOCAL_ATTACHMENT_BYTES;
    for (const candidate of filepaths) {
      const next = await readLocalAttachment(candidate, remaining);
      if (!next) return void 0;
      remaining -= typeof next.content === "string" ? Buffer.byteLength(next.content) : next.content.byteLength;
      attachments.push({ filepath: candidate, attachment: next });
    }
  }
  return attachments.map((item) => {
    const filename = path__default.basename(item.filepath);
    if (item.attachment.type === "text") {
      return { type: "text", content: item.attachment.content, filename };
    }
    return {
      type: "file",
      uri: `data:${item.attachment.mime};base64,${Buffer.from(item.attachment.content).toString("base64")}`,
      filename,
      path: path__default.resolve(item.filepath)
    };
  });
}
function promptFilesForServer(files, localServer) {
  return files?.map(
    ({ path: file, ...rest }) => file && localServer ? { ...rest, source: { type: "uri", uri: pathToFileURL(file).href } } : rest
  );
}
const mimeTypes = {
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp"
};
async function readFileBounded(file, maxBytes) {
  const source = Bun.file(file);
  if (!await source.exists()) throw new Error("Attachment does not exist");
  if (source.size > maxBytes) throw new Error("Attachment exceeds the local file limit");
  const content = Buffer.from(await source.slice(0, maxBytes + 1).arrayBuffer());
  if (content.byteLength > maxBytes) throw new Error("Attachment exceeds the local file limit");
  return content;
}
function normalizePastedFilepath(value, platform) {
  const raw = value.replace(/^['"]+|['"]+$/g, "");
  const url = decodeFileURL(raw, platform);
  if (url) return url;
  if (platform === "win32") return raw;
  return raw.replace(/\\(.)/g, "$1");
}
function decodeFileURL(value, platform) {
  if (!value.startsWith("file://")) return void 0;
  try {
    const url = new URL(value);
    if (/%2f|%5c/i.test(url.pathname)) return void 0;
    const pathname = decodeURIComponent(url.pathname);
    if (platform !== "win32") {
      if (url.hostname && url.hostname !== "localhost") return void 0;
      return pathname;
    }
    const local = pathname.replace(/^\/([A-Za-z]:)/, "$1").replaceAll("/", "\\");
    if (url.hostname && url.hostname !== "localhost") return `\\\\${url.hostname}${local}`;
    return local;
  } catch {
    return void 0;
  }
}
function parsePastedFilepaths(value, platform) {
  const result = [];
  let current = "";
  let quote = "";
  function push() {
    if (!current) return;
    result.push(decodeFileURL(current, platform) ?? current);
    current = "";
  }
  const input = value.includes("file://") ? value.split(/\r?\n/).filter((line) => !line.trimStart().startsWith("#")).join("\n") : value;
  for (let index = 0; index < input.length; index++) {
    const character = input[index];
    if (quote) {
      if (character === quote) {
        quote = "";
        continue;
      }
      if (character === "\\" && platform !== "win32" && quote === '"' && index + 1 < input.length) {
        current += input[++index];
        continue;
      }
      current += character;
      continue;
    }
    if (character === "'" || character === '"') {
      quote = character;
      continue;
    }
    if (character === "\\" && platform !== "win32" && index + 1 < input.length) {
      current += input[++index];
      continue;
    }
    if (/\s/.test(character)) {
      push();
      if (result.length > MAX_PASTED_FILEPATHS) return [];
      continue;
    }
    current += character;
  }
  if (quote) return [];
  push();
  if (result.length > MAX_PASTED_FILEPATHS) return [];
  return result;
}
async function readLocalAttachmentWith(files, path2, maxBytes = MAX_LOCAL_ATTACHMENT_BYTES) {
  const mime = await files.mime(path2).catch(() => void 0);
  if (!mime) return void 0;
  if (!mime.startsWith("image/") && mime !== "application/pdf") return void 0;
  if (mime === "image/svg+xml") {
    const content2 = await files.readText(path2, maxBytes).catch(() => void 0);
    if (!content2 || Buffer.byteLength(content2) > maxBytes) return void 0;
    return { type: "text", mime, content: content2 };
  }
  const content = await files.readBytes(path2, maxBytes).catch(() => void 0);
  if (!content || content.byteLength > maxBytes) return void 0;
  return { type: "binary", mime, content };
}

export { MAX_LOCAL_ATTACHMENT_BYTES, normalizePastedFilepath, parsePastedFilepaths, promptFilesForServer, readLocalAttachment, readLocalAttachmentWith, resolvePastedAttachments };
